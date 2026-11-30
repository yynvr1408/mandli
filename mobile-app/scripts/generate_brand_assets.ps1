param(
  [string]$SourcePath = (Join-Path (Split-Path -Parent (Split-Path -Parent $PSScriptRoot)) 'assets/branding/mandli-store-icon.png')
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$repoRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$source = [System.Drawing.Image]::FromFile((Resolve-Path $SourcePath))

function Write-BrandIcon {
  param(
    [Parameter(Mandatory = $true)][string]$Path,
    [Parameter(Mandatory = $true)][int]$Size
  )

  $directory = Split-Path -Parent $Path
  New-Item -ItemType Directory -Force -Path $directory | Out-Null
  $bitmap = New-Object System.Drawing.Bitmap($Size, $Size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
  try {
    $graphics.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
    $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $graphics.DrawImage($source, 0, 0, $Size, $Size)
    $bitmap.Save($Path, [System.Drawing.Imaging.ImageFormat]::Png)
  } finally {
    $graphics.Dispose()
    $bitmap.Dispose()
  }
}

try {
  # Shared in-app wordmark assets and web/PWA icons.
  Write-BrandIcon (Join-Path $repoRoot 'frontend/public/mandli-store-icon.png') 512
  Write-BrandIcon (Join-Path $repoRoot 'frontend/public/favicon.png') 64
  Write-BrandIcon (Join-Path $repoRoot 'frontend/public/icon-192.png') 192
  Write-BrandIcon (Join-Path $repoRoot 'frontend/public/icon-512.png') 512
  Write-BrandIcon (Join-Path $repoRoot 'frontend/public/icon-maskable-192.png') 192
  Write-BrandIcon (Join-Path $repoRoot 'frontend/public/icon-maskable-512.png') 512

  Write-BrandIcon (Join-Path $repoRoot 'mobile-app/assets/branding/mandli-store-icon.png') 512
  Write-BrandIcon (Join-Path $repoRoot 'mobile-app/web/favicon.png') 64
  Write-BrandIcon (Join-Path $repoRoot 'mobile-app/web/icons/Icon-192.png') 192
  Write-BrandIcon (Join-Path $repoRoot 'mobile-app/web/icons/Icon-512.png') 512
  Write-BrandIcon (Join-Path $repoRoot 'mobile-app/web/icons/Icon-maskable-192.png') 192
  Write-BrandIcon (Join-Path $repoRoot 'mobile-app/web/icons/Icon-maskable-512.png') 512

  # Android launcher densities.
  $androidSizes = @{ 'mipmap-mdpi' = 48; 'mipmap-hdpi' = 72; 'mipmap-xhdpi' = 96; 'mipmap-xxhdpi' = 144; 'mipmap-xxxhdpi' = 192 }
  foreach ($density in $androidSizes.Keys) {
    Write-BrandIcon (Join-Path $repoRoot "mobile-app/android/app/src/main/res/$density/ic_launcher.png") $androidSizes[$density]
  }

  # iOS sizes are derived directly from the existing Xcode asset catalog metadata.
  $assetSet = Join-Path $repoRoot 'mobile-app/ios/Runner/Assets.xcassets/AppIcon.appiconset'
  $catalog = Get-Content (Join-Path $assetSet 'Contents.json') -Raw | ConvertFrom-Json
  foreach ($entry in $catalog.images) {
    if ($entry.filename) {
      $side = [double](($entry.size -split 'x')[0])
      $scale = [double]($entry.scale.TrimEnd('x'))
      $pixelSize = [int][math]::Round($side * $scale)
      Write-BrandIcon (Join-Path $assetSet $entry.filename) $pixelSize
    }
  }
} finally {
  $source.Dispose()
}

Write-Output 'Generated web, Flutter, Android, and iOS icon variants from the canonical Mandli artwork.'
