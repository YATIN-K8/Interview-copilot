# Roll back autosleep without changing disks, IP addresses or application data.
[CmdletBinding(SupportsShouldProcess)]
param([switch]$Apply, [string]$ProjectId = $env:ANTIFIRM_COMPUTE_PROJECT)
$ErrorActionPreference = 'Stop'
if ($ProjectId -cnotmatch '^[a-z][a-z0-9-]{4,28}[a-z0-9]$') { throw 'Specify -ProjectId or set ANTIFIRM_COMPUTE_PROJECT.' }
$project = $ProjectId
$zone = 'asia-south1-a'
$job = 'antifirm-idle'
$region = 'asia-south1'
$names = 'antifirm-judge','antifirm-meet-pilot'
function Invoke-AntifirmCloud {
  $value = & gcloud.cmd @args --project=$project --quiet
  if ($LASTEXITCODE) {throw 'Google Cloud operation failed'}
  return $value
}
if (!$Apply -or !$PSCmdlet.ShouldProcess($project,'Pause automatic shutdown and keep both VMs running')) {
  Write-Output 'Preview only. Use -Apply to pause antifirm-idle and start both VMs.'
  return
}
$jobs = Invoke-AntifirmCloud scheduler jobs list --location=$region "--format=value(name)"
if ($jobs -match '(^|/)antifirm-idle$') {
  $state = Invoke-AntifirmCloud scheduler jobs describe $job --location=$region "--format=value(state)"
  if ($state -eq 'ENABLED') {Invoke-AntifirmCloud scheduler jobs pause $job --location=$region}
  $state = Invoke-AntifirmCloud scheduler jobs describe $job --location=$region "--format=value(state)"
  if ($state -ne 'PAUSED') {throw "Shutdown schedule still active"}
} else {
  throw 'Cannot verify the shutdown schedule.'
}
# Allow a sweep accepted just before pause to finish.
$deadline = (Get-Date).AddMinutes(6)
$stable = 0
while ((Get-Date) -lt $deadline) {
  $allRunning = $true
  foreach ($name in $names) {
    $state = Invoke-AntifirmCloud compute instances describe $name --zone=$zone "--format=value(status)"
    Write-Output "$name $state"
    if ($state -eq 'TERMINATED') {Invoke-AntifirmCloud compute instances start $name --zone=$zone --async}
    if ($state -ne 'RUNNING') {$allRunning=$false}
  }
  if ($allRunning) {$stable++} else {$stable=0}
  if ($stable -ge 8) {Write-Output 'Always-on VM state verified. Check application readiness separately.'; return}
  Start-Sleep -Seconds 10
}
throw 'Always-on state not confirmed. Inspect both VMs.'
