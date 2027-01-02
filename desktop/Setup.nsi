Unicode true
RequestExecutionLevel user
!include "MUI2.nsh"
!include "x64.nsh"
!include "LogicLib.nsh"
!ifndef NET_SETUP
 !define NET_SETUP "NetOffline.exe"
!endif
!ifndef WV_SETUP
 !define WV_SETUP "WebViewOffline.exe"
!endif
!define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\WatchDesk"
!define WV "Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"
Name "WatchDesk 1.7.21"
OutFile "${OUT}"
Icon "${ICO}"
UninstallIcon "${ICO}"
InstallDir "$LOCALAPPDATA\Programs\WatchDesk"
InstallDirRegKey HKCU "${KEY}" "InstallLocation"
!ifdef OFFLINE
 SetCompressor lzma
!else
 SetCompressor /SOLID lzma
!endif
VIProductVersion "1.7.21.0"
VIAddVersionKey "ProductName" "WatchDesk"
VIAddVersionKey "FileDescription" "WatchDesk Setup"
VIAddVersionKey "FileVersion" "1.7.21"
VIAddVersionKey "LegalCopyright" "WatchDesk"
!define MUI_ABORTWARNING
; Setup asks for the language on every run and preselects the previous choice. The uninstaller reuses it.
!define MUI_LANGDLL_ALWAYSSHOW
!define MUI_LANGDLL_REGISTRY_ROOT HKCU
!define MUI_LANGDLL_REGISTRY_KEY "${KEY}"
!define MUI_LANGDLL_REGISTRY_VALUENAME "Language"
!define MUI_LANGDLL_WINDOWTITLE "WatchDesk"
!define MUI_LANGDLL_INFO "请选择安装语言$\r$\nSelect a language"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\WatchDesk.exe"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "SimpChinese"
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_RESERVEFILE_LANGDLL
LangString busy ${LANG_SIMPCHINESE} "请先退出正在运行的观澜，包括托盘中的窗口，然后重试。"
LangString busy ${LANG_ENGLISH} "Exit WatchDesk, including the tray window, and retry."
LangString pathError ${LANG_SIMPCHINESE} "请选择空文件夹，或在原安装目录升级。"
LangString pathError ${LANG_ENGLISH} "Choose an empty folder or upgrade in the existing install location."
LangString need ${LANG_SIMPCHINESE} "缺少以下运行库，是否启动微软安装程序？需要联网，可能需要管理员权限。"
LangString need ${LANG_ENGLISH} "Start Microsoft setup for the following missing runtime? Internet and administrator approval may be required."
LangString installingNet ${LANG_SIMPCHINESE} "正在安装内置的 .NET Framework 4.8 运行库，请稍候（若弹出权限确认请点「是」）…"
LangString installingNet ${LANG_ENGLISH} "Installing bundled .NET Framework 4.8 runtime, please wait..."
LangString installingWv ${LANG_SIMPCHINESE} "正在安装内置的 Microsoft Edge WebView2 运行库，请稍候…"
LangString installingWv ${LANG_ENGLISH} "Installing bundled Microsoft Edge WebView2 runtime, please wait..."
LangString failed ${LANG_SIMPCHINESE} "运行库尚未就绪。请完成运行库安装，按需重启电脑后重新运行安装程序。"
LangString failed ${LANG_ENGLISH} "Complete runtime installation, restart Windows if needed, then run Setup again."
!ifdef LITE
LangString liteMissing ${LANG_SIMPCHINESE} "轻量版需要 .NET Framework 4.8 和 Microsoft Edge WebView2。请先安装缺少的运行库，或使用完整版安装程序。"
LangString liteMissing ${LANG_ENGLISH} "Lite requires .NET Framework 4.8 and Microsoft Edge WebView2. Install the missing runtime or use the full installer."
!endif
!macro idle
check:
 System::Call 'kernel32::OpenEventW(i 0x100000,i 0,w "Local\WatchDesk.Desktop.Activate")p.r0'
 ${If} $0 != 0
  System::Call 'kernel32::CloseHandle(p r0)'
  MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "$(busy)" /SD IDCANCEL IDRETRY check
  Abort
 ${EndIf}
!macroend
Function .onInit
 ${IfNot} ${RunningX64}
  MessageBox MB_OK "Windows x64 required."
  Abort
 ${EndIf}
 !insertmacro MUI_LANGDLL_DISPLAY
