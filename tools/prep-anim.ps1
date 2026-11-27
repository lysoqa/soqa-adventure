# Bereitet die Animations-Blätter (8 Bilder à 128x128) fürs Spiel auf:
# - füllt durchsichtige Lücken-Zeilen (Fehler der Bild-KI) mit der Zeile darüber
# - schneidet alle Bilder einer Figur auf denselben Ausschnitt zu
# - legt Stehen / Laufen / Schießen als Zeilen in eine PNG pro Figur
# Aufruf: powershell -File tools/prep-anim.ps1 -Src <entpackter Zip-Ordner> -Dst assets/anim -Meta js/animdata.js
param([string]$Src, [string]$Dst, [string]$Meta)
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @"
using System; using System.Drawing; using System.Drawing.Imaging; using System.Runtime.InteropServices;
public static class Prep {
  public static byte[] Load(Bitmap b, out int stride) {
    var d = b.LockBits(new Rectangle(0,0,b.Width,b.Height), ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
    stride = d.Stride; var a = new byte[stride*b.Height]; Marshal.Copy(d.Scan0, a, 0, a.Length); b.UnlockBits(d); return a;
  }
  // Lücken-Zeilen füllen. Rückgabe: Anzahl gefüllter Zeilen
  public static int FixGaps(byte[] p, int stride, int x0, int y0, int w, int h) {
    int fixedRows = 0;
    for (int y = y0+1; y < y0+h-2; y++) {
      int cnt = 0;
      for (int x = x0; x < x0+w; x++) {
        int i = y*stride + x*4;
        if (p[i+3] < 40 && p[i-stride+3] > 200 && (p[i+stride+3] > 200 || p[i+2*stride+3] > 200)) cnt++;
      }
      if (cnt < 6) continue;
      for (int x = x0; x < x0+w; x++) {
        int i = y*stride + x*4;
        if (p[i+3] >= 40 || p[i-stride+3] <= 200) continue;
        if (p[i+stride+3] > 200) { for (int k=0;k<4;k++) p[i+k] = p[i-stride+k]; }
        else if (p[i+2*stride+3] > 200) { for (int k=0;k<4;k++) { p[i+k] = p[i-stride+k]; p[i+stride+k] = p[i+2*stride+k]; } }
      }
      fixedRows++;
    }
    return fixedRows;
  }
  public static int[] BBox(byte[] p, int stride, int x0, int y0, int w, int h) {
    int minX=9999,minY=9999,maxX=-1,maxY=-1;
    for (int y=y0;y<y0+h;y++) for (int x=x0;x<x0+w;x++) if (p[y*stride+x*4+3] > 30) { int lx=x-x0, ly=y-y0; if(lx<minX)minX=lx; if(lx>maxX)maxX=lx; if(ly<minY)minY=ly; if(ly>maxY)maxY=ly; }
    return new int[]{minX,minY,maxX,maxY};
  }
  public static Bitmap ToBitmap(byte[] p, int stride, int w, int h) {
    var b = new Bitmap(w, h, PixelFormat.Format32bppArgb);
    var d = b.LockBits(new Rectangle(0,0,w,h), ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
    Marshal.Copy(p, 0, d.Scan0, p.Length); b.UnlockBits(d); return b;
  }
}
"@
New-Item -ItemType Directory -Force $Dst | Out-Null
$rowsDef = @(@('Idle.png','idle'), @('Bewegung.png','walk'), @('Schuss.png','shoot'))
$metaParts = @(); $report = @()
foreach ($dir in Get-ChildItem $Src -Directory) {
  $name = $dir.Name.ToLower()
  $sheets = @()
  foreach ($r in $rowsDef) {
    $f = Join-Path $dir.FullName $r[0]
    if (Test-Path $f) {
      $b = New-Object System.Drawing.Bitmap $f
      $st = 0; $px = [Prep]::Load($b, [ref]$st)
      $n = [int]($b.Width / $b.Height); $fs = $b.Height; $fixed = 0
      for ($i = 0; $i -lt $n; $i++) { $fixed += [Prep]::FixGaps($px, $st, $i*$fs, 0, $fs, $fs) }
      $sheets += ,@($r[1], $px, $st, $n, $fs, $b.Width, $b.Height)
      $report += "$name/$($r[1]): $fixed Lücken-Zeilen gefüllt"
      $b.Dispose()
    }
  }
  if ($sheets.Count -eq 0) { continue }
  # gemeinsamer Ausschnitt über alle Bilder
  $minX=9999; $minY=9999; $maxX=-1; $maxY=-1
  foreach ($s in $sheets) { for ($i=0; $i -lt $s[3]; $i++) { $bb = [Prep]::BBox($s[1], $s[2], $i*$s[4], 0, $s[4], $s[4]); if ($bb[2] -ge 0) { $minX=[Math]::Min($minX,$bb[0]); $minY=[Math]::Min($minY,$bb[1]); $maxX=[Math]::Max($maxX,$bb[2]); $maxY=[Math]::Max($maxY,$bb[3]) } } }
  $minX=[Math]::Max(0,$minX-1); $minY=[Math]::Max(0,$minY-1); $maxX=[Math]::Min(127,$maxX+1); $maxY=[Math]::Min(127,$maxY+1)
  $bw = $maxX-$minX+1; $bh = $maxY-$minY+1
  $frames = $sheets[0][3]
  $out = New-Object System.Drawing.Bitmap ($bw*$frames), ($bh*$sheets.Count)
  $g = [System.Drawing.Graphics]::FromImage($out)
  $g.InterpolationMode = 'NearestNeighbor'; $g.PixelOffsetMode = 'Half'
  $rowNames = @()
  for ($r=0; $r -lt $sheets.Count; $r++) {
    $s = $sheets[$r]; $rowNames += "'" + $s[0] + "'"
    $bmp = [Prep]::ToBitmap($s[1], $s[2], $s[5], $s[6])
    for ($i=0; $i -lt $s[3]; $i++) { $g.DrawImage($bmp, (New-Object System.Drawing.Rectangle ($i*$bw), ($r*$bh), $bw, $bh), ($i*$s[4]+$minX), $minY, $bw, $bh, 'Pixel') }
    $bmp.Dispose()
  }
  $g.Dispose()
  $out.Save((Join-Path $Dst "$name.png"), [System.Drawing.Imaging.ImageFormat]::Png); $out.Dispose()
  $metaParts += "  $name`: { w: $bw, h: $bh, frames: $frames, rows: [$($rowNames -join ', ')] },"
}
$js = "// Automatisch erzeugt von tools/prep-anim.ps1 (Animations-Blaetter in assets/anim/)`n'use strict';`nconst ANIM_META = {`n" + ($metaParts -join "`n") + "`n};`n"
[System.IO.File]::WriteAllText($Meta, $js, (New-Object System.Text.UTF8Encoding $false))
$report -join "`n"
