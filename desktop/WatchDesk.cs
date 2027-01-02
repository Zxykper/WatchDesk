using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
[assembly:System.Reflection.AssemblyTitle("WatchDesk")]
[assembly:System.Reflection.AssemblyProduct("观澜 WatchDesk")]
[assembly:System.Reflection.AssemblyVersion("1.7.21.0")]

// Native first frame: no web runtime, network or minimum display duration.
sealed class StartupScreen : Label {
    readonly System.Windows.Forms.Timer frames = new System.Windows.Forms.Timer { Interval=32 };
    readonly Stopwatch elapsed = new Stopwatch();
    public bool English {get;set;}
    public StartupScreen(){
        AutoSize=false;
        DoubleBuffered=true;
        ResizeRedraw=true;
        AccessibleRole=AccessibleRole.StatusBar;
        frames.Tick+=(s,e)=>Invalidate(RingBounds(5));
    }
    Rectangle RingBounds(int padding){
        int r=(int)Math.Round((17+padding)*DeviceDpi/96.0);
        return new Rectangle(Width/2-r,Height/2-r,2*r,2*r);
    }
    void UpdateAnimation(){
        bool run=Visible&&IsHandleCreated&&String.IsNullOrEmpty(Text)&&SystemInformation.IsMenuAnimationEnabled;
        if(run)elapsed.Start();else elapsed.Stop();
        frames.Enabled=run;
    }
    protected override void OnHandleCreated(EventArgs e){base.OnHandleCreated(e);UpdateAnimation();}
    protected override void OnVisibleChanged(EventArgs e){base.OnVisibleChanged(e);UpdateAnimation();}
    protected override void OnTextChanged(EventArgs e){
        base.OnTextChanged(e);
        if(!String.IsNullOrEmpty(Text))AccessibleName=Text;
        UpdateAnimation();
        Invalidate();
    }
    protected override void Dispose(bool disposing){
        if(disposing)frames.Dispose();
        base.Dispose(disposing);
    }
    protected override void OnPaint(PaintEventArgs e){
        if(!String.IsNullOrEmpty(Text)){base.OnPaint(e);return;}
        var g=e.Graphics;
        float scale=DeviceDpi/96f;
        g.SmoothingMode=System.Drawing.Drawing2D.SmoothingMode.AntiAlias;
        var ring=RingBounds(0);
        using(var pen=new Pen(Color.FromArgb(52,255,255,255),2.2f*scale)){
            g.DrawEllipse(pen,ring);
            float angle=(elapsed.ElapsedMilliseconds%1100)*360f/1100-90;
            pen.StartCap=pen.EndCap=System.Drawing.Drawing2D.LineCap.Round;
            for(int i=0;i<48;i++){
                pen.Color=Color.FromArgb(12+i*5,103,224,210);
                g.DrawArc(pen,ring,angle+i*4,4.2f);
            }
        }
        int y=Height-(int)Math.Round(42*scale);
        if(e.ClipRectangle.Bottom<y-22*scale)return;
        string brand=English?"WatchDesk":"观澜  WatchDesk";
        var flags=TextFormatFlags.NoPadding|TextFormatFlags.SingleLine|TextFormatFlags.NoPrefix;
        using(var font=new Font("Microsoft YaHei UI",15*scale,FontStyle.Bold,GraphicsUnit.Pixel))
        using(var stroke=new Pen(Color.FromArgb(88,218,207),3)){
            var size=TextRenderer.MeasureText(g,brand,font,Size.Empty,flags);
            float left=(Width-size.Width-34*scale)/2;
            stroke.StartCap=stroke.EndCap=System.Drawing.Drawing2D.LineCap.Round;
            stroke.LineJoin=System.Drawing.Drawing2D.LineJoin.Round;
            var state=g.Save();
            g.TranslateTransform(left,y-11*scale);
            g.ScaleTransform(.85f*scale,.85f*scale);
            g.DrawLines(stroke,new[]{new Point(2,20),new Point(10,8),new Point(16,16),new Point(26,3)});
            g.DrawLine(stroke,13,23,26,10);
            g.Restore(state);
            TextRenderer.DrawText(g,brand,font,new Point((int)(left+34*scale),y-size.Height/2),Color.FromArgb(226,230,235),flags);
        }
    }
}