FunctionEnd
Function un.onInit
 ReadRegStr $0 HKCU "${KEY}" "InstallLocation"
 StrCmp $0 "$INSTDIR" +2
 Abort
 ReadRegStr $LANGUAGE HKCU "${KEY}" "Language"
 !insertmacro idle
FunctionEnd
Function WebView
 ReadRegStr $1 HKLM "${WV}" "pv"
 StrCmp $1 "0.0.0.0" 0 +2
 StrCpy $1 ""
 StrCmp $1 "" 0 done
 ReadRegStr $1 HKCU "${WV}" "pv"
 StrCmp $1 "0.0.0.0" 0 done
 StrCpy $1 ""
done:
FunctionEnd
Section
 !insertmacro idle
 ReadRegStr $0 HKCU "${KEY}" "InstallLocation"
 StrCmp $0 "" fresh
 StrCmp $0 "$INSTDIR" valid bad
fresh:
 FindFirst $2 $3 "$INSTDIR\*"
loop:
 StrCmp $3 "" empty
 StrCmp $3 "." next
 StrCmp $3 ".." next
 FindClose $2
 Goto bad
next:
 FindNext $2 $3
 Goto loop
empty:
 FindClose $2
 Goto valid
bad:
 MessageBox MB_OK|MB_ICONSTOP "$(pathError)" /SD IDOK
 Abort
valid:
 InitPluginsDir
 SetOutPath "$PLUGINSDIR"
 ClearErrors
 ReadRegDWORD $1 HKLM "SOFTWARE\Microsoft\NET Framework Setup\NDP\v4\Full" "Release"
 ${If} $1 < 528040
  !ifdef LITE
   Goto fail
  !else ifdef OFFLINE
   DetailPrint "$(installingNet)"
   SetCompress off
   File "${TOOLS}\${NET_SETUP}"
   SetCompress auto
   ExecShellWait "open" "$PLUGINSDIR\${NET_SETUP}" "/passive /norestart"
  !else
   MessageBox MB_YESNO "$(need)$\r$\n.NET Framework 4.8" /SD IDNO IDNO fail
   File "${TOOLS}\${NET_SETUP}"
   ExecShellWait "open" "$PLUGINSDIR\${NET_SETUP}" "/passive /norestart"
  !endif
  ClearErrors
  ReadRegDWORD $1 HKLM "SOFTWARE\Microsoft\NET Framework Setup\NDP\v4\Full" "Release"
  IntCmp $1 528040 netok fail netok
 ${EndIf}
netok:
 Call WebView
 ${If} $1 == ""
  !ifdef LITE
   Goto fail
  !else ifdef OFFLINE
   DetailPrint "$(installingWv)"
   SetCompress off
   File "${TOOLS}\${WV_SETUP}"
   SetCompress auto
   ExecShellWait "open" "$PLUGINSDIR\${WV_SETUP}" "/silent /install"
  !else
   MessageBox MB_YESNO "$(need)$\r$\nMicrosoft Edge WebView2" /SD IDNO IDNO fail
   File "${TOOLS}\${WV_SETUP}"
   ExecShellWait "open" "$PLUGINSDIR\${WV_SETUP}" "/silent /install"
  !endif
  Call WebView
  StrCmp $1 "" fail
 ${EndIf}
 Goto install
fail:
 !ifdef LITE
 MessageBox MB_OK|MB_ICONSTOP "$(liteMissing)" /SD IDOK
 !else
 MessageBox MB_OK|MB_ICONSTOP "$(failed)" /SD IDOK
 !endif
 Abort
