# Makes the 1920-wide web copies of the story pictures: public/keyarts/<name>.jpeg -> <name>-1920.jpg
# (originals are never touched). Run from the repo root:  powershell -File scripts/story-art.ps1
# Only pictures named like  forest_scene01.jpeg  are converted; pictures that already have a copy are skipped
# unless you add -Force.
param([switch]$Force)
Add-Type -AssemblyName System.Drawing
$dir = Join-Path (Get-Location) "public/keyarts"
$codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq "image/jpeg" }
$params = New-Object System.Drawing.Imaging.EncoderParameters(1)
$params.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, [long]82)
Get-ChildItem $dir -Filter "*_scene*.jpeg" | ForEach-Object {
  $out = Join-Path $dir ($_.BaseName + "-1920.jpg")
  if ((Test-Path $out) -and -not $Force) { Write-Host "skip $($_.Name) (copy exists)"; return }
  $src = [System.Drawing.Image]::FromFile($_.FullName)
  $w = 1920; $h = [int][math]::Round($src.Height * $w / $src.Width)
  $bmp = New-Object System.Drawing.Bitmap($w, $h)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.DrawImage($src, 0, 0, $w, $h)
  $bmp.Save($out, $codec, $params)
  $g.Dispose(); $bmp.Dispose(); $src.Dispose()
  Write-Host "made $out"
}