sealed partial class Desk : Form {
    // Keep the sealed device grant outside user exports and OTA snapshots.
    string DeviceGrant(string command){
        if(smoke)return "error";
        string profile=Environment.GetEnvironmentVariable("WEBVIEW2_USER_DATA_FOLDER");
        string path=Path.Combine(String.IsNullOrEmpty(profile)?Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData):profile,"WatchDesk.Auth","device.bin");
        var scope=System.Security.Cryptography.DataProtectionScope.CurrentUser;
        try{
            if(command=="clear"){File.Delete(path);return "ok";}
            if(command=="read"){
                if(!File.Exists(path))return "";
                var raw=System.Security.Cryptography.ProtectedData.Unprotect(File.ReadAllBytes(path),null,scope);
                return System.Text.Encoding.ASCII.GetString(raw);
            }
            if(!command.StartsWith("save:",StringComparison.Ordinal)||command.Length>2053)return "error";
            string value=command.Substring(5);
            if(!System.Text.RegularExpressions.Regex.IsMatch(value,@"^[A-Za-z0-9_.-]{100,2048}$"))return "error";
            Directory.CreateDirectory(Path.GetDirectoryName(path));
            File.WriteAllBytes(path,System.Security.Cryptography.ProtectedData.Protect(System.Text.Encoding.ASCII.GetBytes(value),null,scope));
            return "ok";
        }catch(Exception){return "error";}
    }
    [DllImport("dwmapi.dll")]
    static extern int DwmSetWindowAttribute(IntPtr hwnd,int attr,ref int val,int len);
    readonly WebView2 view = new WebView2();
    readonly NotifyIcon tray = new NotifyIcon();
    readonly StartupScreen status = new StartupScreen();
    readonly string data;
    readonly bool smoke, safeMode;
    readonly bool english;
    // Written by Setup and by the page. The shell applies it from the next start.
    string LanguageFile { get { return Path.Combine(data,"language.txt"); } }
    string T(string zh,string en){return english?en:zh;}
    Process host;
    bool closing, started, full;
    FormWindowState prior, restored=FormWindowState.Maximized;
    Rectangle priorBounds;
    RegisteredWaitHandle listener;
    readonly EventWaitHandle activation;
    const string title = "观澜  ·  WatchDesk";
    [STAThread]
    static void Main(string[] args) {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        bool smoke=Array.IndexOf(args,"--smoke-test")>=0;
        bool safe=Array.IndexOf(args,"--safe-mode")>=0||(!smoke&&(Control.ModifierKeys&Keys.Shift)!=0);
        bool owner;
        using(var signal=new EventWaitHandle(false,EventResetMode.AutoReset,
              smoke?null:@"Local\WatchDesk.Desktop.Activate",out owner)){
            if(!owner){signal.Set();return;}
            // The activation event is session-local. Serialize access to the same
            // Windows profile even when a second session starts another copy.
            FileStream lease=null;
            if(!smoke){
                try{
                    var home=Path.GetDirectoryName(updates);
                    Directory.CreateDirectory(home);
                    lease=new FileStream(Path.Combine(home,"desktop.lock"),FileMode.OpenOrCreate,FileAccess.ReadWrite,FileShare.None,1,FileOptions.DeleteOnClose);
                }catch(IOException){return;}
                catch(UnauthorizedAccessException){MessageBox.Show("无法访问个人目录。\r\nCannot access the profile directory.","WatchDesk");return;}
            }
            using(lease){
                if(!smoke){
                    try{if(Interrupted())return;}
                    catch(Exception){MessageBox.Show("无法恢复更新，请检查安装目录及备份。\r\nUpdate recovery failed. Check the application directory and backup.","WatchDesk");return;}
                }
                using(var desk=new Desk(signal,smoke,safe))Application.Run(desk);
            }
        }
    }
    Desk(EventWaitHandle signal,bool test,bool safe) {
        safeMode=safe;
        activation=signal;smoke=test;
        data=smoke?Path.Combine(Path.GetTempPath(),"WatchDesk-Test-"+Guid.NewGuid().ToString("N")):
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"WatchDesk");
        try{english=File.ReadAllText(LanguageFile).Trim()=="en";}catch(IOException){}catch(UnauthorizedAccessException){}
        Text=WindowTitle;
        Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        BackColor=Color.FromArgb(33,34,38);
        MinimumSize=new Size(780,560);
        Size=new Size(1240,820);
        StartPosition=FormStartPosition.CenterScreen;
        if(smoke){Opacity=0;ShowInTaskbar=false;Environment.ExitCode=1;}
        else if(safeMode||!RecallBounds(this,"main"))WindowState=FormWindowState.Maximized;
        ResizeEnd+=(s,e)=>{if(!full&&!safeMode&&!smoke)SaveBounds(this,"main");};
        status.Dock=DockStyle.Fill;
        status.ForeColor=Color.FromArgb(100,222,203);
        status.Font=new Font("Microsoft YaHei UI",13);
        status.TextAlign=ContentAlignment.MiddleCenter;
        status.English=english;
        status.AccessibleName=T("正在启动本机行情服务…","Starting the local quote service…");
        view.Dock=DockStyle.Fill;view.DefaultBackgroundColor=BackColor;
        Controls.Add(view);Controls.Add(status);status.BringToFront();
        tray.Text=T(title,"WatchDesk");tray.Icon=Icon;
        tray.DoubleClick+=(s,e)=>RestoreDesk();
        tray.BalloonTipClicked+=(s,e)=>{
            RestoreDesk();
            try{if(!view.IsDisposed && view.CoreWebView2!=null)view.CoreWebView2.PostWebMessageAsString("watchdesk-open-inbox");}
            catch(InvalidOperationException){}
        };
        var menu=new ContextMenuStrip();
        menu.Items.Add(T("打开观澜","Open WatchDesk"),null,(s,e)=>RestoreDesk());
        menu.Items.Add(T("隐藏到托盘","Hide to tray"),null,(s,e)=>Hide());
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add(T("更新管理中心","Update center"),null,(s,e)=>{RestoreDesk();ShowCenter();});
        menu.Items.Add(T("检查更新","Check for updates"),null,(s,e)=>CheckUpdate(true));
        menu.Items.Add(T("退出观澜","Exit WatchDesk"),null,(s,e)=>Close());
        tray.ContextMenuStrip=menu;
        Resize+=(s,e)=>{if(WindowState!=FormWindowState.Minimized)restored=WindowState;};
    }
    string WindowTitle { get {return T(title,"WatchDesk")+(safeMode?T(" · 安全模式"," · Safe mode"):"");} }
    void OfferRecovery(){
        if(closing||!safeMode||smoke||!String.IsNullOrEmpty(probe))return;
        var answer=MessageBox.Show(this,T("已启用原生标题栏。现在连接 GitHub 检查更新？选择否可继续使用安全模式。","Using the native title bar. Check GitHub for updates now? Choose No to continue in safe mode."),
            WindowTitle,MessageBoxButtons.YesNo,MessageBoxIcon.Information,MessageBoxDefaultButton.Button2);
        if(answer==DialogResult.Yes&&!closing)CheckUpdate(true);
    }
    void RestoreDesk(){
        if(closing)return;
        Show();
        if(WindowState==FormWindowState.Minimized)WindowState=restored;
        Activate();
    }
    void Report(string message){
        if(closing)return;
        if(integrated)Frame(false);
        if(smoke){Console.Error.WriteLine(message);Close();return;}
        RestoreDesk();status.Text=message;status.Visible=true;status.BringToFront();
    }
    protected override async void OnShown(EventArgs e){
        base.OnShown(e);
        int dark=1;DwmSetWindowAttribute(Handle,20,ref dark,4);
        tray.Visible=!smoke;
        listener=ThreadPool.RegisterWaitForSingleObject(activation,(s,t)=>{
            if(!closing&&IsHandleCreated)BeginInvoke(new Action(RestoreDesk));
        },null,Timeout.Infinite,false);
        try{
            Directory.CreateDirectory(data);
            var root=Path.Combine(Application.StartupPath,"runtime");
            var start=new ProcessStartInfo(Path.Combine(root,"node.exe"),"desktop/host.js"+(smoke?" --test":"")){
                WorkingDirectory=root,UseShellExecute=false,CreateNoWindow=true,
                RedirectStandardInput=true,RedirectStandardOutput=true
            };
            start.EnvironmentVariables["WATCHDESK_DATA"]=data;
            host=Process.Start(start);
            var hello=host.StandardOutput.ReadLineAsync();
            if(await Task.WhenAny(hello,Task.Delay(12000))!=hello)throw new Exception(T("本机服务启动超时","The local service took too long to start."));
            if(closing)return;
            var result=await hello;
            if(result=="BUSY")throw new Exception(T("本机端口 18765 已占用，请关闭占用该端口的程序后重试。","Local port 18765 is in use. Close the program using it and try again."));
            int port;
            if(result==null||!result.StartsWith("READY ")||!int.TryParse(result.Substring(6),out port)||(!smoke&&port!=18765))
                throw new Exception(T("本机服务启动失败，请完整解压程序包。","The local service failed to start. Extract the whole package first."));
            string origin="http://127.0.0.1:"+port+"/";
            host.Exited+=(o,a)=>{if(!closing&&IsHandleCreated)BeginInvoke(new Action(()=>Report(T("本机服务已停止，请重新启动观澜。","The local service stopped. Restart WatchDesk."))));};
            host.EnableRaisingEvents=true;
            status.AccessibleName=T("正在载入工作区…","Loading the workspace…");
            var env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(data,"Profile"));
            if(closing)return;
            await view.EnsureCoreWebView2Async(env);
            if(closing)return;
            var web=view.CoreWebView2;
            int percent;
            if(smoke&&int.TryParse(Environment.GetEnvironmentVariable("WD_TEST_SCALE"),out percent)&&percent>=100&&percent<=200){
                var ratio=await web.ExecuteScriptAsync("window.devicePixelRatio");
                double dpi;
                if(!Double.TryParse(ratio,System.Globalization.NumberStyles.Float,System.Globalization.CultureInfo.InvariantCulture,out dpi)||dpi<=0)throw new InvalidOperationException();
                view.ZoomFactor=percent/(100.0*dpi);
            }

            try{
                // Keep WebView2 hit testing in client mode, including modal backdrops.
                if(!safeMode)await web.AddScriptToExecuteOnDocumentCreatedAsync("if(window===top)window.deskFrame=true;");
                web.NavigationCompleted+=(o,a)=>{if(!closing&&!a.IsSuccess&&a.WebErrorStatus!=CoreWebView2WebErrorStatus.OperationCanceled)Frame(false);};
            }catch(NotImplementedException){}
            web.Settings.IsStatusBarEnabled=false;
            web.Settings.AreHostObjectsAllowed=false;
            web.Settings.AreDevToolsEnabled=false;
            web.NewWindowRequested+=async (o,a)=>{
                a.Handled=true;
                if(closing||!a.IsUserInitiated||a.Uri!="about:blank"||
                   !System.Text.RegularExpressions.Regex.IsMatch(a.Name??"", @"^watchdesk_(chart|watch|paper|market|mini)_(cn|us)_[a-z0-9]{1,32}$"))return;
                var parts=a.Name.Split('_');
                string kind=parts[1],layoutKey=parts[2]+"-"+kind;
                if(children.ContainsKey(kind)){BringChild(children[kind]);return;}
                var deferral=a.GetDeferral();
                var child=new Form {Text=T(title,"WatchDesk"),StartPosition=FormStartPosition.Manual,MinimumSize=new Size(420,300)};
                children.Add(kind,child);
                child.FormClosed+=(sender,args)=>{
                    if(!safeMode)SaveBounds(child,layoutKey);
                    children.Remove(kind);
                };
                child.ResizeEnd+=(sender,args)=>{if(!safeMode)SaveBounds(child,layoutKey);};
                try {
                    var bounds=a.WindowFeatures;
                    var screen=Screen.FromControl(this).WorkingArea;
                    var x=bounds.HasPosition?(int)bounds.Left:screen.X+60;
                    var y=bounds.HasPosition?(int)bounds.Top:screen.Y+60;
                    if(!Array.Exists(Screen.AllScreens,s=>s.WorkingArea.Contains(x,y))){x=screen.X+60;y=screen.Y+60;}
                    child.Location=new Point(x,y);
                    child.ClientSize=bounds.HasSize?new Size(Math.Min(4096,(int)bounds.Width),Math.Min(2160,(int)bounds.Height)):new Size(880,620);
                    if(kind=="mini"){
                        double scale=Math.Max(1,view.DeviceDpi/96.0);
                        child.MinimumSize=new Size((int)(320*scale),(int)(174*scale));
                        child.ClientSize=new Size((int)(364*scale),(int)(148*scale));
                        child.TopMost=true;
                    }
                    if(!safeMode)RecallBounds(child,layoutKey);
                    FitMonitor(child);
                    child.Shown+=(sender,args)=>FitMonitor(child);
                    var pane=new WebView2 {Dock=DockStyle.Fill};
                    child.Controls.Add(pane);
                    if(smoke){child.Opacity=0;child.ShowInTaskbar=false;}
                    child.Show();
                    await pane.EnsureCoreWebView2Async(env);
                    if(closing||child.IsDisposed){child.Dispose();return;}
                    var target=pane.CoreWebView2;
                    target.Settings.AreHostObjectsAllowed=false;
                    target.Settings.AreDevToolsEnabled=false;
                    target.Settings.IsStatusBarEnabled=false;
                    target.NavigationStarting+=(sender,args)=>args.Cancel=args.Uri!="about:blank";
                    target.NewWindowRequested+=(sender,args)=>args.Handled=true;
                    target.WindowCloseRequested+=(sender,args)=>child.Close();
                    target.DocumentTitleChanged+=(sender,args)=>child.Text=target.DocumentTitle;
                    a.NewWindow=target;
                }catch(Exception){child.Dispose();children.Remove(kind);}
                finally{deferral.Complete();}
            };
            web.ContentLoading+=(o,a)=>{embedded=false;generation="";ResolveOffer(false);};
            web.NavigationStarting+=(o,a)=>a.Cancel=!a.Uri.StartsWith(origin,StringComparison.Ordinal);
            web.ContainsFullScreenElementChanged+=(o,a)=>Fullscreen(web.ContainsFullScreenElement);
            web.NavigationCompleted+=(o,a)=>{if(!closing&&!a.IsSuccess&&a.WebErrorStatus!=CoreWebView2WebErrorStatus.OperationCanceled)Report(T("加载失败，请退出后重新启动观澜。","Loading failed. Exit and restart WatchDesk."));};
            await web.AddScriptToExecuteOnDocumentCreatedAsync("window.watchDeskNativeNotifications=true;window.watchDeskWindows=true;");
            // English chosen in Setup applies until the user picks a language in the app.
            if(safeMode)await web.AddScriptToExecuteOnDocumentCreatedAsync("window.watchDeskOtaSafe=true;");
            if(english)await web.AddScriptToExecuteOnDocumentCreatedAsync("try{if(!localStorage.getItem('watchdesk.lang'))localStorage.setItem('watchdesk.lang','en')}catch(e){}");
            if(closing)return;
            web.WebMessageReceived+=(o,a)=>{
                if(!a.Source.StartsWith(origin,StringComparison.Ordinal)||closing)return;

                if(a.WebMessageAsJson.StartsWith("\"deskpop:",StringComparison.Ordinal)){
                    string command=a.TryGetWebMessageAsString();
                    BeginInvoke(new Action(()=>WindowCommand(command)));
                    return;
                }
                switch(a.WebMessageAsJson){
                    case "\"frame:standard\"": Frame(false);if(smoke&&started)CheckFrame();return;
                    case "\"frame:ready\"": if(safeMode)return;Frame(true);if(smoke&&started)CheckFrame();return;
                    case "\"frame:drag\"":
                        BeginInvoke(new Action(()=>{
                            if(closing||!integrated||full||Control.MouseButtons!=MouseButtons.Left)return;
                            Point pt=Cursor.Position;
                            Point p=PointToClient(pt);
                            if(p.Y<0||p.Y>Math.Ceiling(60*view.ZoomFactor*view.DeviceDpi/96.0)||p.X<0||p.X>=ClientSize.Width)return;
                            ReleaseCapture();
                            SendMessage(Handle,0xA1,(IntPtr)2,(IntPtr)((pt.Y<<16)|(pt.X&0xffff)));
                        }));
                        return;
                    case "\"frame:edge\"":
                        if(integrated&&!full&&WindowState==FormWindowState.Normal){
                            BeginInvoke(new Action(()=>{
                                Point p=PointToClient(Cursor.Position);
                                if(p.Y<0||p.Y>10||Control.MouseButtons!=MouseButtons.Left)return;
                                ReleaseCapture();
                                int edge=p.X<12?4:p.X>ClientSize.Width-12?5:3;
                                SendMessage(Handle,0x112,(IntPtr)(0xf000+edge),IntPtr.Zero);
                            }));
                        }
                        return;
                    case "\"frame:min\"": if(integrated)WindowState=FormWindowState.Minimized;return;
                    case "\"frame:toggle\"": if(integrated&&!full)WindowState=WindowState==FormWindowState.Maximized?FormWindowState.Normal:FormWindowState.Maximized;return;
                    case "\"frame:close\"": if(integrated)BeginInvoke(new Action(Close));return;
                }
                if(a.WebMessageAsJson.StartsWith("\"watchdesk-device:",StringComparison.Ordinal)){
                    var msg=a.TryGetWebMessageAsString().Split(new[]{':'},3);
                    Guid requestId;
                    if(msg.Length==3&&Guid.TryParse(msg[1],out requestId))
                        web.PostWebMessageAsString("watchdesk-device:"+msg[1]+":"+DeviceGrant(msg[2]));
                    return;
                }
                if(a.WebMessageAsJson.StartsWith("\"watchdesk-google:",StringComparison.Ordinal)){
                    string address=a.TryGetWebMessageAsString().Substring("watchdesk-google:".Length);
                    const string googlePage="https://watchdesk-zkt4.onrender.com/api/watchdesk-sync/google";
                    if(!smoke && (address==googlePage || address==googlePage+"?en")){
                        try{Process.Start(new ProcessStartInfo(address){UseShellExecute=true});}
                        catch(System.ComponentModel.Win32Exception){Report(T("无法打开浏览器","Could not open the browser"));}
                    }
                    return;
                }
                if(a.WebMessageAsJson.StartsWith("\"watchdesk-ota:",StringComparison.Ordinal)){
                    UpdateMessage(a.TryGetWebMessageAsString());return;
                }
                if(a.WebMessageAsJson=="\"watchdesk-theme:light\""||a.WebMessageAsJson=="\"watchdesk-theme:dark\""){
                    int tone=a.WebMessageAsJson.Contains(":dark")?1:0;
                    if(DwmSetWindowAttribute(Handle,20,ref tone,4)!=0)DwmSetWindowAttribute(Handle,19,ref tone,4);
                    return;
                }
                if(!smoke && a.WebMessageAsJson.StartsWith("\"watchdesk-alert:",StringComparison.Ordinal)){
                    var parts=a.TryGetWebMessageAsString().Substring("watchdesk-alert:".Length).Split(new[]{'\n'},2);
                    if(parts.Length==2 && parts[0].Length<=60 && parts[1].Length<=220 && parts[1].Length>0){
                        try{tray.ShowBalloonTip(6000,parts[0],parts[1],ToolTipIcon.Info);}
                        catch(System.ComponentModel.Win32Exception){web.PostWebMessageAsString("watchdesk-alert-failed");}
                    }
                    return;
                }
                if(a.WebMessageAsJson=="\"watchdesk-lang:en\""||a.WebMessageAsJson=="\"watchdesk-lang:zh\""){
                    try{File.WriteAllText(LanguageFile,a.WebMessageAsJson.Contains(":en")?"en":"zh");}
                    catch(IOException){}catch(UnauthorizedAccessException){}
                    return;
                }
                if(started||a.WebMessageAsJson!="\"watchdesk-ready\"")return;
                started=true;status.Visible=false;view.Focus();
                if(!smoke)UpdateReady();
                if(safeMode){
                    if(smoke)CheckFrame();
                    else BeginInvoke(new Action(OfferRecovery));
                }else if(smoke&&integrated)CheckFrame();
            };
            web.Navigate(origin);
            await Task.Delay(20000);
            if(smoke&&!closing){Environment.ExitCode=5;Close();return;}
            if(!closing&&!started)Report(T("界面加载超时，请检查程序包是否完整。","The interface took too long to load. Check that the package is complete."));
        }catch(WebView2RuntimeNotFoundException){
            Report(T("需要 Microsoft Edge WebView2 Runtime，请安装后重新打开观澜。","Microsoft Edge WebView2 Runtime is required. Install it and open WatchDesk again."));
        }catch(Exception ex){Report(T("观澜启动失败\r\n","WatchDesk failed to start\r\n")+ex.Message);}
    }


    [DllImport("user32.dll")] static extern bool IsZoomed(IntPtr h);
    [DllImport("user32.dll")] static extern bool ReleaseCapture();
    [DllImport("user32.dll")] static extern IntPtr SendMessage(IntPtr h,int msg,IntPtr w,IntPtr l);
    bool probing;
    // Only used with the isolated smoke profile. Never submit or store consent.
    async Task<bool> ProbeInput(){
        var web=view.CoreWebView2;
        int target;
        if(int.TryParse(Environment.GetEnvironmentVariable("WD_TEST_SCALE"),out target)){
            var actual=await web.ExecuteScriptAsync("Math.round(devicePixelRatio*100)");
            if(actual!=target.ToString()){Environment.ExitCode=31;return false;}
        }
        string hit=@"(()=>{
            const keys=['privacyUpdate','termsChoice','privacyChoice','disclaimerChoice','privacySecondary','privacyPrimary'];
            for(const key of keys){
                const button=document.getElementById(key);
                if(!button)return keys.indexOf(key)+10;
                const r=button.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
                if(!r.width||!r.height||!button.contains(document.elementFromPoint(x,y)))return keys.indexOf(key)+20;
            }
            return document.getElementById('privacyText').clientHeight>40;
        })()";
        var result=await web.ExecuteScriptAsync(hit);
        if(result!="true"){int code;Environment.ExitCode=int.TryParse(result,out code)?code:30;return false;}
        foreach(string name in new[]{"privacyChoice","termsChoice"}){
            var point=await web.ExecuteScriptAsync("(()=>{const r=document.getElementById('"+name+"').getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()");
            foreach(string type in new[]{"mousePressed","mouseReleased"}){
                var arg=point.TrimEnd('}')+",\"type\":\""+type+"\",\"button\":\"left\",\"clickCount\":1}";
                await web.CallDevToolsProtocolMethodAsync("Input.dispatchMouseEvent",arg);
            }
            for(int attempt=0;attempt<20;attempt++){
                if(await web.ExecuteScriptAsync("document.getElementById('"+name+"').getAttribute('aria-pressed')==='true'")=="true")break;
                if(attempt==19)return false;
                await Task.Delay(25);
            }
        }
        return true;
    }
    // Isolated smoke only. Exercise a real WebView2 popup without accepting the agreement.
    async Task<bool> ProbePopup(){
        var web=view.CoreWebView2;
        var pt=await web.ExecuteScriptAsync(@"(()=>{
            const btn=document.createElement('button');
            btn.textContent='test';
            btn.style.cssText='position:fixed;top:56px;left:16px;z-index:2147483647';
            btn.onclick=()=>{window.wdTest=window.open('about:blank','watchdesk_mini_cn_test','popup=yes');btn.remove()};
            document.querySelector('dialog[open]').append(btn);
            const r=btn.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}
        })()");
        foreach(string type in new[]{"mousePressed","mouseReleased"}){
            var arg=pt.TrimEnd('}')+",\"type\":\""+type+"\",\"button\":\"left\",\"clickCount\":1}";
            await web.CallDevToolsProtocolMethodAsync("Input.dispatchMouseEvent",arg);
        }
        Form child;
        for(int i=0;i<60&&!children.ContainsKey("mini");i++)await Task.Delay(50);
        if(!children.TryGetValue("mini",out child)||!child.TopMost)return false;
        if(await web.ExecuteScriptAsync("!!window.wdTest&&!wdTest.closed")!="true")return false;
        await web.ExecuteScriptAsync("chrome.webview.postMessage('deskpop:mini:pin')");
        for(int i=0;i<20&&child.TopMost;i++)await Task.Delay(50);
        if(child.TopMost)return false;
        WindowCommand("deskpop:mini:next");
        WindowCommand("deskpop:collect");
        if(!Screen.FromControl(this).WorkingArea.Contains(child.Bounds))return false;
        var expected=child.Bounds;
        child.Close();
        if(children.Count!=0)return false;
        for(int i=0;i<20;i++){
            if(await web.ExecuteScriptAsync("wdTest.closed")=="true")break;
            if(i==19){Environment.ExitCode=42;return false;}
            await Task.Delay(50);
        }
        using(var blank=new Form()){
            return RecallBounds(blank,"cn-mini")&&blank.Bounds==expected&&!blank.TopMost&&!RecallBounds(blank,"us-mini");
        }
    }
    void CheckFrame(){
        if(!smoke||probing)return;
        probing=true;
        BeginInvoke(new Action(async ()=>{
            try{
                // Allow layout and the first compositor frame to settle after WM_NCCALCSIZE.
                await Task.Delay(250);
                Environment.ExitCode=7;
                using(var testWindow=new Form()){
                    var area=Screen.FromControl(this).WorkingArea;
                    testWindow.Bounds=new Rectangle(area.Right-20,area.Bottom-20,area.Width+120,area.Height+120);
                    FitMonitor(testWindow);
                    if(!Screen.FromRectangle(testWindow.Bounds).WorkingArea.Contains(testWindow.Bounds))return;
                }
                if(!await ProbeInput())return;
                if(!safeMode&&Environment.GetEnvironmentVariable("WD_TEST_POPUP")=="1"){
                    Environment.ExitCode=41;
                    if(!await ProbePopup())return;
                }
                if(!integrated){
                    var native=await view.CoreWebView2.ExecuteScriptAsync("!window.deskFrame||innerWidth<=720");
                    Environment.ExitCode=native=="true"&&FormBorderStyle==FormBorderStyle.Sizable?0:6;
                    return;
                }
                int top=view.PointToScreen(Point.Empty).Y-Bounds.Top;
                WindowState=FormWindowState.Maximized;
                int gap=view.PointToScreen(Point.Empty).Y-Screen.FromControl(this).WorkingArea.Top;
                WindowState=FormWindowState.Normal;
                Fullscreen(true);
                bool entered=FormBorderStyle==FormBorderStyle.None;
                Fullscreen(false);
                if(entered&&FormBorderStyle==FormBorderStyle.Sizable)
                    Environment.ExitCode=top!=0?100+top:Math.Abs(gap)>1?200+gap:0;
            }catch(Exception){Environment.ExitCode=8;}
            finally{if(!closing)Close();}
        }));
    }
    bool integrated;
    string lastFrame;
    [DllImport("user32.dll")]
    static extern bool SetWindowPos(IntPtr h,IntPtr after,int x,int y,int w,int height,uint flags);
    void Frame(bool value){
        if(integrated!=value){
            integrated=value;
            SetWindowPos(Handle,IntPtr.Zero,0,0,0,0,0x37);
        }
        lastFrame=null;
        NotifyFrame();
    }
    void NotifyFrame(){
        if(!integrated||closing||view==null||view.CoreWebView2==null)return;
        string state=full?"frame:full":WindowState==FormWindowState.Maximized?"frame:max":"frame:normal";
        if(lastFrame==state)return;
        lastFrame=state;
        view.CoreWebView2.PostWebMessageAsString(state);
    }
    protected override void OnResize(EventArgs e){
        base.OnResize(e);
        NotifyFrame();
    }
    readonly System.Collections.Generic.Dictionary<string,Form> children=new System.Collections.Generic.Dictionary<string,Form>();
    string PlacementFile(string key){return Path.Combine(data,"window-v1-"+key+".txt");}
    void SaveBounds(Form window,string key){
        var r=window.WindowState==FormWindowState.Normal?window.Bounds:window.RestoreBounds;
        if(r.Width<200||r.Height<120)return;
        var screen=Screen.FromRectangle(r);
        var area=screen.WorkingArea;
        try{
            File.WriteAllLines(PlacementFile(key),new[]{screen.DeviceName,(r.Left-area.Left).ToString(),
                (r.Top-area.Top).ToString(),r.Width.ToString(),r.Height.ToString(),window.TopMost?"1":"0",
                (window.WindowState==FormWindowState.Maximized||(window==this&&window.WindowState==FormWindowState.Minimized&&restored==FormWindowState.Maximized))?"1":"0"});
        }catch(IOException){}catch(UnauthorizedAccessException){}
    }
    bool RecallBounds(Form window,string key){
        string[] p;
        try{p=File.ReadAllLines(PlacementFile(key));}
        catch(IOException){return false;}catch(UnauthorizedAccessException){return false;}
        int x,y,w,h;
        if(p.Length!=7||!int.TryParse(p[1],out x)||!int.TryParse(p[2],out y)||
            !int.TryParse(p[3],out w)||!int.TryParse(p[4],out h)||w<200||h<120||w>32768||h>32768||
            x< -32768||x>32768||y< -32768||y>32768)return false;
        var screen=Array.Find(Screen.AllScreens,s=>s.DeviceName==p[0])??(window==this?Screen.PrimaryScreen:Screen.FromControl(this));
        var area=screen.WorkingArea;
        window.StartPosition=FormStartPosition.Manual;
        window.Bounds=new Rectangle(area.Left+Math.Max(0,Math.Min(x,area.Width-w)),area.Top+Math.Max(0,Math.Min(y,area.Height-h)),
            Math.Min(w,area.Width),Math.Min(h,area.Height));
        if(window!=this)window.TopMost=p[5]=="1";
        if(p[6]=="1")window.WindowState=FormWindowState.Maximized;
        return true;
    }
    static void BringChild(Form child){
        if(child.IsDisposed)return;
        if(child.WindowState==FormWindowState.Minimized)child.WindowState=FormWindowState.Normal;
        child.Activate();
    }
    static void MoveChild(Form child,Screen screen,int offset){
        if(child.IsDisposed)return;
        child.WindowState=FormWindowState.Normal;
        var area=screen.WorkingArea;
        child.Location=new Point(area.Left+offset,area.Top+offset);
        FitMonitor(child);
        BringChild(child);
    }
    void WindowCommand(string command){
        if(closing)return;
        if(command=="deskpop:collect"){
            int offset=24;
            foreach(var f in new System.Collections.Generic.List<Form>(children.Values)){
                MoveChild(f,Screen.FromControl(this),offset);offset+=28;
            }
            return;
        }
        var parts=command.Split(':');
        Form child;
        if(parts.Length!=3||!children.TryGetValue(parts[1],out child)||child.IsDisposed)return;
        switch(parts[2]){
            case "pin":child.TopMost=!child.TopMost;break;
            case "next":
                var screens=Screen.AllScreens;
                int index=Array.FindIndex(screens,s=>s.DeviceName==Screen.FromControl(child).DeviceName);
                MoveChild(child,screens[(index+1)%screens.Length],32);
                break;
            case "focus":BringChild(child);break;
            case "state":break;
            default:return;
        }
        if(view.CoreWebView2!=null)view.CoreWebView2.PostWebMessageAsString("deskpop:"+parts[1]+":"+(child.TopMost?"1":"0")+":"+Screen.AllScreens.Length);
    }
    static void FitMonitor(Form window){
        if(window.IsDisposed||window.WindowState!=FormWindowState.Normal)return;
        var area=Screen.FromRectangle(window.Bounds).WorkingArea;
        var width=Math.Min(area.Width,window.Width);
        var height=Math.Min(area.Height,window.Height);
        window.Bounds=new Rectangle(Math.Max(area.Left,Math.Min(window.Left,area.Right-width)),
            Math.Max(area.Top,Math.Min(window.Top,area.Bottom-height)),width,height);
    }
    void RecoverScreens(){
        if(closing||IsDisposed)return;
        if(!full)FitMonitor(this);
        foreach(Form window in Application.OpenForms)
            if(window!=this&&!window.IsDisposed)FitMonitor(window);
    }
    protected override void WndProc(ref Message m){
        if(!closing&&IsHandleCreated&&(m.Msg==0x007E||m.Msg==0x02E0|| // display or DPI changed
            (m.Msg==0x218&&(m.WParam.ToInt32()==18||m.WParam.ToInt32()==7)))){
            bool wake=m.Msg==0x218;
            BeginInvoke(new Action(()=>{
                if(closing)return;
                RecoverScreens();
                if(view.CoreWebView2!=null&&started)view.CoreWebView2.PostWebMessageAsString(wake?"deskpop:wake":"deskpop:display");
            }));
        }
        if(integrated&&!full&&m.Msg==0x83&&m.WParam!=IntPtr.Zero){
            // Maximized windows extend past the work area. Only those need a top inset.
            int left=Marshal.ReadInt32(m.LParam),top=Marshal.ReadInt32(m.LParam,4);
            base.WndProc(ref m);
            int border=Marshal.ReadInt32(m.LParam)-left;
            Marshal.WriteInt32(m.LParam,4,top+(IsZoomed(Handle)?Math.Max(0,border):0));
            m.Result=IntPtr.Zero;
            return;
        }
        base.WndProc(ref m);
    }
    void Fullscreen(bool on){
        if(on==full)return;
        full=on;
        if(on){
            prior=WindowState;priorBounds=prior==FormWindowState.Normal?Bounds:RestoreBounds;
            var screen=Screen.FromControl(this).Bounds;
            WindowState=FormWindowState.Normal;FormBorderStyle=FormBorderStyle.None;Bounds=screen;
        }else{
            FormBorderStyle=FormBorderStyle.Sizable;Bounds=priorBounds;WindowState=prior;
        }
        NotifyFrame();
    }
    protected override void OnFormClosed(FormClosedEventArgs e){
        closing=true;ResolveOffer(false);
        if(!smoke&&!safeMode&&!full)SaveBounds(this,"main");
        foreach(var child in new System.Collections.Generic.List<Form>(children.Values))if(!child.IsDisposed)child.Close();
        updateTimer.Dispose();
        if(listener!=null)listener.Unregister(null);
        tray.Visible=false;tray.Dispose();view.Dispose();
        if(host!=null){
            try{host.StandardInput.Close();if(!host.WaitForExit(1800))host.Kill();}
            catch(InvalidOperationException){}finally{host.Dispose();}
        }
        base.OnFormClosed(e);
    }
}
