param([string]$Compiler, [switch]$Online, [switch]$Lite)
if($Online -and $Lite){throw 'Choose either -Online or -Lite'}
$ErrorActionPreference='Stop'
$ProgressPreference='SilentlyContinue'
$root=Split-Path $PSScriptRoot
$tools=Join-Path $env:LOCALAPPDATA 'WatchDeskBuild\1.0.4402.50'
$app=Join-Path $root 'dist\WatchDesk'
if(!$Compiler){
 $cmd=Get-Command makensis.exe -ErrorAction SilentlyContinue
 if($cmd){$Compiler=$cmd.Source}
 else{
  $found=@(
   (Join-Path $env:LOCALAPPDATA 'WatchDeskBuild\nsis-*\nsis-*\makensis.exe'),
   'C:\Program Files (x86)\NSIS\makensis.exe',
   'C:\Program Files\NSIS\makensis.exe'
  ) | ForEach-Object { Get-Item $_ -ErrorAction SilentlyContinue } | Select-Object -First 1
  if($found){$Compiler=$found.FullName}else{$Compiler='makensis.exe'}
 }
}
& "$PSScriptRoot\build.ps1" -Output $app -SdkCache $tools
function Test-MsSignature([string]$Path){
 if(!(Test-Path -LiteralPath $Path)){return $false}
 $sig=Get-AuthenticodeSignature -LiteralPath $Path
 return ($sig.Status -eq 'Valid' -and $sig.SignerCertificate.Subject -match 'CN=Microsoft Corporation,')
}
$ver=(Get-Content (Join-Path $root 'package.json') -Raw | ConvertFrom-Json).version
if($Lite){
 $out=Join-Path $root "dist\WatchDesk-Setup-$ver-x64-Lite.exe"
 $packages=@{}
}elseif($Online){
 $out=Join-Path $root "dist\WatchDesk-Setup-$ver-x64-Online.exe"
 $packages=@{NetWeb=2085155;WebViewSetup=2124703}
 $netFile='NetWeb.exe'
 $wvFile='WebViewSetup.exe'
}else{
 $out=Join-Path $root "dist\WatchDesk-Setup-$ver-x64.exe"
 $packages=@{NetOffline=2088631;WebViewOffline=2124701}
 $netFile='NetOffline.exe'
 $wvFile='WebViewOffline.exe'
}
foreach($entry in $packages.GetEnumerator()){
 $file=Join-Path $tools ($entry.Key+'.exe')
 if(!(Test-MsSignature $file)){
  Write-Host "Downloading $($entry.Key).exe..."
  Invoke-WebRequest -UseBasicParsing "https://go.microsoft.com/fwlink/?LinkId=$($entry.Value)" -OutFile $file
 }
 if(!(Test-MsSignature $file)){throw "Invalid Microsoft signature: $file"}
}
$args=@('/INPUTCHARSET','UTF8',"/DAPP=$app","/DOUT=$out","/DICO=$tools\WatchDesk.ico","/DTOOLS=$tools","/DNET_SETUP=$netFile","/DWV_SETUP=$wvFile")
if($Lite){$args+='/DLITE=1'}elseif(!$Online){$args+='/DOFFLINE=1'}
$args+="$PSScriptRoot\Setup.nsi"
& $Compiler @args
if($LASTEXITCODE){throw 'Setup compilation failed'}
Write-Output $out
