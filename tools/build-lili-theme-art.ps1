$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$root = Split-Path $PSScriptRoot -Parent
$reference = Join-Path $root 'docs/design/lili-style-options'
$destination = Join-Path $root 'app/assets/themes'
$jpeg = [Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object MimeType -eq 'image/jpeg'
$gameDestination = Join-Path $root 'app/gameplay/assets/themes'
[void][IO.Directory]::CreateDirectory($gameDestination)

# Crop illustration-only regions of the five approved 1536x1024 boards.
# Coordinates are measured at half scale. Text, balances and controls are native.
$boards = @(
  @{ Name='01-acorn-jelly'; Id='green'; DayIsOriginal=$true; Home=@(80,103,183,82); HeroClean=@(@(151,171,189,182,0,167));
     Resume=@(79,219,186,96); Clean=@(@(137,225,210,243,124),@(131,243,211,270,122),@(108,270,234,282,107),@(111,277,232,315,'#feebbd','#f5cc8a',6));
     Stats=@(@(86,190,16,18),@(149,190,15,17),@(212,190,17,18)); Shortcuts=@(@(98,318,20,19),@(159,318,25,20),@(225,317,20,20)); Games=@{R02=@(143,373,56,28); S03=@(82,411,56,28); S04=@(143,411,57,28); H02=@(204,411,57,28)};
     Shop=@(294,80,184,18); Shelf=@(294,188,183,21); Counter=@(296,386,178,84); Result=@(509,150,184,143) },
  @{ Name='02-sea-salt-park'; Id='blue'; DayIsOriginal=$true; Home=@(62,104,190,76); HeroClean=@();
     Resume=@(61,221,192,77); Clean=@(@(118,232,196,277,'#c2eef0','#bce9ed',4),@(195,247,248,282,'#ade3e9','#bce9ed',4));
     Stats=@(@(72,194,16,18),@(135,194,17,18),@(198,194,17,18)); Shortcuts=@(@(78,301,31,23),@(145,300,25,24),@(211,299,24,25)); Games=@{H04=@(62,358,62,28); H02=@(62,399,62,28); W04=@(126,399,61,28); W06=@(191,399,60,28)};
     Shop=@(286,81,193,10); Shelf=@(285,180,195,99); Counter=@(282,410,200,60); Result=@(510,164,198,105) },
  @{ Name='03-moss-expedition'; Id='moss'; DayIsOriginal=$true; Home=@(69,111,188,74); HeroClean=@(@(144,175,183,183,0,170));
     Resume=@(68,224,191,86); Clean=@(@(85,240,110,258,'#f8e5ad'),@(125,226,213,267,220),@(129,267,239,280,123),@(116,281,212,306,214));
     Stats=@(@(79,193,16,18),@(142,193,17,18),@(205,193,17,18)); Shortcuts=@(@(91,313,21,19),@(152,312,26,21),@(218,312,25,20)); Games=@{H02=@(197,369,60,28); R05=@(72,409,59,28); R02=@(134,409,61,28); H05=@(198,409,59,28)};
     Shop=@(286,80,195,24); Shelf=@(289,138,186,88); Result=@(507,145,192,113) },
  @{ Name='04-block-workshop'; Id='orange'; DayIsOriginal=$true; Home=@(85,103,183,75); HeroClean=@();
     Resume=@(86,224,182,86); Clean=@(@(151,229,251,267,251),@(151,267,258,280,'#ffe1b6'),@(127,281,226,305,229));
     Stats=@(@(93,195,17,18),@(154,195,17,18),@(214,195,17,18)); Shortcuts=@(@(104,319,25,18),@(166,318,22,20),@(225,316,26,22)); Games=@{S03=@(87,372,58,35); R02=@(149,372,56,35); S04=@(148,411,59,33)};
     Shop=@(289,167,191,77); Shelf=@(289,167,191,77); Result=@(498,142,190,145) },
  @{ Name='05-starlight-camp'; Id='pink'; DayIsOriginal=$false; Home=@(76,101,182,64); HeroClean=@();
     Resume=@(76,206,185,90); Clean=@(@(142,212,200,227,137),@(121,229,238,260,'#f4d7a3','#fbdfa9',5),@(122,269,217,294,'#f7d49e','#ddb57a',4));
     Stats=@(@(86,181,17,17),@(148,181,17,17),@(208,181,17,17)); Shortcuts=@(@(98,300,21,19),@(158,300,25,21),@(222,299,23,21)); Games=@{H04=@(77,354,60,28); R05=@(140,354,59,28); R02=@(202,354,57,28); S03=@(201,401,60,29)};
     Shop=@(292,160,189,122); Shelf=@(292,160,189,122); Result=@(516,162,181,115) }
)
function Save-Art($source, $box, $name, $light = 'original', $patches = @()) {
  # Preserve enough pixels for a retina small screen without adding the boards to the package.
  $w = $box[2]*2; $h = $box[3]*2
  $bitmap = [Drawing.Bitmap]::new($w,$h,[Drawing.Imaging.PixelFormat]::Format24bppRgb)
  $graphics = [Drawing.Graphics]::FromImage($bitmap)
  $attrs = [Drawing.Imaging.ImageAttributes]::new()
  $patched = $null
  try {
    if ($light -ne 'original') {
      $matrix = [Drawing.Imaging.ColorMatrix]::new()
      if ($light -eq 'night') {
        $matrix.Matrix00=.64; $matrix.Matrix11=.70; $matrix.Matrix22=.83
        $matrix.Matrix40=.015; $matrix.Matrix41=.023; $matrix.Matrix42=.045
      } else {
        $matrix.Matrix00=1.07; $matrix.Matrix11=1.05; $matrix.Matrix22=1.02
        $matrix.Matrix40=.12; $matrix.Matrix41=.08; $matrix.Matrix42=.09
      }
      $attrs.SetColorMatrix($matrix)
    }
    if ($patches.Count) {
      if ($patches[0] -isnot [Array]) { $patches = ,$patches }
      $patched = [Drawing.Bitmap]::new($source)
      $paint = [Drawing.Graphics]::FromImage($patched)
      try {
        foreach ($p in $patches) {
          # Recover the backdrop from adjacent paint, never from example text or numbers.
          if (($p[4] -is [string]) -and ($p.Count -ge 7)) {
            $top=[Drawing.ColorTranslator]::FromHtml($p[4])
            $bottom=[Drawing.ColorTranslator]::FromHtml($p[5])
            $edge=2*$p[6]
            for($y=$p[1]*2;$y -lt $p[3]*2;$y++) {
              $t=($y/2-$p[1])/($p[3]-$p[1])
              $r=(1-$t)*$top.R+$t*$bottom.R; $g=(1-$t)*$top.G+$t*$bottom.G; $b=(1-$t)*$top.B+$t*$bottom.B
              for($x=$p[0]*2;$x -lt $p[2]*2;$x++) {
                $a=[Math]::Min(1,[Math]::Min([Math]::Min(($x-$p[0]*2+1)/$edge,($p[2]*2-$x)/$edge),[Math]::Min(($y-$p[1]*2+1)/$edge,($p[3]*2-$y)/$edge)))
                $brush=[Drawing.SolidBrush]::new([Drawing.Color]::FromArgb([int]($a*255),[int]$r,[int]$g,[int]$b))
                try { $paint.FillRectangle($brush,$x,$y,1,1) } finally { $brush.Dispose() }
              }
            }
          } elseif ($p[4] -is [string]) {
            $brush=[Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml($p[4]))
            try { $paint.FillRectangle($brush,$p[0]*2,$p[1]*2,($p[2]-$p[0])*2,($p[3]-$p[1])*2) } finally { $brush.Dispose() }
          } elseif ($p.Count -ge 6) {
            for ($x=$p[0]*2; $x -lt $p[2]*2; $x++) {
              $pen=[Drawing.Pen]::new($source.GetPixel($x,$p[5]*2))
              try { $paint.DrawLine($pen,$x,$p[1]*2,$x,$p[3]*2) } finally { $pen.Dispose() }
            }
          } else {
            for ($y=$p[1]*2; $y -lt $p[3]*2; $y++) {
              $pen=[Drawing.Pen]::new($source.GetPixel($p[4]*2,$y))
              try { $paint.DrawLine($pen,$p[0]*2,$y,$p[2]*2,$y) } finally { $pen.Dispose() }
            }
          }
        }
      } finally { $paint.Dispose() }
    }
    $art = if ($patched) {$patched} else {$source}
    $graphics.DrawImage($art, [Drawing.Rectangle]::new(0,0,$w,$h), $box[0]*2,$box[1]*2,$w,$h,[Drawing.GraphicsUnit]::Pixel,$attrs)
    $compression=[Drawing.Imaging.EncoderParameters]::new(1)
    $compression.Param[0]=[Drawing.Imaging.EncoderParameter]::new([Drawing.Imaging.Encoder]::Quality,[long]$(if($name -match '-(quick|tile|resume)-?'){73}else{80}))
    $folder=if ($name.EndsWith('-result')) {$gameDestination} else {$destination}
    try {$bitmap.Save((Join-Path $folder ($name+'.jpg')), $jpeg, $compression)}
    finally {$compression.Dispose()}
  } finally { if($patched){$patched.Dispose()}; $attrs.Dispose(); $graphics.Dispose(); $bitmap.Dispose() }
}
foreach ($board in $boards) {
    $source = [Drawing.Bitmap]::new((Join-Path $reference ($board.Name+'.png')))
    try {
      Save-Art $source $board.Home ($board.Id+'-day') $(if ($board.DayIsOriginal) {'original'} else {'day'}) $board.HeroClean
      Save-Art $source $board.Home ($board.Id+'-night') $(if ($board.DayIsOriginal) {'night'} else {'original'}) $board.HeroClean
      Save-Art $source $board.Resume ($board.Id+'-resume') 'original' $board.Clean
      for($index=0;$index -lt 3;$index++){
        Save-Art $source $board.Shortcuts[$index] ($board.Id+'-quick-'+$index)
        Save-Art $source $board.Stats[$index] ($board.Id+'-stat-'+$index)
      }
      foreach($game in $board.Games.Keys){
        $tile=$board.Games[$game].Clone()
        $tile[3]-=4
        Save-Art $source $tile ($board.Id+'-tile-'+$game)
      }
      Save-Art $source $board.Shop ($board.Id+'-shop')
      if ($board.Id -notin @('orange','pink')) { Save-Art $source $board.Shelf ($board.Id+'-shelf') }
      if ($board.Counter) { Save-Art $source $board.Counter ($board.Id+'-counter') }
    } finally { $source.Dispose() }
  }