install:
 SetOverwrite on
 SetOutPath "$INSTDIR"
 File "${APP}\WatchDesk.exe"
 File "${APP}\Microsoft.Web.WebView2.Core.dll"
 File "${APP}\Microsoft.Web.WebView2.WinForms.dll"
 File "${APP}\WebView2Loader.dll"
 File "${APP}\README.md"
 File "${APP}\example.csv"
 File "${APP}\example.txt"
 File "${APP}\WebView2-LICENSE.txt"
 File "${APP}\WebView2-NOTICE.txt"
 SetOutPath "$INSTDIR\runtime"
 File "${APP}\runtime\node.exe"
 File "${APP}\runtime\Node-LICENSE.txt"
 File "${APP}\runtime\server.js"
 SetOutPath "$INSTDIR\runtime\src"
 File "${APP}\runtime\src\indicators.js"
 File "${APP}\runtime\src\app.js"
 File "${APP}\runtime\src\coins.html"
 File "${APP}\runtime\src\coins.js"
 File "${APP}\runtime\src\coins.css"
 File "${APP}\runtime\src\desk-ui.css"
 File "${APP}\runtime\src\crypto-feed.js"
 File "${APP}\runtime\src\dashboard.js"
 File "${APP}\runtime\src\downloads.js"
 File "${APP}\runtime\src\editor.js"
 File "${APP}\runtime\src\index.html"
 File "${APP}\runtime\src\welcome.html"
 File "${APP}\runtime\src\china.js"
 File "${APP}\runtime\src\cnview.js"
 File "${APP}\runtime\src\insights.js"
 File "${APP}\runtime\src\overview.js"
 File "${APP}\runtime\src\journal.js"
 File "${APP}\runtime\src\sizing.js"
 File "${APP}\runtime\src\paper.js"
 File "${APP}\runtime\src\pinyin-pro.js"
 File "${APP}\runtime\src\funds.js"
 File "${APP}\runtime\src\appearance.js"
 File "${APP}\runtime\src\privacy.js"
 File "${APP}\runtime\src\privacy.css"
 File "${APP}\runtime\src\i18n.js"
 File "${APP}\runtime\src\i18n-en.js"
 File "${APP}\runtime\src\flowboard.js"
 File "${APP}\runtime\src\darkflow.js"
 File "${APP}\runtime\src\intraday.js"
 File "${APP}\runtime\src\quote-engine.js"
 File "${APP}\runtime\src\opend.js"
 File "${APP}\runtime\src\market.js"
 File "${APP}\runtime\src\quotes.js"
 File "${APP}\runtime\src\research.js"
 File "${APP}\runtime\src\plans.js"
 File "${APP}\runtime\src\strategy.js"
 File "${APP}\runtime\src\cnstore.js"

 File "${APP}\runtime\src\signals.js"
 File "${APP}\runtime\src\style.css"
 File "${APP}\runtime\src\manifest.webmanifest"
 File "${APP}\runtime\src\sw.js"
 File "${APP}\runtime\src\apple-touch-icon.png"
 File "${APP}\runtime\src\icon-192.png"
 File "${APP}\runtime\src\icon-512.png"
 File "${APP}\runtime\src\tdx.js"
 File "${APP}\runtime\src\widgets.js"
 File "${APP}\runtime\src\cloud.js"
 File "${APP}\runtime\src\workspace.js"
 SetOutPath "$INSTDIR\runtime\desktop"
 File "${APP}\runtime\desktop\host.js"
 File "${APP}\runtime\desktop\update.js"
 SetOutPath "$INSTDIR"
 WriteUninstaller "$INSTDIR\Uninstall.exe"
 WriteRegStr HKCU "${KEY}" "DisplayName" "WatchDesk"
 WriteRegStr HKCU "${KEY}" "DisplayVersion" "1.7.21"
 WriteRegStr HKCU "${KEY}" "InstallLocation" "$INSTDIR"
 WriteRegStr HKCU "${KEY}" "DisplayIcon" "$INSTDIR\WatchDesk.exe"
 WriteRegStr HKCU "${KEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
 WriteRegStr HKCU "${KEY}" "Language" "$LANGUAGE"
 WriteRegDWORD HKCU "${KEY}" "NoModify" 1
 WriteRegDWORD HKCU "${KEY}" "NoRepair" 1
 ; The app opens in English when that was chosen here. A language already recorded by the app is kept.
 ${IfNot} ${Silent}
 ${AndIf} $LANGUAGE == ${LANG_ENGLISH}
 ${AndIfNot} ${FileExists} "$LOCALAPPDATA\WatchDesk\language.txt"
  CreateDirectory "$LOCALAPPDATA\WatchDesk"
  ClearErrors
  FileOpen $0 "$LOCALAPPDATA\WatchDesk\language.txt" w
  ${IfNot} ${Errors}
   FileWrite $0 "en"
   FileClose $0
  ${EndIf}
 ${EndIf}
 CreateShortcut "$DESKTOP\WatchDesk.lnk" "$INSTDIR\WatchDesk.exe"
 CreateShortcut "$SMPROGRAMS\WatchDesk.lnk" "$INSTDIR\WatchDesk.exe"
