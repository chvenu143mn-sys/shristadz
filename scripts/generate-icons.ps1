param()

Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $PSScriptRoot
$outDir = Join-Path $root "public"

$black = [System.Drawing.Color]::FromArgb(255, 0, 0, 0)
$white = [System.Drawing.Color]::FromArgb(255, 255, 255, 255)
$orange = [System.Drawing.Color]::FromArgb(255, 255, 106, 0)

function New-BrandIcon {
  param(
    [int]$Size,
    [double]$MarkScale,
    [string]$OutPath
  )
  $bmp = New-Object System.Drawing.Bitmap($Size, $Size)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
  $g.Clear($black)

  $fontSize = [float]($Size * $MarkScale)
  $font = New-Object System.Drawing.Font("Segoe UI", $fontSize, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
  $fmt = [System.Drawing.StringFormat]::GenericTypographic
  $fmt.FormatFlags = $fmt.FormatFlags -bor [System.Drawing.StringFormatFlags]::MeasureTrailingSpaces

  $wG = $g.MeasureString("G", $font, [System.Drawing.PointF]::Empty, $fmt).Width
  $wDot = $g.MeasureString(".", $font, [System.Drawing.PointF]::Empty, $fmt).Width
  $h = $g.MeasureString("G", $font, [System.Drawing.PointF]::Empty, $fmt).Height

  $totalW = $wG + $wDot
  $x = ($Size - $totalW) / 2
  $y = ($Size - $h) / 2

  $brushWhite = New-Object System.Drawing.SolidBrush($white)
  $brushOrange = New-Object System.Drawing.SolidBrush($orange)

  $g.DrawString("G", $font, $brushWhite, $x, $y, $fmt)
  $g.DrawString(".", $font, $brushOrange, ($x + $wG), $y, $fmt)

  $bmp.Save($OutPath, [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose(); $font.Dispose()
  $brushWhite.Dispose(); $brushOrange.Dispose()
  Write-Host "wrote $OutPath ($Size x $Size, mark $MarkScale)"
}

New-BrandIcon -Size 512 -MarkScale 0.42 -OutPath (Join-Path $outDir "icon-512.png")
New-BrandIcon -Size 192 -MarkScale 0.42 -OutPath (Join-Path $outDir "icon-192.png")
New-BrandIcon -Size 512 -MarkScale 0.30 -OutPath (Join-Path $outDir "icon-512-maskable.png")
New-BrandIcon -Size 192 -MarkScale 0.30 -OutPath (Join-Path $outDir "icon-192-maskable.png")
New-BrandIcon -Size 180 -MarkScale 0.42 -OutPath (Join-Path $outDir "apple-touch-icon.png")
