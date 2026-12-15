$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
docker desktop start
if ($LASTEXITCODE -ne 0) { throw 'Start Docker Desktop first.' }
node setup.cjs
if ($LASTEXITCODE -ne 0) { throw 'Demo setup failed.' }
if (!(Test-Path 'native/node_modules/node-linux-x64/bin/node') -or !(Test-Path 'native/jars/mockito-core.jar')) {
  Push-Location native
  try {
    npm.cmd ci --force --ignore-scripts --no-audit
    if ($LASTEXITCODE -ne 0) { throw 'Native dependencies unavailable.' }
    node setup.mjs
    if ($LASTEXITCODE -ne 0) { throw 'Java dependencies unavailable.' }
  } finally { Pop-Location }
}
docker compose up -d --build
if ($LASTEXITCODE -ne 0) { throw 'Judge0 startup failed.' }
$url = 'http://127.0.0.1:4178/'
if (!(Get-NetTCPConnection -LocalPort 4178 -State Listen -ErrorAction SilentlyContinue)) {
  Start-Process -FilePath 'node.exe' -ArgumentList 'server.mjs' -WorkingDirectory $PSScriptRoot -WindowStyle Hidden
}
for ($i=0; $i -lt 45; $i++) {
  try {
    $page = Invoke-WebRequest $url -UseBasicParsing -TimeoutSec 2
    $token = ((Get-Content judge0.conf | Where-Object { $_ -match '^AUTHN_TOKEN=' }) -split '=')[1]
    $info = Invoke-RestMethod 'http://127.0.0.1:23581/about' -Headers @{'X-Auth-Token'=$token} -TimeoutSec 2
    if ($page.Content -match 'Coding practice' -and $info) { Start-Process $url; return }
  } catch { Start-Sleep -Seconds 1 }
}
throw 'Demo not ready. Check docker compose ps and the local ports.'
