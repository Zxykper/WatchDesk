using System;
using System.Diagnostics;
using System.IO;
using System.Text;
using System.Threading.Tasks;
using System.Windows.Forms;

sealed partial class Desk {
    static readonly Version buildVersion=typeof(Desk).Assembly.GetName().Version;
    static readonly string current=buildVersion.ToString(buildVersion.Revision>0?4:3);
    static readonly string updates=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"WatchDesk","OTA");
    static readonly string probe=Environment.GetEnvironmentVariable("WD_OTA_PROBE");
    bool checking,scheduled;
    string available="";
    void Badge(string version){
        available=version;
        if(!closing&&view.CoreWebView2!=null)view.CoreWebView2.PostWebMessageAsString("ota:available:"+version);
    }
    string Failure(string code){
        switch(code){
            case "network":return T("无法连接更新源。检查网络或代理后重试，支持断点续传。","Source unavailable. Check connection or proxy and retry to resume.");
            case "disk":return T("无法写入更新文件。检查磁盘空间、目录权限和文件占用。","Cannot write update. Check free space, permissions and locked files.");
            case "verify":return T("更新校验失败，已停止。请重新检查官方发布版本。","Verification failed. Update stopped. Check the official release again.");
            case "snapshot":return T("加密快照失败。请检查当前 Windows 账户及磁盘空间，导出重要数据后重试。","Snapshot failed. Check your Windows account and free space. Export important data before retrying.");
            default:return T("无法启动安装。请退出其他实例并检查目录写入权限。","Cannot start installation. Close other instances and check write permissions.");
        }
    }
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
            MessageBox.Show(this,T("更新未完成，已保留或恢复原版本。请关闭占用文件的程序，检查磁盘空间和 WebView2 后重试。","Previous version retained or restored. Close programs using app files, check free space and WebView2, then retry."),Text);
        }
    }
    async Task<string> RunWorker(string args,bool install){
        using(var p=Worker(args,install)){
            var clock=Stopwatch.StartNew();long first=-1;
            var result=await p.StandardOutput.ReadLineAsync();
            while(result!=null&&result.StartsWith("PROGRESS|",StringComparison.Ordinal)){
                var parts=result.Split('|');
                long bytes=long.Parse(parts[1]),total=long.Parse(parts[2]);
                int pct=(int)(100*bytes/total);
                if(first<0){first=bytes;clock.Restart();}
                if(bytes>first&&clock.ElapsedMilliseconds>=500){
                    long speed=(long)((bytes-first)/clock.Elapsed.TotalSeconds);
                    if(speed>0)rate=SizeText(speed)+"/s · ~"+((total-bytes)/speed)+" s";
                }
                SetProgress(T("正在下载","Downloading")+"   "+pct+"%   ·   "+SizeText(bytes)+" / "+SizeText(total),pct);
                result=await p.StandardOutput.ReadLineAsync();
            }
            rate="";
            if(result==null)throw new IOException();
            if(result.StartsWith("ERROR|",StringComparison.Ordinal))throw new InvalidDataException(result.Substring(6));
            return result;
        }
    }
    // Keep verified package arguments in the host. Only a single, short-lived
    // decision for the active document can advance a transaction.
    TaskCompletionSource<bool> offer;
    string offerId;
    void ResolveOffer(bool accepted){
        var pending=offer;
        offer=null;offerId=null;
        if(pending!=null)pending.TrySetResult(accepted);
    }
    async Task<DialogResult> AskUpdate(string version,string mode,string size,string notes,bool install){
        if(!embedded||safeMode||closing)return DialogResult.Cancel;
        var id=Guid.NewGuid().ToString("N");
        var pending=new TaskCompletionSource<bool>();
        offer=pending;offerId=id;
        try{
            SendUpdate("offer:"+json.Serialize(new{id,version,mode,size,notes,install}));
            var done=await Task.WhenAny(pending.Task,Task.Delay(TimeSpan.FromMinutes(10)));
            return done==pending.Task&&pending.Task.Result&&embedded&&!closing?DialogResult.Yes:DialogResult.Cancel;
        }finally{
            if(offer==pending)ResolveOffer(false);
            SendUpdate("dismiss:"+id);
        }
    }
    void UpdateMessage(string msg){
        if(smoke||closing)return;
        try{
            if(msg.StartsWith("watchdesk-ota:reply:",StringComparison.Ordinal)){
                if(embedded&&!safeMode&&offer!=null){
                    var prefix="watchdesk-ota:reply:"+offerId+":";
                    if(msg==prefix+"accept"||msg==prefix+"later")ResolveOffer(msg==prefix+"accept");
                }
                return;
            }
            if(msg=="watchdesk-ota:embedded"&&!safeMode&&!OpenCenter){embedded=true;SendState();return;}
            if(msg=="watchdesk-ota:catalog"&&embedded){RefreshCenter();return;}
            if(msg.StartsWith("watchdesk-ota:action:",StringComparison.Ordinal)){WebAction(msg);return;}
            if(msg=="watchdesk-ota:ready"&&!scheduled&&!safeMode){
                scheduled=true;
                updateTimer.Tick+=(s,e)=>CheckUpdate(false);
                updateTimer.Start();
                if(String.IsNullOrEmpty(probe)&&!File.Exists(Ota("rollback")))CheckUpdate(false);
            }else if(msg=="watchdesk-ota:download-on"){
                Directory.CreateDirectory(updates);File.WriteAllText(Ota("auto-download"),"1");
            }else if(msg=="watchdesk-ota:download-off")File.Delete(Ota("auto-download"));
            else if(msg=="watchdesk-ota:center")ShowCenter();
            else if(msg=="watchdesk-ota:check")CheckUpdate(true);
            else if(msg=="watchdesk-ota:on")File.Delete(Ota("off"));
            else if(msg=="watchdesk-ota:off"){Directory.CreateDirectory(updates);File.WriteAllText(Ota("off"),"1");}
            if(msg!="watchdesk-ota:check"){
                Badge(available);
                view.CoreWebView2.PostWebMessageAsString(File.Exists(Ota("auto-download"))?"ota:download-on":"ota:download-off");
            }
            if(msg!="watchdesk-ota:check")view.CoreWebView2.PostWebMessageAsString(File.Exists(Ota("off"))?"ota:off":"ota:on");
        }catch(Exception){MessageBox.Show(this,T("无法保存更新设置。","Could not save update preferences."),Text);}
    }
    async void CheckUpdate(bool manual){
        if(smoke||closing||(!manual&&File.Exists(Ota("off"))))return;
        if(checking){
            if(manual&&!embedded)MessageBox.Show(this,T("正在检查或下载更新。","An update check or download is in progress."),Text);
            return;
        }
        releaseNotes=rate="";checking=true;ToggleActions();
        SetProgress(T("正在检查更新…","Checking for updates…"),0);
        bool download=false,inApp=embedded;
        string stage="disk";
        try{
            string info=await RunWorker("check "+current,false);
            if(closing||(inApp&&!embedded)||(!manual&&File.Exists(Ota("off"))))return;
            if(info=="CURRENT"){
                Badge("");
                SetProgress(T("当前已是最新版本。","WatchDesk is up to date."),0);
                if(manual&&!OpenCenter&&!embedded)MessageBox.Show(this,T("当前已是最新版本。","WatchDesk is up to date."),Text);
                return;
            }
            var parts=info.Split('|');
            var version=parts[0];
            if(!manual&&File.Exists(Ota("ignored"))&&File.ReadAllText(Ota("ignored"))==version){
                Badge("");SetProgress(T("已忽略版本","Skipped version")+" "+version,0);return;
            }
            var notes=Encoding.UTF8.GetString(Convert.FromBase64String(parts[4]));
            releaseNotes=notes;
            var size=(long.Parse(parts[3])/1000000.0).ToString("0.0",System.Globalization.CultureInfo.InvariantCulture)+"MB";
            var mode=parts[2]=="lite"?T("增量包","Lite package"):T("完整包","Full package");
            var header="WatchDesk "+current+" → "+version+"   ·   "+mode+"   "+size;
            var text=header+"\r\n\r\n"+notes+"\r\n\r\n"+T("签名已验证。现在下载？\r\n是 · 下载    否 · 忽略此版本    取消 · 稍后","Signature verified. Download now?\r\nYes · Download    No · Skip this version    Cancel · Later");
            SetProgress(header,0);
            Badge(version);
            bool automatic=!manual&&File.Exists(Ota("auto-download"));
            var choice=automatic?DialogResult.Yes:embedded?await AskUpdate(version,mode,size,notes,false):MessageBox.Show(OpenCenter?center:this,text,Text,MessageBoxButtons.YesNoCancel,MessageBoxIcon.Information,MessageBoxDefaultButton.Button3);
            if(choice==DialogResult.No){File.WriteAllText(Ota("ignored"),version);Badge("");}
            if(choice!=DialogResult.Yes||closing){
                SetProgress(choice==DialogResult.No?T("已忽略版本","Skipped version")+" "+version:T("已推迟下载","Download deferred"),0);
                return;
            }
            download=true;
            if(!automatic&&!OpenCenter&&!embedded){RestoreDesk();ShowCenter();}
            SetProgress(header,0);
            var args=current+" "+version+" "+parts[1]+" "+parts[2];
            Text=T("正在下载并校验更新…","Downloading and verifying update…")+"  "+header;
            if(await RunWorker("download "+args,false)!="OK")throw new IOException();
            if(closing||(inApp&&!embedded))return;
            Text=WindowTitle;
            SetProgress(T("下载和校验完成","Download verified")+"   ·   "+header,100);
            var confirm=T("请先保存编辑。现在加密保存两市自选、布局、公式、策略、交易日志和模拟账户，备份程序、安装更新并重启？","Save edits first. Encrypt watchlists, layouts, formulas, strategies, journals and paper accounts, back up the app, install and restart now?");
            if(automatic)confirm+=T("\r\n是 · 安装    否 · 忽略此版本    取消 · 稍后","\r\nYes · Install    No · Skip version    Cancel · Later");
            var installChoice=embedded?await AskUpdate(version,mode,size,notes,true):MessageBox.Show(OpenCenter?center:this,header+"\r\n\r\n"+(automatic?notes+"\r\n\r\n":"")+confirm,Text,
                automatic?MessageBoxButtons.YesNoCancel:MessageBoxButtons.YesNo,MessageBoxIcon.Question,automatic?MessageBoxDefaultButton.Button3:MessageBoxDefaultButton.Button2);
            if(automatic&&installChoice==DialogResult.No){File.WriteAllText(Ota("ignored"),version);Badge("");}
            if(installChoice!=DialogResult.Yes||closing){
                if(!closing&&embedded)SetProgress(T("已推迟安装","Installation deferred")+"   ·   "+header,100);
                return;
            }
            stage="snapshot";await Snapshot();stage="install";
            if(await RunWorker("install "+args,true)!="WAIT")throw new IOException();
            Close();
        }catch(Exception ex){
            var tip=Failure(ex is InvalidDataException?ex.Message:stage);
            SetProgress(tip,0);
            if(embedded)SendUpdate("error:"+tip);
            else if(!inApp&&!closing&&(manual||download))MessageBox.Show(OpenCenter?center:this,tip,Text);
        }finally{
            if(!closing)Text=WindowTitle;
            rate="";checking=false;ToggleActions();RefreshCenter();
        }
    }
}
