param([string]$CompilerRoot='')
$ErrorActionPreference='Stop'
if(!$CompilerRoot){$CompilerRoot=Get-ChildItem -LiteralPath 'D:\wechat_devtools' -Directory | ForEach-Object {Join-Path $_.FullName 'code\package.nw\node_modules\wcc-exec'} | Where-Object {Test-Path (Join-Path $_ 'wcc.exe')} | Select-Object -First 1}
if(!$CompilerRoot){throw 'Pass -CompilerRoot with the installed wcc-exec directory'}
$projectRoot=Split-Path $PSScriptRoot -Parent
$appRoot=Join-Path $projectRoot 'app'
$outputRoot=Join-Path $projectRoot '.tmp'
New-Item -ItemType Directory -Force $outputRoot | Out-Null
Push-Location $appRoot
try {
  $templates=@(Get-ChildItem -Recurse -File | Where-Object { $_.Extension -in '.wxml','.wxs' } | ForEach-Object { $_.FullName.Substring($appRoot.Length+1).Replace('\','/') })
  & (Join-Path $CompilerRoot 'wcc.exe') -o (Join-Path $outputRoot 'delivery-wxml.js') @templates
  if($LASTEXITCODE -ne 0){throw 'WXML native compilation failed'}
  $config=Get-Content -Raw -Encoding UTF8 app.json | ConvertFrom-Json
  $pages=@($config.pages | ForEach-Object { $_+'.wxss' })
  foreach($package in $config.subPackages){$pages+=@($package.pages | ForEach-Object {$package.root+'/'+$_+'.wxss'})}
  $pages=@($pages | Where-Object {Test-Path -LiteralPath $_})
  $remaining=@(Get-ChildItem -Recurse -File -Filter '*.wxss' | ForEach-Object { $_.FullName.Substring($appRoot.Length+1).Replace('\','/') } | Where-Object {$_ -notin $pages})
  & (Join-Path $CompilerRoot 'wcsc.exe') -o (Join-Path $outputRoot 'delivery-wxss.js') -pc $pages.Count @pages @remaining
  if($LASTEXITCODE -ne 0){throw 'WXSS native compilation failed'}
  Write-Output 'PASS native WXML / WXSS full compilation'
} finally {Pop-Location}
