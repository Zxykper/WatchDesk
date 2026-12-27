using System;
using System.Diagnostics;
using System.IO;
using System.Text;
using System.Threading.Tasks;
using System.Windows.Forms;

sealed partial class Desk {
    static readonly string current=typeof(Desk).Assembly.GetName().Version.ToString(3);
    static readonly string updates=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"WatchDesk","OTA");
    static readonly string probe=Environment.GetEnvironmentVariable("WD_OTA_PROBE");
    bool checking,scheduled;
    readonly System.Windows.Forms.Timer updateTimer=new System.Windows.Forms.Timer{Interval=6*60*60*1000};
    static string Ota(string file){return Path.Combine(updates,file);}
    static Process Worker(string args,bool standalone){
        Directory.CreateDirectory(updates);
        var runtime=Path.Combine(Application.StartupPath,"runtime");
        string node=Path.Combine(runtime,"node.exe"),script=Path.Combine(runtime,"desktop","update.js");
        if(standalone){
            Directory.CreateDirectory(Ota("worker"));
            File.Copy(node,Ota(@"worker\node.exe"),true);
            File.Copy(script,Ota(@"worker\update.js"),true);
            node=Ota(@"worker\node.exe");script=Ota(@"worker\update.js");
        }
        var start=new ProcessStartInfo(node,"\""+script+"\" "+args){
            WorkingDirectory=updates,UseShellExecute=false,CreateNoWindow=true,RedirectStandardOutput=true
        };
        start.EnvironmentVariables.Remove("NODE_OPTIONS");
        start.EnvironmentVariables.Remove("NODE_PATH");
        start.EnvironmentVariables["WD_OTA_ROOT"]=Application.StartupPath;
        start.EnvironmentVariables["WD_OTA_WORK"]=updates;
        start.EnvironmentVariables["WD_OTA_PARENT"]=Process.GetCurrentProcess().Id.ToString();
        return Process.Start(start);
    }
    static bool Interrupted(){
        string locked=Ota("updating");
        if(File.Exists(locked)){
            int pid;
            if(int.TryParse(File.ReadAllText(locked),out pid)){
                try{
                    using(var p=Process.GetProcessById(pid)){
                        Guid token;
                        if(!p.HasExited&&p.StartTime.ToUniversalTime()<=File.GetLastWriteTimeUtc(locked).AddSeconds(2))return !(Guid.TryParseExact(probe,"D",out token)&&Environment.GetEnvironmentVariable("WD_OTA_VERSION")==current);
                    }
                }catch(ArgumentException){}
            }
            File.Delete(locked);
        }
        if(!File.Exists(Ota("pending")))return false;
        if(File.Exists(Ota("recovery-failed"))){
            var msg="上次恢复未完成。请检查磁盘空间、文件占用及备份，修复后选择重试。取消将保留备份并退出。\r\n"+
                "Recovery did not complete. Check disk space, locked files and backups before retrying. Cancel to keep the backup and exit.\r\n\r\n"+updates;
            if(MessageBox.Show(msg,"WatchDesk",MessageBoxButtons.RetryCancel,MessageBoxIcon.Warning,MessageBoxDefaultButton.Button2)!=DialogResult.Retry)return true;
        }
        using(var p=Worker("recover "+current,true)){
            if(p.StandardOutput.ReadLine()!="WAIT")throw new IOException();
        }
        return true;
    }
    void UpdateReady(){
        Guid token;
        if(Guid.TryParseExact(probe,"D",out token)&&Environment.GetEnvironmentVariable("WD_OTA_VERSION")==current){
            try{File.WriteAllText(Ota(probe+".ready"),current);}
            catch(IOException){Close();return;}
            try{
                using(var k=Microsoft.Win32.Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Uninstall\WatchDesk",true)){
                    if(k!=null&&String.Equals(k.GetValue("InstallLocation") as string,Application.StartupPath,StringComparison.OrdinalIgnoreCase))k.SetValue("DisplayVersion",current);
                }
            }catch(Exception){}
        }
        if(File.Exists(Ota("rollback"))){
            File.Delete(Ota("rollback"));
            MessageBox.Show(this,T("更新未完成，已保留或恢复原版本。","The update did not complete. The previous version has been retained or restored."),Text);
        }
    }
    async Task<string> RunWorker(string args,bool install){
        using(var p=Worker(args,install)){
            var result=await p.StandardOutput.ReadLineAsync();
            while(result!=null&&result.StartsWith("PROGRESS|",StringComparison.Ordinal)){
                var parts=result.Split('|');
                long bytes=long.Parse(parts[1]),total=long.Parse(parts[2]);
                int pct=(int)(100*bytes/total);
                SetProgress(T("正在下载","Downloading")+"   "+pct+"%   ·   "+SizeText(bytes)+" / "+SizeText(total),pct);
                result=await p.StandardOutput.ReadLineAsync();
            }
            if(result==null)throw new IOException();
            return result;
        }
    }
    void UpdateMessage(string msg){
        if(smoke||closing)return;
        try{
            if(msg=="watchdesk-ota:ready"&&!scheduled){
                scheduled=true;
                updateTimer.Tick+=(s,e)=>CheckUpdate(false);
                updateTimer.Start();
                if(String.IsNullOrEmpty(probe)&&!File.Exists(Ota("rollback")))CheckUpdate(false);
            }else if(msg=="watchdesk-ota:center")ShowCenter();
            else if(msg=="watchdesk-ota:check")CheckUpdate(true);
            else if(msg=="watchdesk-ota:on")File.Delete(Ota("off"));
            else if(msg=="watchdesk-ota:off"){Directory.CreateDirectory(updates);File.WriteAllText(Ota("off"),"1");}
            if(msg!="watchdesk-ota:check")view.CoreWebView2.PostWebMessageAsString(File.Exists(Ota("off"))?"ota:off":"ota:on");
        }catch(Exception){MessageBox.Show(this,T("无法保存更新设置。","Could not save update preferences."),Text);}
    }
    async void CheckUpdate(bool manual){
        if(smoke||closing||(!manual&&File.Exists(Ota("off"))))return;
        if(checking){
            if(manual)MessageBox.Show(this,T("正在检查或下载更新。","An update check or download is in progress."),Text);
            return;
        }
        checking=true;ToggleActions();
        SetProgress(T("正在检查更新…","Checking for updates…"),0);
        bool download=false;
        try{
            string info=await RunWorker("check "+current,false);
            if(closing||(!manual&&File.Exists(Ota("off"))))return;
            if(info=="CURRENT"){
                SetProgress(T("当前已是最新版本。","WatchDesk is up to date."),0);
                if(manual&&!OpenCenter)MessageBox.Show(this,T("当前已是最新版本。","WatchDesk is up to date."),Text);
                return;
            }
            var parts=info.Split('|');
            var version=parts[0];
            if(!manual&&File.Exists(Ota("ignored"))&&File.ReadAllText(Ota("ignored"))==version){
                SetProgress(T("已忽略版本","Skipped version")+" "+version,0);return;
            }
            var notes=Encoding.UTF8.GetString(Convert.FromBase64String(parts[4]));
            var size=(long.Parse(parts[3])/1048576.0).ToString("0.0")+" MiB";
            var mode=parts[2]=="lite"?T("增量包","Lite package"):T("完整包","Full package");
            var header="WatchDesk "+current+" → "+version+"   ·   "+mode+"   "+size;
            var text=header+"\r\n\r\n"+notes+"\r\n\r\n"+T("签名已验证。现在下载？\r\n是 · 下载    否 · 忽略此版本    取消 · 稍后","Signature verified. Download now?\r\nYes · Download    No · Skip this version    Cancel · Later");
            SetProgress(header,0);
            var choice=MessageBox.Show(OpenCenter?center:this,text,Text,MessageBoxButtons.YesNoCancel,MessageBoxIcon.Information,MessageBoxDefaultButton.Button3);
            if(choice==DialogResult.No)File.WriteAllText(Ota("ignored"),version);
            if(choice!=DialogResult.Yes||closing){
                SetProgress(choice==DialogResult.No?T("已忽略版本","Skipped version")+" "+version:T("已推迟下载","Download deferred"),0);
                return;
            }
            download=true;
            if(!OpenCenter){RestoreDesk();ShowCenter();}
            SetProgress(header,0);
            var args=current+" "+version+" "+parts[1]+" "+parts[2];
            Text=T("正在下载并校验更新…","Downloading and verifying update…")+"  "+header;
            if(await RunWorker("download "+args,false)!="OK")throw new IOException();
            if(closing)return;
            Text=T(title,"WatchDesk");
            SetProgress(T("下载和校验完成","Download verified")+"   ·   "+header,100);
            var confirm=T("请先保存编辑。现在加密保存两市自选、布局、公式、策略、交易日志和模拟账户，备份程序、安装更新并重启？","Save edits first. Encrypt watchlists, layouts, formulas, strategies, journals and paper accounts, back up the app, install and restart now?");
            if(MessageBox.Show(OpenCenter?center:this,header+"\r\n\r\n"+confirm,Text,MessageBoxButtons.YesNo,MessageBoxIcon.Question,MessageBoxDefaultButton.Button2)!=DialogResult.Yes)return;
            await Snapshot();
            if(await RunWorker("install "+args,true)!="WAIT")throw new IOException();
            Close();
        }catch(Exception){
            SetProgress(T("更新未完成","Update not completed"),0);
            if(!closing&&(manual||download))MessageBox.Show(OpenCenter?center:this,T("更新检查、下载或验证失败。请检查网络和磁盘空间后重试，当前版本未被替换。","Update check, download or verification failed. Check the connection and disk space, then retry. The installed version has not been replaced."),Text);
        }finally{
            if(!closing)Text=T(title,"WatchDesk");
            checking=false;ToggleActions();RefreshCenter();
        }
    }
}
