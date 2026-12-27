param([Parameter(Mandatory=$true)][string]$Notes)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Security
Add-Type -AssemblyName System.IO.Compression.FileSystem
$project=Split-Path $PSScriptRoot
$version=(Get-Content "$project\package.json" -Raw|ConvertFrom-Json).version
$homeDir=Join-Path $env:LOCALAPPDATA 'WatchDeskBuild'
$keyPath=Join-Path $homeDir 'ota-ed25519.dpapi'
if(!(Test-Path -LiteralPath $keyPath)){throw 'Signing key unavailable'}
$dir=Join-Path $homeDir ("ota-"+$version+"-"+[guid]::NewGuid().ToString('N'))
$app=Join-Path $dir 'WatchDesk'
& "$PSScriptRoot\build.ps1" -Output $app
$exe=Join-Path $app 'WatchDesk.exe'
if([Version]::Parse([Diagnostics.FileVersionInfo]::GetVersionInfo($exe).FileVersion).ToString(3) -ne $version){throw 'Assembly version mismatch'}
$test=Start-Process -FilePath $exe -ArgumentList '--smoke-test' -WindowStyle Hidden -Wait -PassThru
if($test.ExitCode){throw 'WebView2 smoke test failed'}
[IO.Compression.ZipFile]::CreateFromDirectory($app,(Join-Path $dir "WatchDesk-$version-win-x64.zip"))
$env:NODE_OPTIONS=$null
$env:NODE_PATH=$null
$private=[Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($keyPath),$null,'CurrentUser')
try{
 [Convert]::ToBase64String($private) | node "$project\scripts\ota-pack.cjs" $app $dir $Notes
 if($LASTEXITCODE){throw 'OTA signing failed'}
}finally{[Array]::Clear($private,0,$private.Length)}
Write-Output $dir
