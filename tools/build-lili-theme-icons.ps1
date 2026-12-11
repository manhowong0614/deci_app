$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$root = Join-Path (Split-Path $PSScriptRoot -Parent) 'app/assets'
$skins = Join-Path $root 'skins'
$ui = Join-Path $root 'ui'
$themes = @(
  @{ Code='gb'; Id='green'; Day='#126050'; Night='#A8E1C0'; DayIdle='#745132'; NightIdle='#DEC09A' },
  @{ Code='au'; Id='blue'; Day='#146274'; Night='#AAEAF0'; DayIdle='#385B65'; NightIdle='#B4D4DB' },
  @{ Code='moss'; Id='moss'; Day='#315733'; Night='#CCDF9F'; DayIdle='#4E6043'; NightIdle='#CAD6A9' },
  @{ Code='us'; Id='orange'; Day='#245A9A'; Night='#A3D3FF'; DayIdle='#575665'; NightIdle='#D9C0A7' },
  @{ Code='sg'; Id='pink'; Day='#674079'; Night='#FFDA8F'; DayIdle='#674D6B'; NightIdle='#D5BED8' }
)
foreach ($theme in $themes) {
  $skinDir = Join-Path $skins $theme.Code
  $uiDir = Join-Path $ui $theme.Id
  [void][IO.Directory]::CreateDirectory($skinDir)
  [void][IO.Directory]::CreateDirectory($uiDir)
  foreach ($tab in @('home','library','station','profile')) {
    foreach ($mode in @('Day','Night')) {
      foreach ($idle in @($true,$false)) {
        $state = if ($idle) {'-idle'} else {''}
        $suffix = if ($mode -eq 'Night') {'-night'} else {''}
        $source = [Drawing.Bitmap]::new((Join-Path $skins ('gb/'+$tab+$suffix+$state+'.png')))
        $bitmap = [Drawing.Bitmap]::new($source.Width,$source.Height)
        $key = if ($idle) {$mode+'Idle'} else {$mode}
        $tint = [Drawing.ColorTranslator]::FromHtml($theme[$key])
        try {
          for ($x=0;$x -lt $source.Width;$x++) {
            for ($y=0;$y -lt $source.Height;$y++) {
              $alpha=$source.GetPixel($x,$y).A
              $bitmap.SetPixel($x,$y,[Drawing.Color]::FromArgb($alpha,$tint.R,$tint.G,$tint.B))
            }
          }
        } finally { $source.Dispose() }
        try { $bitmap.Save((Join-Path $skinDir ($tab+$suffix+$state+'.png')),[Drawing.Imaging.ImageFormat]::Png) }
        finally { $bitmap.Dispose() }
      }
    }
  }
  foreach ($file in (Get-ChildItem (Join-Path $ui 'green') -Filter '*.svg')) {
    $key = if ($file.BaseName.EndsWith('-night')) {'Night'} else {'Day'}
    $svg = [IO.File]::ReadAllText($file.FullName) -replace '#[0-9a-fA-F]{6}', $theme[$key]
    [IO.File]::WriteAllText((Join-Path $uiDir $file.Name),$svg,[Text.UTF8Encoding]::new($false))
  }
}

# Legacy word drills still derive the mode icon from the selected skin directory.
foreach ($name in @('article','clear','context','flash','gauntlet','listen','mark','order','pair','spell')) {
  $file = $name+'.png'
  Copy-Item -LiteralPath (Join-Path $skins ('gb/'+$file)) -Destination (Join-Path $skins ('moss/'+$file)) -Force
}
