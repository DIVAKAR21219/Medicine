$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$androidDir = Join-Path $root 'android'

$adbCmd = Get-Command adb -ErrorAction SilentlyContinue
if (-not $adbCmd) {
  $defaultAdb = Join-Path $env:LOCALAPPDATA 'Android\Sdk\platform-tools\adb.exe'
  if (Test-Path $defaultAdb) {
    $adbPath = $defaultAdb
  } else {
    throw 'ADB not found. Install Android Studio / Android SDK Platform-Tools and enable USB Debugging on your phone.'
  }
} else {
  $adbPath = $adbCmd.Source
}

Write-Host 'Checking connected USB debugging devices...'
$devicesOut = & $adbPath devices
$devicesOut | ForEach-Object { Write-Host $_ }
$onlineDevices = $devicesOut | Select-String -Pattern '\tdevice$'
if (-not $onlineDevices) {
  throw 'No authorized Android USB device detected. Connect your phone via USB, enable USB Debugging, and tap Allow on your phone.'
}

Write-Host 'Building standalone Android debug APK...'

$gradlew = Join-Path $androidDir 'gradlew.bat'
$gradleCmd = Get-Command gradle -ErrorAction SilentlyContinue
Push-Location $androidDir
try {
  if (Test-Path $gradlew) {
    & $gradlew assembleDebug
  } elseif ($gradleCmd) {
    & $gradleCmd.Source assembleDebug
  } else {
    throw 'Neither gradlew.bat nor gradle found. Open the android/ folder in Android Studio once to build & run via USB Debugging.'
  }
} finally {
  Pop-Location
}

$apkPath = Join-Path $androidDir 'app\build\outputs\apk\debug\app-debug.apk'
if (-not (Test-Path $apkPath)) {
  throw "APK not found at $apkPath"
}

Write-Host "Installing $apkPath onto connected Android device..."
& $adbPath install -r $apkPath
& $adbPath shell am start -n com.smartmed.app/.MainActivity
Write-Host 'Android app launched over USB debugging!'
