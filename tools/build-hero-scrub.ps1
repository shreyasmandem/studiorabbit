<#
.SYNOPSIS
  Prepares the hero walkthrough for scroll-scrubbing.

.DESCRIPTION
  The hero video is not played — its playhead is driven by scroll position, so the
  only property that actually matters is how cheaply the browser can seek, which
  comes down to keyframe spacing.

  DEFAULT IS PASSTHROUGH, AND THAT IS DELIBERATE.

  Re-encoding was tried and made things visibly worse. Scaling 720p up to 1080p
  with lanczos and unsharp does not add detail the source never had; it softens
  what is there and can ring the edges. The source turned out to already carry a
  keyframe every 12 frames — dense enough to scrub — so the right move is to touch
  nothing. This script stream-copies the video bitstream and rewrites only the
  container, putting the moov atom up front so seeking works from first byte. The
  result is byte-identical video: verify with

     ffmpeg -v error -i SOURCE -map 0:v:0 -c copy -f md5 -
     ffmpeg -v error -i media/hero-scrub.mp4 -map 0:v:0 -c copy -f md5 -

  Only reach for -Reencode if a future source has sparse keyframes (check with
  -Inspect). Re-encoding is a quality loss; it buys seek performance, nothing else.

  No WebM. Producing one means re-encoding, and H.264 is carried by every current
  browser, so it would cost quality to gain nothing.

.EXAMPLE
  ./tools/build-hero-scrub.ps1 -Source .\walkthrough.mp4

.EXAMPLE
  ./tools/build-hero-scrub.ps1 -Source .\walkthrough.mp4 -Inspect

.EXAMPLE
  ./tools/build-hero-scrub.ps1 -Source .\sparse.mp4 -Reencode -Gop 8
#>
[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)]
  [string]$Source,

  [string]$OutDir = (Join-Path $PSScriptRoot '..\media'),
  [string]$Name   = 'hero-scrub',

  # Report the source's keyframe spacing and exit without writing anything.
  [switch]$Inspect,

  # Opt in to re-encoding. Only worth it when the source seeks badly.
  [switch]$Reencode,

  [int]$Gop = 8,
  [int]$Crf = 18,

  # Frames between keyframes above which passthrough is called out as risky.
  [int]$MaxGopForScrub = 24
)

$ErrorActionPreference = 'Stop'

function Require-Tool([string]$name) {
  $cmd = Get-Command $name -ErrorAction SilentlyContinue
  if (-not $cmd) { throw "$name is not on PATH. Install: winget install -e --id Gyan.FFmpeg" }
  return $cmd.Source
}
$ffmpeg  = Require-Tool 'ffmpeg'
$ffprobe = Require-Tool 'ffprobe'

if (-not (Test-Path -LiteralPath $Source)) { throw "Source not found: $Source" }
$Source = (Resolve-Path -LiteralPath $Source).Path
if (-not (Test-Path -LiteralPath $OutDir)) { New-Item -ItemType Directory -Path $OutDir -Force | Out-Null }
$OutDir = (Resolve-Path -LiteralPath $OutDir).Path

$mp4    = Join-Path $OutDir "$Name.mp4"
$poster = Join-Path $OutDir "$Name-poster.jpg"

# --- Inspect the source ------------------------------------------------------
$dims = (& $ffprobe -v error -select_streams v:0 -show_entries stream=width,height,codec_name -of csv=p=0 $Source | Select-Object -First 1)
Write-Host "Source : $Source"
Write-Host "Stream : $dims"

$flags = & $ffprobe -v error -select_streams v:0 -show_entries frame=key_frame -of csv=p=0 $Source
$total = $flags.Count
$keys  = @(); for ($i = 0; $i -lt $total; $i++) { if ($flags[$i] -eq '1') { $keys += $i } }

$maxGap = 0
for ($i = 1; $i -lt $keys.Count; $i++) { $g = $keys[$i] - $keys[$i-1]; if ($g -gt $maxGap) { $maxGap = $g } }
if ($keys.Count -le 1) { $maxGap = $total }

Write-Host ("Frames : {0}   keyframes: {1}   widest gap: {2} frames" -f $total, $keys.Count, $maxGap)

if ($Inspect) {
  if ($maxGap -le $MaxGopForScrub) { Write-Host "Dense enough to scrub — passthrough is safe." -ForegroundColor Green }
  else { Write-Host "Sparse. Seeks will decode up to $maxGap frames; consider -Reencode." -ForegroundColor Yellow }
  return
}

if (-not $Reencode -and $maxGap -gt $MaxGopForScrub) {
  Write-Warning "Widest keyframe gap is $maxGap frames (> $MaxGopForScrub). Scrubbing may stutter."
  Write-Warning "Re-run with -Reencode to force dense keyframes, at the cost of a re-encode."
}

# --- Video -------------------------------------------------------------------
if ($Reencode) {
  Write-Host "Re-encoding (crf $Crf, gop $Gop) — this is a quality loss, taken for seek speed..."
  & $ffmpeg -y -hide_banner -loglevel warning -stats -i $Source `
    -map 0:v:0 -an `
    -c:v libx264 -crf $Crf -preset slow -profile:v high `
    -g $Gop -keyint_min $Gop -sc_threshold 0 -bf 0 `
    -pix_fmt yuv420p -movflags +faststart $mp4
  if ($LASTEXITCODE -ne 0) { throw "Encode failed ($LASTEXITCODE)." }
} else {
  Write-Host "Stream copy — video bitstream untouched, container rewritten with faststart..."
  & $ffmpeg -y -hide_banner -loglevel warning -i $Source `
    -map 0:v:0 -c:v copy -an -movflags +faststart $mp4
  if ($LASTEXITCODE -ne 0) { throw "Remux failed ($LASTEXITCODE)." }
}

# --- Poster ------------------------------------------------------------------
Write-Host "Extracting poster (frame 1, native resolution)..."
& $ffmpeg -y -hide_banner -loglevel error -i $Source `
  -vf "select=eq(n\,0)" -frames:v 1 -q:v 2 $poster
if ($LASTEXITCODE -ne 0) { throw "Poster failed ($LASTEXITCODE)." }

# --- Prove it ----------------------------------------------------------------
if (-not $Reencode) {
  $a = (& $ffmpeg -v error -i $Source -map 0:v:0 -c copy -f md5 -) -join ''
  $b = (& $ffmpeg -v error -i $mp4 -map 0:v:0 -c copy -f md5 -) -join ''
  if ($a -eq $b) { Write-Host "Video stream is byte-identical to source ($a)." -ForegroundColor Green }
  else { Write-Warning "Stream hash changed: source $a vs output $b" }
}

Write-Host ""
foreach ($f in @($mp4, $poster)) {
  Write-Host ("  {0,-26} {1,7} KB" -f (Split-Path $f -Leaf), [math]::Round((Get-Item -LiteralPath $f).Length / 1KB))
}
