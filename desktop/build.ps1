param([string]$Output, [string]$SdkCache, [ValidateRange(0,99)][int]$Hotfix=0)
$ErrorActionPreference = 'Stop'
$project = Split-Path $PSScriptRoot
if (!$Output) { $Output = Join-Path $project 'dist\WatchDesk' }
if (!$SdkCache) { $SdkCache = Join-Path $env:LOCALAPPDATA 'WatchDeskBuild\1.0.4402.50' }
$runtime = Join-Path $Output 'runtime'
foreach ($dir in @($Output,$runtime,"$runtime\desktop",$SdkCache)) {
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
}
$sdk = Join-Path $SdkCache 'sdk.zip'
if (!(Test-Path -LiteralPath $sdk)) {
    Invoke-WebRequest -UseBasicParsing 'https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.4402.50/microsoft.web.webview2.1.0.4402.50.nupkg' -OutFile $sdk
}
if ((Get-FileHash $sdk).Hash -ne 'CE932A5FC2E49A050839434EEC3D31F8FF0B7CB8E2FFCC79CB541B256F4B1F2B') { throw 'WebView2 SDK checksum mismatch' }
Expand-Archive -LiteralPath $sdk -DestinationPath $SdkCache -Force
$node = (Get-Command node.exe).Source
$version = & $node -p 'process.version'
if ((& $node -p 'process.arch') -ne 'x64' -or [int](& $node -p 'parseInt(process.versions.node)') -lt 22) { throw 'Node x64 22+ required' }
if ((Get-AuthenticodeSignature $node).Status -ne 'Valid') { throw 'Node signature verification failed' }
$license = Join-Path $SdkCache "node-$version.txt"
if (!(Test-Path $license)) {
    Invoke-WebRequest -UseBasicParsing "https://raw.githubusercontent.com/nodejs/node/$version/LICENSE" -OutFile $license
}
Copy-Item -LiteralPath $node -Destination "$runtime\node.exe"
Copy-Item $license "$runtime\Node-LICENSE.txt"
Copy-Item "$SdkCache\LICENSE.txt" "$Output\WebView2-LICENSE.txt"
Copy-Item "$SdkCache\NOTICE.txt" "$Output\WebView2-NOTICE.txt"
Copy-Item "$SdkCache\build\native\x64\WebView2Loader.dll" $Output
foreach ($part in @('Core','WinForms')) { Copy-Item "$SdkCache\lib\net462\Microsoft.Web.WebView2.$part.dll" $Output }
Copy-Item "$project\server.js" $runtime
New-Item -ItemType Directory -Force -Path "$runtime\src" | Out-Null
foreach ($name in @('app.js','coins.html','coins.js','coins.css','desk-ui.css','crypto-feed.js','appearance.js','privacy.js','privacy.css','apple-touch-icon.png','china.js','cnstore.js','cnview.js','insights.js','overview.js','dashboard.js','downloads.js','editor.js','funds.js','i18n.js','i18n-en.js','icon-192.png','icon-512.png','flowboard.js','darkflow.js','index.html','indicators.js','intraday.js','journal.js','manifest.webmanifest','market.js','opend.js','paper.js','pinyin-pro.js','plans.js','quote-engine.js','quotes.js','research.js','signals.js','sizing.js','strategy.js','style.css','sw.js','tdx.js','welcome.html','widgets.js','cloud.js','workspace.js')) {
    Copy-Item -LiteralPath (Join-Path "$project\src" $name) -Destination "$runtime\src"
}
Copy-Item "$PSScriptRoot\host.js","$PSScriptRoot\update.js" "$runtime\desktop"
Copy-Item "$project\README.md","$project\examples\example.csv","$project\examples\example.txt" $Output
Add-Type -AssemblyName System.Drawing
$icon = Join-Path $SdkCache 'WatchDesk.ico'
$img = New-Object System.Drawing.Bitmap 128,128
$g = [Drawing.Graphics]::FromImage($img)
$g.SmoothingMode = 'AntiAlias'
$bg = New-Object Drawing.SolidBrush ([Drawing.Color]::FromArgb(20,30,45))
$g.FillEllipse($bg,1,1,126,126)
$pen = New-Object Drawing.Pen ([Drawing.Color]::FromArgb(83,223,197)),10
$pen.LineJoin = 'Round'
$g.DrawLines($pen,[Drawing.Point[]]@([Drawing.Point]::new(20,82),[Drawing.Point]::new(48,44),[Drawing.Point]::new(79,84),[Drawing.Point]::new(108,40)))
$g.DrawLine($pen,50,96,81,37)
$stream = [IO.File]::Create($icon)
try { [Drawing.Icon]::FromHandle($img.GetHicon()).Save($stream) }
finally { $stream.Dispose();$g.Dispose();$img.Dispose();$pen.Dispose();$bg.Dispose() }
$compiler = "$env:windir\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
$sourcePath = "$PSScriptRoot\WatchDesk.cs"
$manifestPath = "$PSScriptRoot\app.manifest"
if ($Hotfix) {
    $base = (Get-Content "$project\package.json" -Raw | ConvertFrom-Json).version
    $utf8 = New-Object System.Text.UTF8Encoding($false)
    foreach ($file in @('WatchDesk.cs','app.manifest')) {
        $body = [IO.File]::ReadAllText("$PSScriptRoot\$file").Replace("$base.0""","$base.$Hotfix""")
        [IO.File]::WriteAllText("$Output\$file",$body,$utf8)
    }
    $sourcePath = "$Output\WatchDesk.cs"
    $manifestPath = "$Output\app.manifest"
    $serverPath = "$runtime\server.js"
    $body = [IO.File]::ReadAllText($serverPath).Replace("'$base'","'$base.$Hotfix'")
    [IO.File]::WriteAllText($serverPath,$body,$utf8)
}
& $compiler /nologo /target:winexe /platform:x64 /optimize+ /codepage:65001 "/win32icon:$icon" "/win32manifest:$manifestPath" "/out:$Output\WatchDesk.exe" /r:System.Windows.Forms.dll /r:System.Drawing.dll "/r:$Output\Microsoft.Web.WebView2.Core.dll" "/r:$Output\Microsoft.Web.WebView2.WinForms.dll" $sourcePath "$PSScriptRoot\Updates.cs" "$PSScriptRoot\UpdateCenter.cs" /r:System.Security.dll /r:System.Web.Extensions.dll
if ($LASTEXITCODE -ne 0) { throw 'Desktop compilation failed' }
if ($Hotfix) { Remove-Item -LiteralPath $sourcePath,$manifestPath }
Write-Output "$Output\WatchDesk.exe"
