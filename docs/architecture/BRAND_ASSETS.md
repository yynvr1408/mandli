# Brand assets

`assets/branding/mandli-store-icon.png` is the canonical artwork supplied for Mandli. Web and mobile UI headers use a 512-pixel derivative, while their favicon, PWA, Android launcher, and iOS App Store icon files are generated at the sizes required by each platform.

To regenerate the derivatives after replacing the canonical artwork, run this PowerShell script from the repository root:

```powershell
./mobile-app/scripts/generate_brand_assets.ps1
```

The script updates the React web assets, Flutter web/PWA assets, Android density launcher icons, and every PNG referenced by the iOS AppIcon asset catalog. Keep the canonical file square and opaque so it remains valid as a store listing icon.
