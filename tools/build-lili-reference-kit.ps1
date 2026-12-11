$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
$root=Split-Path $PSScriptRoot -Parent
$ref=Join-Path $root 'docs/design/lili-style-options'
$main=Join-Path $root 'app/assets/themes'
$game=Join-Path $root 'app/gameplay/assets/themes'
$jpeg=[Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object MimeType -eq 'image/jpeg'
$quality=[Drawing.Imaging.EncoderParameters]::new(1)
$quality.Param[0]=[Drawing.Imaging.EncoderParameter]::new([Drawing.Imaging.Encoder]::Quality,[long]76)
$themes=@(
  @{Id='green'; Ref='01-acorn-jelly'; Tabs=@(@(93,453,15,13),@(142,451,14,14),@(189,452,15,14),@(235,451,16,15)); HomeTitle=@(114,80,113,22); HomeInk=@(139,83,207,99,137,208,'#92562a','#733e1d');
    Result=@(508,105,185,188); ResultInk=@(552,109,644,136,548,649,'#ee741c','#dc6318'); Badge=@(307,249,68,58); Room=@(397,248,72,60); Sign=@(325,103,121,43); SignInk=@(339,108,433,137,338,436,'#ad692a','#86501c')},
  @{Id='blue'; Ref='02-sea-salt-park'; Tabs=@(@(79,445,14,14),@(126,445,16,15),@(174,445,16,15),@(224,445,15,15));
    Result=@(511,106,197,164); ResultInk=@(555,125,666,151,551,669,'#bf5241','#a13d32'); Badge=@(352,324,64,55); Room=@(420,319,56,59); Sign=@(333,84,102,28); SignInk=@(345,88,424,110,342,427,'#c75a4b','#ae4b3d')},
  @{Id='moss'; Ref='03-moss-expedition'; Tabs=@(@(89,455,15,13),@(136,453,16,15),@(180,452,17,15),@(227,452,14,15)); HomeTitle=@(103,84,121,24); HomeInk=@(125,88,205,106,122,207,'#5b6d3b','#3b4e2c');
    Result=@(509,104,194,158); ResultInk=@(560,112,654,137,556,660,'#426841','#335931'); Badge=@(305,338,49,48); Room=@(302,403,57,47); Sign=@(322,102,131,36); SignInk=@(343,108,433,131,338,437,'#8d5932','#764624')},
  @{Id='orange'; Ref='04-block-workshop'; Tabs=@(@(95,450,18,17),@(141,450,18,16),@(191,450,18,17),@(240,451,18,16));
    Result=@(501,101,187,185); ResultInk=@(544,106,642,131,542,646,'#bd6631','#a45127'); Badge=@(400,266,63,57); Room=@(350,367,78,65)},
  @{Id='pink'; Ref='05-starlight-camp'; Tabs=@(@(94,449,16,13),@(141,449,14,13),@(188,449,15,13),@(235,449,14,13));
    Result=@(516,111,181,168); ResultInk=@(559,120,660,144,555,664,'#ffdc90','#f5bc61'); Badge=@(306,361,66,51); Room=@(393,362,69,51)}
)
function Export-Chrome($source,$box,[string]$file,$repair=$null,[switch]$cutout){
  $w=2*$box[2];$h=2*$box[3];$ox=2*$box[0];$oy=2*$box[1]
  $bitmap=[Drawing.Bitmap]::new($w,$h)
  try{
    if($cutout){
      $corner=@($source.GetPixel($ox,$oy),$source.GetPixel($ox+$w-1,$oy),$source.GetPixel($ox,$oy+$h-1),$source.GetPixel($ox+$w-1,$oy+$h-1))
      for($y=0;$y -lt $h;$y++){for($x=0;$x -lt $w;$x++){
        $pixel=$source.GetPixel($ox+$x,$oy+$y)
        $dist=1000
        foreach($c in $corner){$dist=[Math]::Min($dist,([Math]::Abs($c.R-$pixel.R)+[Math]::Abs($c.G-$pixel.G)+[Math]::Abs($c.B-$pixel.B)))}
        $a=[Math]::Max(0,[Math]::Min(255,16*[Math]::Round(7*($dist-19)/16)))
        if($a -gt 0){
          $bitmap.SetPixel($x,$y,[Drawing.Color]::FromArgb([int]$a,8*[Math]::Floor($pixel.R/8),8*[Math]::Floor($pixel.G/8),8*[Math]::Floor($pixel.B/8)))
        }
      }}
      $bitmap.Save($file,[Drawing.Imaging.ImageFormat]::Png)
    }else{
      $g=[Drawing.Graphics]::FromImage($bitmap)
      try{$g.DrawImage($source,[Drawing.Rectangle]::new(0,0,$w,$h),[Drawing.Rectangle]::new($ox,$oy,$w,$h),[Drawing.GraphicsUnit]::Pixel)}finally{$g.Dispose()}
      if($repair){
        $paint=$repair.Count -ge 8
        if($paint){$top=[Drawing.ColorTranslator]::FromHtml($repair[6]);$bottom=[Drawing.ColorTranslator]::FromHtml($repair[7])}
        for($y=2*$repair[1];$y -lt 2*$repair[3];$y++){
          $l=$source.GetPixel(2*$repair[4],$y);$r=$source.GetPixel(2*$repair[5],$y)
          for($x=2*$repair[0];$x -lt 2*$repair[2];$x++){
            $v=($x/2-$repair[0])/($repair[2]-$repair[0])
            if($x-$ox -ge 0 -and $x-$ox -lt $w -and $y-$oy -ge 0 -and $y-$oy -lt $h){
              if($paint){
                $t=($y/2-$repair[1])/($repair[3]-$repair[1])
                $alpha=[Math]::Min(1,[Math]::Min([Math]::Min(($x-$repair[0]*2+1)/6,($repair[2]*2-$x)/6),[Math]::Min(($y-$repair[1]*2+1)/5,($repair[3]*2-$y)/5)))
                $p=$source.GetPixel($x,$y)
                $bitmap.SetPixel($x-$ox,$y-$oy,[Drawing.Color]::FromArgb([int]($p.R*(1-$alpha)+$alpha*($top.R*(1-$t)+$bottom.R*$t)),[int]($p.G*(1-$alpha)+$alpha*($top.G*(1-$t)+$bottom.G*$t)),[int]($p.B*(1-$alpha)+$alpha*($top.B*(1-$t)+$bottom.B*$t))))
              }else{
                $bitmap.SetPixel($x-$ox,$y-$oy,[Drawing.Color]::FromArgb([int]($l.R*(1-$v)+$r.R*$v),[int]($l.G*(1-$v)+$r.G*$v),[int]($l.B*(1-$v)+$r.B*$v)))
              }
            }
          }
        }
      }
      $bitmap.Save($file,$jpeg,$quality)
    }
  }finally{$bitmap.Dispose()}
}
try{
  foreach($t in $themes){
    $img=[Drawing.Bitmap]::new((Join-Path $ref ($t.Ref+'.png')))
    try{
      $names=@('home','library','station','profile')
      for($i=0;$i -lt $names.Count;$i++){Export-Chrome $img $t.Tabs[$i] (Join-Path $main ($t.Id+'-tab-'+$names[$i]+'.png')) -cutout}
      if($t.HomeTitle){Export-Chrome $img $t.HomeTitle (Join-Path $main ($t.Id+'-home-title.jpg')) $t.HomeInk}
      if($t.Sign){Export-Chrome $img $t.Sign (Join-Path $main ($t.Id+'-store-sign.jpg')) $t.SignInk}
      Export-Chrome $img $t.Badge (Join-Path $main ($t.Id+'-badge-display.jpg'))
      Export-Chrome $img $t.Room (Join-Path $main ($t.Id+'-room-display.jpg'))
      Export-Chrome $img $t.Result (Join-Path $game ($t.Id+'-result-stage.jpg')) $t.ResultInk
    }finally{$img.Dispose()}
  }
}finally{$quality.Dispose()}
