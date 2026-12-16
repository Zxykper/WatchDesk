param([string]$Compiler='makensis.exe')
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot
$tools=Join-Path $env:LOCALAPPDATA 'WatchDeskBuild\1.0.4402.50'
$app=Join-Path $root 'dist\WatchDesk'
$out=Join-Path $root 'dist\WatchDesk-Setup-0.14.0-x64.exe'
& "$PSScriptRoot\build.ps1" -Output $app -SdkCache $tools
foreach($entry in @{NetWeb=2085155;WebViewSetup=2124703}.GetEnumerator()){
 $file=Join-Path $tools ($entry.Key+'.exe')
 Invoke-WebRequest -UseBasicParsing "https://go.microsoft.com/fwlink/?LinkId=$($entry.Value)" -OutFile $file
 $signature=Get-AuthenticodeSignature $file
 if($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch 'CN=Microsoft Corporation,'){throw 'Invalid Microsoft signature'}
}
& $Compiler /INPUTCHARSET UTF8 "/DAPP=$app" "/DOUT=$out" "/DICO=$tools\WatchDesk.ico" "/DTOOLS=$tools" "$PSScriptRoot\Setup.nsi"
if($LASTEXITCODE){throw 'Setup compilation failed'}
