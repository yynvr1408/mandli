param(
  [string]$ApiBaseUrl = "https://mandli-api.onrender.com",
  [string]$CommitMessage = "",
  [switch]$Push
)

$ErrorActionPreference = "Stop"

$machinePath = [Environment]::GetEnvironmentVariable("Path", "Machine")
$userPath = [Environment]::GetEnvironmentVariable("Path", "User")
$env:Path = "$userPath;$machinePath"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$MobileRoot = Resolve-Path (Join-Path $ScriptDir "..")
$RepoRoot = Resolve-Path (Join-Path $MobileRoot "..")

Write-Host "==> 1. Deleting all old local *.apk files inside mobile-app..."
Get-ChildItem -Path $MobileRoot -Filter "*.apk" -Recurse -ErrorAction SilentlyContinue | ForEach-Object {
  Write-Host "    Removing old local APK: $($_.FullName)"
  Remove-Item -Force $_.FullName
}

Write-Host "==> 2. Syncing 23-language i18n JSON packs..."
node (Join-Path $ScriptDir "export_i18n_json.mjs")

Push-Location $MobileRoot
try {
  Write-Host "==> 3. Running flutter pub get, analyze & test..."
  flutter pub get
  if ($LASTEXITCODE -ne 0) { throw "flutter pub get failed" }

  flutter analyze
  if ($LASTEXITCODE -ne 0) { throw "flutter analyze failed" }

  flutter test
  if ($LASTEXITCODE -ne 0) { throw "flutter test failed" }

  Write-Host "==> 4. Building fresh Android Release APK ($ApiBaseUrl)..."
  flutter build apk --release "--dart-define=API_BASE_URL=$ApiBaseUrl"
  if ($LASTEXITCODE -ne 0) { throw "flutter build apk failed (ensure Android SDK is installed in Android Studio)" }

  $BuiltApk = Join-Path $MobileRoot "build\app\outputs\flutter-apk\app-release.apk"
  $ReleaseDir = Join-Path $MobileRoot "releases"
  New-Item -ItemType Directory -Force -Path $ReleaseDir | Out-Null
  $LatestApk = Join-Path $ReleaseDir "mandli-mobile-latest.apk"
  Copy-Item -Force $BuiltApk $LatestApk
  Write-Host "==> Replaced local APK cleanly: $LatestApk"
} finally {
  Pop-Location
}

if ($Push) {
  Push-Location $RepoRoot
  try {
    Write-Host "==> 5. Committing and pushing mobile-app changes to origin/main..."
    git add mobile-app .github/workflows/build-android-apk.yml
    $msg = if ($CommitMessage) { $CommitMessage } else { "Update Mandli Flutter mobile app" }
    git commit -m $msg
    git push origin main

    if (Get-Command gh -ErrorAction SilentlyContinue) {
      Write-Host "==> Replacing GitHub rolling release APK (mobile-latest)..."
      gh release delete mobile-latest --cleanup-tag --yes 2>$null
      gh release create mobile-latest (Join-Path $MobileRoot "releases\mandli-mobile-latest.apk") `
        --title "Mandli Android APK (Latest)" `
        --notes "Local clean release build pushed on $(Get-Date -Format 'yyyy-MM-dd HH:mm')."
    }
  } finally {
    Pop-Location
  }
}
