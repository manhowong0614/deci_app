param(
  [Parameter(Mandatory=$true)][string]$Source,
  [Parameter(Mandatory=$true)][string]$Renderer,
  [Parameter(Mandatory=$true)][string]$StagingDirectory
)
$ErrorActionPreference = 'Stop'
$spec = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'media-fixture.json') -Encoding UTF8 -Raw | ConvertFrom-Json
$resolvedSource = (Resolve-Path -LiteralPath $Source).Path
$catalog = Get-Content -LiteralPath (Join-Path $PSScriptRoot '../lesson1-authoring-sample.json') -Encoding UTF8 -Raw | ConvertFrom-Json
$original = $catalog.sources[0]
if ((Get-Item -LiteralPath $resolvedSource).Length -ne $original.file_size_bytes -or
    (Get-FileHash -LiteralPath $resolvedSource -Algorithm SHA256).Hash -ne $original.file_sha256) {
  throw 'The selected file does not match this lesson fixture source.'
}
$assets = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($StagingDirectory)
if ($assets -eq (Join-Path $PSScriptRoot 'assets')) { throw 'Render into a temporary staging folder, not the course bundle.' }
New-Item -ItemType Directory -Force -Path $assets | Out-Null
Add-Type -AssemblyName System.Speech
$sapi = [System.Speech.Synthesis.SpeechSynthesizer]::new()
try {
  $sapi.SelectVoice($spec.voice)
  if ($sapi.Voice.Culture.Name -ne $spec.accent) { throw 'Fixture accent does not match installed voice.' }
  $format = [System.Speech.AudioFormat.SpeechAudioFormatInfo]::new(16000,[System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen,[System.Speech.AudioFormat.AudioChannel]::Mono)
  foreach ($recording in $spec.recordings) {
    $sapi.Rate = if ($recording.pace -eq 'slow') { -3 } else { 0 }
    $sapi.SetOutputToWaveFile((Join-Path $assets ($recording.key + '.wav')), $format)
    $sapi.Speak($recording.text)
    $sapi.SetOutputToNull()
  }
} finally {
  $sapi.Dispose()
}
$resolvedRenderer = (Resolve-Path -LiteralPath $Renderer).Path
foreach ($cover in $spec.covers) {
  & $resolvedRenderer -f $cover.page -l $cover.page -singlefile -scale-to 560 -jpeg $resolvedSource (Join-Path $assets $cover.key)
  if ($LASTEXITCODE -ne 0) { throw "Cover rendering failed for page $($cover.page)." }
}
