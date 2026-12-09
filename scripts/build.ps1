$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$outDir = Join-Path $root 'backend\out'
$srcDir = Join-Path $root 'backend\src'
$testDir = Join-Path $root 'backend\test'

if (Test-Path $outDir) {
  Remove-Item -Recurse -Force $outDir
}
New-Item -ItemType Directory -Path $outDir | Out-Null

$javaFiles = @()
$javaFiles += Get-ChildItem -Path $srcDir -Filter *.java -Recurse | ForEach-Object { $_.FullName }
$javaFiles += Get-ChildItem -Path $testDir -Filter *.java -Recurse | ForEach-Object { $_.FullName }

& javac --release 17 -encoding UTF-8 -d $outDir $javaFiles
if ($LASTEXITCODE -ne 0) {
  exit $LASTEXITCODE
}

Write-Host "Build succeeded: $($javaFiles.Count) Java source files compiled to $outDir"
