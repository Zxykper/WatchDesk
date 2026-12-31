using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;

sealed partial class Desk {
    sealed class BackupEntry {
        public string id {get;set;}
        public string from {get;set;}
        public string to {get;set;}
        public long at {get;set;}
        public long bytes {get;set;}
        public bool protect {get;set;}
        public bool older {get;set;}
    }
    sealed class UpdateEvent {
        public long at {get;set;}
        public string op {get;set;}
        public string from {get;set;}
        public string to {get;set;}
    }
    sealed class Catalog {
        public int invalid {get;set;}
        public BackupEntry[] backups {get;set;}
        public UpdateEvent[] history {get;set;}
    }
    Form center;
    ListView backups,history;
    ProgressBar meter;
    ComboBox snapshotChoice;
    string[] snapshotFiles=new string[0];
    Label updateState,capacity;
    Button deleteSnapshot,revertButton,cleanButton,restoreButton,checkButton;
    bool listing;
    string lastStatus;
    int lastPercent;
    static readonly JavaScriptSerializer json=new JavaScriptSerializer{MaxJsonLength=32*1024*1024};
    static string SizeText(long bytes){
        return bytes<1048576?(bytes/1024.0).ToString("0.0")+" KiB":(bytes/1048576.0).ToString("0.0")+" MiB";
    }
    static string LocalDate(long at){
        return DateTimeOffset.FromUnixTimeMilliseconds(at).LocalDateTime.ToString("yyyy-MM-dd HH:mm");
    }
    static string[] DataKeys(){
        var names=new[]{"watchdesk.v2","wd7.appearance","wd5.lists","wd5.workspaces.v1","wd5.geometry","watchdesk.widgets.v1",
            "watchdesk.modules","watchdesk.shortcuts.v1","wd7.library","wd.strategy.19","watchdesk.journal.v1","watchdesk.paper.slot",
            "watchdesk.paper.v1","watchdesk.paper.v1.2","watchdesk.paper.v1.3"};
        return names.Concat(names.Select(k=>"cn:"+k)).ToArray();
    }
    // Only explicit app records. Never copy the WebView profile, credentials or quote caches.
    async Task Snapshot(){
        var source=view.CoreWebView2.Source;
        if(!source.StartsWith("http://127.0.0.1:18765/",StringComparison.Ordinal))throw new IOException();
        var script="(()=>{const out={};for(const k of "+json.Serialize(DataKeys())+
            "){const v=window.localStorage.getItem(k);if(v!==null)out[k]=v}return out})()";
        var raw=await view.CoreWebView2.ExecuteScriptAsync(script);
        if(raw==null||raw=="null"||source!=view.CoreWebView2.Source)throw new IOException();
        if(raw=="{}")return;
        var latest=Snapshots().FirstOrDefault();
        if(latest!=null){
            try{if(ReadSnapshot(latest)==raw)return;}catch(CryptographicException){}
        }
        var encrypted=ProtectedData.Protect(Encoding.UTF8.GetBytes(raw),null,DataProtectionScope.CurrentUser);
        var folder=Ota("snapshots");
        Directory.CreateDirectory(folder);
        string file=Path.Combine(folder,DateTime.UtcNow.ToString("yyyyMMddHHmmssfff")+"-"+current+".dpapi");
        string temp=file+"."+Guid.NewGuid()+".tmp";
        try{
            using(var stream=new FileStream(temp,FileMode.CreateNew,FileAccess.Write,FileShare.None)){
                stream.Write(encrypted,0,encrypted.Length);stream.Flush(true);
            }
            if(ReadSnapshot(temp)!=raw)throw new IOException();
            File.Move(temp,file);
        }finally{if(File.Exists(temp))File.Delete(temp);}
    }
    static string ReadSnapshot(string file){
        return Encoding.UTF8.GetString(ProtectedData.Unprotect(File.ReadAllBytes(file),null,DataProtectionScope.CurrentUser));
    }
    static string[] Snapshots(){
        return Directory.Exists(Ota("snapshots"))?Directory.GetFiles(Ota("snapshots"),"*.dpapi").Where(x=>System.Text.RegularExpressions.Regex.IsMatch(Path.GetFileName(x),@"^[0-9]{17}-[0-9]+\.[0-9]+\.[0-9]+(?:\.[1-9][0-9]?)?\.dpapi$")).OrderByDescending(x=>x).ToArray():new string[0];
    }
    bool embedded;
    string generation="",releaseNotes="",rate="";
    BackupEntry[] webBackups=new BackupEntry[0];
    void SendUpdate(string msg){
        if(!embedded||closing||view.IsDisposed)return;
        try{
            var web=view.CoreWebView2;
            if(web!=null&&web.Source.StartsWith("http://127.0.0.1:18765/",StringComparison.Ordinal))
                web.PostWebMessageAsString("ota:"+msg);
        }catch(InvalidOperationException){}
    }
    void SendState(){
        if(embedded)SendUpdate("state:"+json.Serialize(new{current,checking,listing,status=lastStatus,percent=lastPercent,notes=releaseNotes,rate}));
    }
    void WebAction(string msg){
        if(!embedded||closing||checking||listing)return;
        var p=msg.Split(':');
        int i;
        if(p.Length!=5||p[3]!=generation||generation==""||!int.TryParse(p[4],out i)||i<0)return;
        if(p[2]=="rollback"||p[2]=="delete"){
            if(i<webBackups.Length)ManageBackup(p[2]=="rollback",webBackups[i]);
        }else if(i<snapshotFiles.Length){
            if(p[2]=="restore")RecoverData(i);
            if(p[2]=="purge")RemoveSnapshot(i);
        }
    }
    void PublishCatalog(Catalog report){
        var files=Snapshots();
        var labels=files.Select(f=>File.GetLastWriteTime(f).ToString("yyyy-MM-dd HH:mm:ss")+" · "+SizeText(new FileInfo(f).Length)).ToArray();
        var token=Guid.NewGuid().ToString("N");
        var packet=json.Serialize(new{
            token,invalid=report.invalid,files=labels,
            programs=SizeText(report.backups.Sum(b=>b.bytes)),
            snapshots=SizeText(files.Sum(f=>new FileInfo(f).Length)),
            backups=report.backups.Select(b=>new{b.from,b.to,b.older,b.protect,date=LocalDate(b.at),size=SizeText(b.bytes)}).ToArray(),
            history=report.history.Take(100).Select(h=>new{h.from,h.to,date=LocalDate(h.at),action=EventName(h.op)}).ToArray()
        });
        generation=token;webBackups=report.backups;snapshotFiles=files;
        SendUpdate("catalog:"+packet);
    }
    void RemoveSnapshot(int index=-1){
        if(index<0)index=snapshotChoice.SelectedIndex;
        if(checking||listing||index<=0||index>=snapshotFiles.Length)return;
        var file=snapshotFiles[index];
        checking=true;ToggleActions();
        try{
            if(!Confirm(T("永久删除此旧快照？现有资料不受影响。","Permanently delete this older snapshot? Current data stays intact.")+"\r\n"+File.GetLastWriteTime(file)))return;
            var files=Snapshots();
            if(!files.Contains(file)||files.First()==file||File.Exists(Ota("updating"))||File.Exists(Ota("pending")))throw new IOException();
            // Require a newer, readable, non-empty recovery point.
            var newer=json.Deserialize<Dictionary<string,string>>(ReadSnapshot(files[0]));
            if(newer==null||newer.Count==0||newer.Keys.Except(DataKeys()).Any())throw new IOException();
            File.Delete(file);
        }catch(Exception){Alert(T("未删除。请检查最新快照是否可读、更新状态及目录权限。","Nothing deleted. Check newest snapshot, update status and folder permissions."));}
        finally{checking=false;ToggleActions();RefreshCenter();}
    }
    async void RecoverData(int index=-1){
        if(checking||listing)return;
        checking=true;ToggleActions();
        try{
            var file=snapshotFiles[index<0?snapshotChoice.SelectedIndex:index];
            if(!Snapshots().Contains(file)||File.Exists(Ota("pending"))||File.Exists(Ota("updating")))throw new IOException();
            var data=json.Deserialize<Dictionary<string,string>>(ReadSnapshot(file));
            var valid=new HashSet<string>(DataKeys());
            if(data==null||data.Keys.Any(k=>!valid.Contains(k)))throw new IOException();
            if(!Confirm(T("从所选加密快照补回缺失的整项记录？已有记录不会被覆盖。请先保存编辑，恢复后重启。","Fill missing records from the selected encrypted snapshot? Existing records stay unchanged. Save edits first and restart afterwards.")+"\r\n"+File.GetLastWriteTime(file)))return;
            if(!view.CoreWebView2.Source.StartsWith("http://127.0.0.1:18765/",StringComparison.Ordinal))throw new IOException();
            var result=await view.CoreWebView2.ExecuteScriptAsync("(()=>{let n=0;const s=window.localStorage;for(const [k,v] of Object.entries("+json.Serialize(data)+"))if(s.getItem(k)===null){s.setItem(k,v);n++}return n})()");
            int count;
            if(!int.TryParse(result,out count))throw new IOException();
            MessageBox.Show(OpenCenter?center:this,T("已补回记录数（重启后生效）","Records restored (restart to apply)")+"  "+count,Text);
        }catch(Exception){Alert(T("无法完整恢复，请检查快照和可用空间。","Could not complete recovery. Check the snapshot and free space."));}
        finally{checking=false;ToggleActions();}
    }
    bool OpenCenter {get{return center!=null&&!center.IsDisposed;}}
    BackupEntry Selected {get{return backups.SelectedItems.Count==1?(BackupEntry)backups.SelectedItems[0].Tag:null;}}
    void ToggleActions(){
        SendState();
        if(!OpenCenter)return;
        var row=Selected;
        bool enabled=!checking&&!listing;
        checkButton.Enabled=enabled;
        revertButton.Enabled=enabled&&row!=null&&row.older;
        cleanButton.Enabled=enabled&&row!=null&&!row.protect;
        snapshotChoice.Enabled=enabled&&snapshotFiles.Length>0;
        deleteSnapshot.Enabled=snapshotChoice.Enabled&&snapshotChoice.SelectedIndex>0;
        restoreButton.Enabled=snapshotChoice.Enabled&&snapshotChoice.SelectedIndex>=0;
    }
    void SetProgress(string text,int percent){
        lastStatus=text;lastPercent=percent;SendState();
        if(!OpenCenter)return;
        updateState.Text=text;
        meter.Value=Math.Min(100,Math.Max(0,percent));
    }
    void Alert(string text){
        if(!closing)MessageBox.Show(OpenCenter?center:this,text,T("更新管理中心","Update center"),MessageBoxButtons.OK,MessageBoxIcon.Warning);
    }
    bool Confirm(string text){
        return MessageBox.Show(OpenCenter?center:this,text,T("更新管理中心","Update center"),MessageBoxButtons.YesNo,MessageBoxIcon.Warning,MessageBoxDefaultButton.Button2)==DialogResult.Yes;
    }
    Button ActionButton(string label,EventHandler action){
        var b=new Button{Text=label,AutoSize=true,Height=32,Padding=new Padding(5,2,5,2)};
        b.Click+=action;
        return b;
    }
    ListView Table(string[] titles,int[] widths){
        var table=new ListView{Dock=DockStyle.Fill,View=System.Windows.Forms.View.Details,FullRowSelect=true,MultiSelect=false,HideSelection=false,HeaderStyle=ColumnHeaderStyle.Nonclickable};
        for(int i=0;i<titles.Length;i++)table.Columns.Add(titles[i],widths[i]);
        return table;
    }
    void ShowCenter(){
        if(smoke||closing)return;
        if(embedded&&!safeMode){SendUpdate("open");return;}
        if(OpenCenter){center.Activate();RefreshCenter();return;}
        center=new Form{Text=T("更新管理中心","Update center")+"  ·  WatchDesk "+current,
            Font=new Font("Microsoft YaHei UI",9),MinimumSize=new Size(720,540),ClientSize=new Size(790,595),
            StartPosition=FormStartPosition.CenterParent,AutoScaleMode=AutoScaleMode.Dpi,Icon=Icon};
        var layout=new TableLayoutPanel{Dock=DockStyle.Fill,ColumnCount=1,RowCount=8,Padding=new Padding(16),AutoScroll=true};
        layout.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,100));
        foreach(int height in new[]{32,16,48,54,0,46,34,0})
            layout.RowStyles.Add(height==0?new RowStyle(SizeType.Percent,50):new RowStyle(SizeType.Absolute,height));
        updateState=new Label{Text=T("当前版本","Current version")+"   "+current,Dock=DockStyle.Fill,AutoEllipsis=true};
        meter=new ProgressBar{Dock=DockStyle.Fill,Style=ProgressBarStyle.Continuous};
        var bar=new FlowLayoutPanel{Dock=DockStyle.Fill,WrapContents=false,AutoScroll=true};
        checkButton=ActionButton(T("检查更新","Check now"),(s,e)=>CheckUpdate(true));
        revertButton=ActionButton(T("回退到所选版本","Roll back"),(s,e)=>ManageBackup(true));
        cleanButton=ActionButton(T("删除所选备份","Delete backup"),(s,e)=>ManageBackup(false));
        restoreButton=ActionButton(T("补回缺失数据","Restore missing data"),(s,e)=>RecoverData());
        deleteSnapshot=ActionButton(T("删除旧快照","Delete snapshot"),(s,e)=>RemoveSnapshot());
        var dataBar=new FlowLayoutPanel{Dock=DockStyle.Fill,WrapContents=false,AutoScroll=true};
        snapshotChoice=new ComboBox{DropDownStyle=ComboBoxStyle.DropDownList,Width=270,Margin=new Padding(5,8,5,0)};
        snapshotChoice.SelectedIndexChanged+=(s,e)=>ToggleActions();
        dataBar.Controls.AddRange(new Control[]{new Label{Text=T("加密快照","Snapshot"),AutoSize=true,Margin=new Padding(4,11,4,0)},snapshotChoice,restoreButton,deleteSnapshot});
        bar.Controls.AddRange(new Control[]{checkButton,revertButton,cleanButton,ActionButton(T("刷新","Refresh"),(s,e)=>RefreshCenter())});
        capacity=new Label{Dock=DockStyle.Fill,AutoEllipsis=true};
        backups=Table(new[]{T("备份时间","Backup time"),T("原版本","Previous"),T("目标版本","Target"),T("占用","Size"),T("状态","Status")},new[]{165,90,90,110,170});
        history=Table(new[]{T("本机时间","Local time"),T("操作","Action"),T("来源版本","From"),T("相关版本","Related version")},new[]{165,180,120,160});
        backups.SelectedIndexChanged+=(s,e)=>ToggleActions();
        layout.Controls.Add(updateState);layout.Controls.Add(meter);layout.Controls.Add(bar);layout.Controls.Add(capacity);
        layout.Controls.Add(backups);layout.Controls.Add(dataBar);layout.Controls.Add(new Label{Text=T("更新历史 · 最近 100 条","Update history · Last 100 events"),Dock=DockStyle.Fill,TextAlign=ContentAlignment.MiddleLeft});
        layout.Controls.Add(history);
        center.Controls.Add(layout);
        center.Show(this);
        if(lastStatus!=null)SetProgress(lastStatus,lastPercent);
        RefreshCenter();
    }
    string EventName(string op){
        switch(op){
            case "backup":return T("已创建备份","Backup created");
            case "download":return T("已下载并验证","Download verified");
            case "install":return T("升级成功","Installed");
            case "rollback":return T("回退成功","Rolled back");
            case "recover":return T("中断恢复","Recovered");
            case "delete":return T("已删除程序备份","Backup deleted");
            default:return T("操作失败","Failed");
        }
    }
    async void RefreshCenter(){
        if((!OpenCenter&&!embedded)||listing||closing||checking)return;
        generation="";
        listing=true;ToggleActions();
        try{
            var report=json.Deserialize<Catalog>(await RunWorker("catalog "+current,false));
            if(closing)return;
            if(embedded){PublishCatalog(report);return;}
            if(!OpenCenter)return;
            backups.Items.Clear();history.Items.Clear();
            foreach(var b in report.backups){
                var state=b.protect?T("最近回退点 · 保留","Latest · protected"):b.older?T("回退前需验证","Verify before use"):T("仅保留","Archive");
                backups.Items.Add(new ListViewItem(new[]{LocalDate(b.at),b.from,b.to,SizeText(b.bytes),state}){Tag=b});
            }
            foreach(var h in report.history)history.Items.Add(new ListViewItem(new[]{LocalDate(h.at),EventName(h.op),h.from,h.to}));
            var snapshots=Snapshots();
            var previous=snapshotChoice.SelectedIndex>=0?snapshotFiles[snapshotChoice.SelectedIndex]:null;
            snapshotChoice.Items.Clear();
            snapshotFiles=snapshots;
            foreach(var file in snapshots)snapshotChoice.Items.Add(File.GetLastWriteTime(file).ToString("yyyy-MM-dd HH:mm:ss")+"   ·   "+SizeText(new FileInfo(file).Length)+(file==snapshots[0]?T(" · 保留"," · Protected"):""));
            if(snapshots.Length>0)snapshotChoice.SelectedIndex=Math.Max(0,Array.IndexOf(snapshots,previous));
            capacity.Text=T("程序备份","Program backups")+"  "+report.backups.Length+" · "+SizeText(report.backups.Sum(b=>b.bytes))+
                T("     加密快照","     Encrypted snapshots")+"  "+snapshots.Length+" · "+SizeText(snapshots.Sum(f=>new FileInfo(f).Length))+
                (report.invalid>0?T("   未识别 ","   Unrecognized ")+report.invalid:"")+"\r\n"+
                T("删除程序备份不会清除个人数据。仅显示可识别的备份。","Deleting a program backup leaves user data intact. Only recognized backups are listed.");
        }catch(Exception){if(embedded)SendUpdate("catalog-error");if(OpenCenter)capacity.Text=T("无法读取备份记录。","Could not read backups.");}
        finally{listing=false;ToggleActions();}
    }
    async void ManageBackup(bool rollback,BackupEntry row=null){
        if(checking||listing)return;
        if(row==null&&OpenCenter)row=Selected;
        if(row==null||(rollback?!row.older:row.protect))return;
        var prompt=rollback?
            T("回退后会重启。请先保存编辑。将验证旧版签名清单（必要时连接 GitHub），备份当前程序，并加密保存两市自选、布局、公式、策略、交易日志和模拟账户。旧版可能无法识别较新的数据。","Save edits first. Verify the older signed manifest (GitHub if needed), back up this version, encrypt watchlists, layouts, formulas, strategies, journals and paper accounts, then restart? Older versions may not understand newer data."):
            T("永久删除这个程序备份？部分旧版回退可能依赖其中的文件。个人数据和加密快照不会删除。","Permanently delete this program backup? Older versions may depend on its files. Personal data and encrypted snapshots will remain.");
        var subject=rollback?current+" → "+row.from:T("程序备份 ","Program backup ")+row.from+"   ·   "+LocalDate(row.at);
        if(!Confirm(subject+"   ·   "+SizeText(row.bytes)+"\r\n\r\n"+prompt))return;
        checking=true;ToggleActions();
        try{
            if(rollback){
                SetProgress(T("正在保存数据并核验旧版文件…","Saving data and verifying previous files…"),0);
                await Snapshot();
                if(await RunWorker("rollback "+current+" "+row.from+" "+row.id,true)!="WAIT")throw new IOException();
                Close();
            }else{
                if(await RunWorker("delete "+current+" "+row.id,false)!="OK")throw new IOException();
                SetProgress(T("程序备份已删除","Program backup deleted"),0);
            }
        }catch(Exception){
            SetProgress(T("操作未完成","Action not completed"),0);
            Alert(T("无法完成操作。请检查网络、备份完整性和磁盘空间。","Check connectivity, backup integrity and disk space, then try again."));
        }finally{checking=false;ToggleActions();RefreshCenter();}
    }
}
