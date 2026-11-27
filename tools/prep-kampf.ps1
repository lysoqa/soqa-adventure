# Bereitet Kampf-Animationen auf (Kampf.png: 8 Bilder à 160x160 + Animationen.json mit Zeiten)
# - füllt durchsichtige Lücken-Zeilen, schneidet zu, merkt sich Ankerpunkt (Füße) und Körpergröße aus Bild 1
# Aufruf: powershell -File tools/prep-kampf.ps1 -Src <entpackter Zip-Ordner> -Dst assets/kampf -Meta js/kampfdata.js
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
$json = Get-Content -Raw -Encoding UTF8 (Join-Path $Src 'Animationen.json') | ConvertFrom-Json
$metaParts = @()
foreach ($dir in Get-ChildItem $Src -Directory) {
  $f = Join-Path $dir.FullName 'Kampf.png'; if (-not (Test-Path $f)) { continue }
  $name = $dir.Name.ToLower(); if ($name -eq 'lehrmeister-eldric') { $name = 'eldric' }
  $b = New-Object System.Drawing.Bitmap $f
  $st = 0; $px = [Prep]::Load($b, [ref]$st)
  $fs = $b.Height; $n = [int]($b.Width / $fs)
  for ($i = 0; $i -lt $n; $i++) { [void][Prep]::FixGaps($px, $st, $i*$fs, 0, $fs, $fs) }
  $minX=9999; $minY=9999; $maxX=-1; $maxY=-1
  for ($i=0; $i -lt $n; $i++) { $bb = [Prep]::BBox($px, $st, $i*$fs, 0, $fs, $fs); if ($bb[2] -ge 0) { $minX=[Math]::Min($minX,$bb[0]); $minY=[Math]::Min($minY,$bb[1]); $maxX=[Math]::Max($maxX,$bb[2]); $maxY=[Math]::Max($maxY,$bb[3]) } }
  $minX=[Math]::Max(0,$minX-1); $minY=[Math]::Max(0,$minY-1); $maxX=[Math]::Min($fs-1,$maxX+1); $maxY=[Math]::Min($fs-1,$maxY+1)
  $f0 = [Prep]::BBox($px, $st, 0, 0, $fs, $fs)
  $bw = $maxX-$minX+1; $bh = $maxY-$minY+1
  $ax = [Math]::Round(($f0[0] + $f0[2]) / 2 - $minX + 0.5, 1); $ay = $f0[3] - $minY + 1; $bodyH = $f0[3] - $f0[1] + 1
  $bmp = [Prep]::ToBitmap($px, $st, $b.Width, $b.Height); $b.Dispose()
  $o = New-Object System.Drawing.Bitmap ($bw*$n), $bh
  $g = [System.Drawing.Graphics]::FromImage($o); $g.InterpolationMode = 'NearestNeighbor'; $g.PixelOffsetMode = 'Half'
  for ($i=0; $i -lt $n; $i++) { $g.DrawImage($bmp, (New-Object System.Drawing.Rectangle ($i*$bw), 0, $bw, $bh), ($i*$fs+$minX), $minY, $bw, $bh, 'Pixel') }
  $g.Dispose(); $bmp.Dispose()
  $o.Save((Join-Path $Dst "$name.png"), [System.Drawing.Imaging.ImageFormat]::Png); $o.Dispose()
  $j = $json.($dir.Name); $durs = '105, 85, 95, 100, 45, 60, 85, 110'; $act = 4
  if ($j) { $durs = ($j.dauer_ms -join ', '); $act = $j.aktion_frame_zero_based }
  $metaParts += "  $name`: { w: $bw, h: $bh, frames: $n, ax: $ax, ay: $ay, bodyH: $bodyH, durs: [$durs], action: $act },"
}
$js = "// Automatisch erzeugt von tools/prep-kampf.ps1 (Kampf-Animationen in assets/kampf/)`n'use strict';`nconst KAMPF_META = {`n" + ($metaParts -join "`n") + "`n};`n"
[System.IO.File]::WriteAllText($Meta, $js, (New-Object System.Text.UTF8Encoding $false))
"fertig: $($metaParts.Count) Kampf-Animationen"
