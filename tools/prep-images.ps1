# Einzelbilder fürs Spiel aufbereiten: auf die Figur zuschneiden und auf eine Höhe verkleinern.
# Aufruf: powershell -File tools/prep-images.ps1 -Src <Bild.png> -Dst <Ziel.png> -Height <Pixel>
param([string]$Src, [string]$Dst, [int]$Height)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$b = New-Object System.Drawing.Bitmap $Src
$w = $b.Width; $h = $b.Height
$d = $b.LockBits((New-Object System.Drawing.Rectangle 0, 0, $w, $h), 'ReadOnly', 'Format32bppArgb')
$px = New-Object byte[] ($d.Stride * $h)
[System.Runtime.InteropServices.Marshal]::Copy($d.Scan0, $px, 0, $px.Length)
$b.UnlockBits($d)
$minX = $w; $minY = $h; $maxX = 0; $maxY = 0
for ($y = 0; $y -lt $h; $y += 2) { $row = $y * $d.Stride
  for ($x = 0; $x -lt $w; $x += 2) { if ($px[$row + $x * 4 + 3] -gt 40) { if ($x -lt $minX) { $minX = $x }; if ($x -gt $maxX) { $maxX = $x }; if ($y -lt $minY) { $minY = $y }; if ($y -gt $maxY) { $maxY = $y } } } }
$minX = [Math]::Max(0, $minX - 3); $minY = [Math]::Max(0, $minY - 3); $maxX = [Math]::Min($w - 1, $maxX + 3); $maxY = [Math]::Min($h - 1, $maxY + 3)
$cw = $maxX - $minX + 1; $ch = $maxY - $minY + 1
$oh = [Math]::Min($Height, $ch); $ow = [int][Math]::Round($cw * $oh / $ch)
$o = New-Object System.Drawing.Bitmap $ow, $oh
$g = [System.Drawing.Graphics]::FromImage($o)
$g.InterpolationMode = 'HighQualityBicubic'; $g.PixelOffsetMode = 'HighQuality'; $g.CompositingQuality = 'HighQuality'
$g.DrawImage($b, (New-Object System.Drawing.Rectangle 0, 0, $ow, $oh), $minX, $minY, $cw, $ch, 'Pixel')
$g.Dispose(); $b.Dispose()
$o.Save($Dst, [System.Drawing.Imaging.ImageFormat]::Png); $o.Dispose()
"$([IO.Path]::GetFileName($Dst)): $ow x $oh"
