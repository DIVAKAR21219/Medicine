$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
& (Join-Path $PSScriptRoot 'build.ps1')
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$outDir = Join-Path $root 'backend\out'

Write-Host "Running unit and persistence tests..."
& java -cp $outDir com.smartmed.ReminderServiceTest
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "Running live HTTP integration test on port 18080..."
$tempDb = Join-Path ([System.IO.Path]::GetTempPath()) ("smartmed-e2e-" + [guid]::NewGuid().ToString() + ".json")
$env:SMARTMED_PORT = '18080'
$env:SMARTMED_DATA_FILE = $tempDb
$proc = Start-Process -FilePath 'java' -ArgumentList @('-cp', "`"$outDir`"", 'com.smartmed.Main') -WorkingDirectory $root -PassThru -NoNewWindow
try {
  $ready = $false
  for ($i = 0; $i -lt 20; $i++) {
    Start-Sleep -Milliseconds 250
    try {
      $health = Invoke-RestMethod -Uri 'http://127.0.0.1:18080/api/health' -Method Get
      if ($health.status -eq 'ok') { $ready = $true; break }
    } catch { }
  }
  if (-not $ready) {
    throw 'Server failed to respond to /api/health within timeout.'
  }

  $html = Invoke-WebRequest -Uri 'http://127.0.0.1:18080/' -UseBasicParsing
  if ($html.StatusCode -ne 200 -or $html.Content -notmatch 'Smart Medicine Reminder') {
    throw 'Frontend index.html failed smoke check.'
  }
  $css = Invoke-WebRequest -Uri 'http://127.0.0.1:18080/css/styles.css' -UseBasicParsing
  if ($css.StatusCode -ne 200) { throw 'Frontend styles.css failed smoke check.' }
  $js = Invoke-WebRequest -Uri 'http://127.0.0.1:18080/js/app.js' -UseBasicParsing
  if ($js.StatusCode -ne 200) { throw 'Frontend app.js failed smoke check.' }
  $audioJs = Invoke-WebRequest -Uri 'http://127.0.0.1:18080/js/audioAlerts.js' -UseBasicParsing
  if ($audioJs.StatusCode -ne 200) { throw 'Frontend audioAlerts.js failed smoke check.' }
  $faceJs = Invoke-WebRequest -Uri 'http://127.0.0.1:18080/js/faceRecognition.js' -UseBasicParsing
  if ($faceJs.StatusCode -ne 200) { throw 'Frontend faceRecognition.js failed smoke check.' }

  $faceBody = @{ label = 'E2E User'; descriptor = @(0.5, 0.5, 0.707); thumbnail = 'data:image/jpeg;base64,/9j/4AAQ' } | ConvertTo-Json
  $faceRes = Invoke-RestMethod -Uri 'http://127.0.0.1:18080/api/face-profile' -Method Post -ContentType 'application/json' -Body $faceBody
  if (-not $faceRes.enrolled) { throw 'POST /api/face-profile failed.' }

  $settingsBody = @{ caregiverName = 'Dr. Lee'; caregiverPhone = '+1 555 0100'; alarmSound = $true; voiceCallAlerts = $true; requireFaceForDose = $false } | ConvertTo-Json
  $settingsRes = Invoke-RestMethod -Uri 'http://127.0.0.1:18080/api/settings' -Method Put -ContentType 'application/json' -Body $settingsBody
  if ($settingsRes.caregiverName -ne 'Dr. Lee') { throw 'PUT /api/settings failed.' }

  $today = (Get-Date).ToString('yyyy-MM-dd')
  $createBody = @{
    name = 'IntegrationTestMed'
    dose = '1 tablet'
    category = 'Tablet'
    time = '09:30'
    startDate = $today
    endDate = ''
    notes = 'Automated E2E probe'
  } | ConvertTo-Json

  $created = Invoke-RestMethod -Uri 'http://127.0.0.1:18080/api/reminders' -Method Post -ContentType 'application/json' -Body $createBody
  if (-not $created.id) { throw 'POST /api/reminders did not return id.' }

  $updateBody = @{
    name = 'IntegrationTestMed'
    dose = '2 tablets'
    category = 'Capsule'
    time = '10:00'
    startDate = $today
    endDate = ''
    notes = 'Updated E2E probe'
  } | ConvertTo-Json
  $updated = Invoke-RestMethod -Uri "http://127.0.0.1:18080/api/reminders/$($created.id)" -Method Put -ContentType 'application/json' -Body $updateBody
  if ($updated.dose -ne '2 tablets') { throw 'PUT /api/reminders/{id} failed.' }

  $logBody = @{ status = 'taken'; date = $today } | ConvertTo-Json
  $logged = Invoke-RestMethod -Uri "http://127.0.0.1:18080/api/reminders/$($created.id)/log" -Method Post -ContentType 'application/json' -Body $logBody
  if ($logged.status -ne 'taken') { throw 'POST /api/reminders/{id}/log failed.' }

  $listRes = Invoke-RestMethod -Uri 'http://127.0.0.1:18080/api/reminders' -Method Get
  $matched = @($listRes.reminders | Where-Object { $_.id -eq $created.id })
  if ($matched.Count -ne 1) {
    throw "Created reminder missing from GET /api/reminders. Raw count=$($matched.Count)"
  }

  $statsRes = Invoke-RestMethod -Uri 'http://127.0.0.1:18080/api/stats' -Method Get
  if ($statsRes.takenToday -lt 1) { throw 'GET /api/stats failed.' }

  $delRes = Invoke-RestMethod -Uri "http://127.0.0.1:18080/api/reminders/$($created.id)" -Method Delete
  if (-not $delRes.deleted) { throw 'DELETE /api/reminders/{id} failed.' }

  Write-Host 'HTTP INTEGRATION TESTS PASSED (health, static UI/CSS/JS, POST, PUT, log, GET, stats, DELETE)'
} finally {
  if ($proc -and -not $proc.HasExited) {
    Stop-Process -Id $proc.Id -Force
  }
  Remove-Item $tempDb -ErrorAction SilentlyContinue
  Remove-Item Env:SMARTMED_PORT -ErrorAction SilentlyContinue
  Remove-Item Env:SMARTMED_DATA_FILE -ErrorAction SilentlyContinue
}