SectionEnd
Section "Uninstall"
 Delete "$DESKTOP\WatchDesk.lnk"
 Delete "$SMPROGRAMS\WatchDesk.lnk"
 Delete "$INSTDIR\WatchDesk.exe"
 Delete "$INSTDIR\Microsoft.Web.WebView2.Core.dll"
 Delete "$INSTDIR\Microsoft.Web.WebView2.WinForms.dll"
 Delete "$INSTDIR\WebView2Loader.dll"
 Delete "$INSTDIR\README.md"
 Delete "$INSTDIR\example.csv"
 Delete "$INSTDIR\example.txt"
 Delete "$INSTDIR\WebView2-LICENSE.txt"
 Delete "$INSTDIR\WebView2-NOTICE.txt"
 Delete "$INSTDIR\runtime\node.exe"
 Delete "$INSTDIR\runtime\Node-LICENSE.txt"
 Delete "$INSTDIR\runtime\src\indicators.js"
 Delete "$INSTDIR\runtime\src\app.js"
 Delete "$INSTDIR\runtime\src\coins.html"
 Delete "$INSTDIR\runtime\src\coins.js"
 Delete "$INSTDIR\runtime\src\coins.css"
 Delete "$INSTDIR\runtime\src\desk-ui.css"
 Delete "$INSTDIR\runtime\src\crypto-feed.js"
 Delete "$INSTDIR\runtime\src\dashboard.js"
 Delete "$INSTDIR\runtime\src\downloads.js"
 Delete "$INSTDIR\runtime\src\editor.js"
 Delete "$INSTDIR\runtime\src\index.html"
 Delete "$INSTDIR\runtime\src\welcome.html"
 Delete "$INSTDIR\runtime\src\china.js"
 Delete "$INSTDIR\runtime\src\cnview.js"
 Delete "$INSTDIR\runtime\src\insights.js"
 Delete "$INSTDIR\runtime\src\overview.js"
 Delete "$INSTDIR\runtime\src\journal.js"
 Delete "$INSTDIR\runtime\src\sizing.js"
 Delete "$INSTDIR\runtime\src\paper.js"
 Delete "$INSTDIR\runtime\src\pinyin-pro.js"
 Delete "$INSTDIR\runtime\src\funds.js"
 Delete "$INSTDIR\runtime\src\appearance.js"
 Delete "$INSTDIR\runtime\src\privacy.js"
 Delete "$INSTDIR\runtime\src\privacy.css"
 Delete "$INSTDIR\runtime\src\i18n.js"
 Delete "$INSTDIR\runtime\src\i18n-en.js"
 Delete "$INSTDIR\runtime\src\flowboard.js"
 Delete "$INSTDIR\runtime\src\darkflow.js"
 Delete "$INSTDIR\runtime\src\intraday.js"
 Delete "$INSTDIR\runtime\src\quote-engine.js"
 Delete "$INSTDIR\runtime\src\opend.js"
 Delete "$INSTDIR\runtime\src\market.js"
 Delete "$INSTDIR\runtime\src\quotes.js"
 Delete "$INSTDIR\runtime\src\research.js"
 Delete "$INSTDIR\runtime\src\plans.js"
 Delete "$INSTDIR\runtime\src\strategy.js"
 Delete "$INSTDIR\runtime\src\cnstore.js"
 Delete "$INSTDIR\runtime\server.js"
 Delete "$INSTDIR\runtime\src\signals.js"
 Delete "$INSTDIR\runtime\src\style.css"
 Delete "$INSTDIR\runtime\src\manifest.webmanifest"
 Delete "$INSTDIR\runtime\src\sw.js"
 Delete "$INSTDIR\runtime\src\apple-touch-icon.png"
 Delete "$INSTDIR\runtime\src\icon-192.png"
 Delete "$INSTDIR\runtime\src\icon-512.png"
 Delete "$INSTDIR\runtime\src\tdx.js"
 Delete "$INSTDIR\runtime\src\widgets.js"
 Delete "$INSTDIR\runtime\src\cloud.js"
 Delete "$INSTDIR\runtime\src\workspace.js"
 Delete "$INSTDIR\runtime\desktop\host.js"
 Delete "$INSTDIR\runtime\desktop\update.js"
 Delete "$INSTDIR\Uninstall.exe"
 RMDir "$INSTDIR\runtime\desktop"
 RMDir "$INSTDIR\runtime\src"
 RMDir "$INSTDIR\runtime"
 RMDir "$INSTDIR"
 DeleteRegKey HKCU "${KEY}"
SectionEnd
