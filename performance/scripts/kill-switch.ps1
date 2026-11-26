# EMERGENCY STOP — terminates all load generators and the local test app.
# Usage: powershell -ExecutionPolicy Bypass -File performance/scripts/kill-switch.ps1
Write-Host "[kill-switch] stopping k6 load generators..."
Get-Process k6 -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue

Write-Host "[kill-switch] stopping local test app on :3000..."
$p = Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue |
     Select-Object -First 1 -ExpandProperty OwningProcess
if ($p) { Stop-Process -Id $p -Force -ErrorAction SilentlyContinue; "stopped PID $p" }

Write-Host "[kill-switch] stopping local test admin on :3001..."
$p = Get-NetTCPConnection -LocalPort 3001 -State Listen -ErrorAction SilentlyContinue |
     Select-Object -First 1 -ExpandProperty OwningProcess
if ($p) { Stop-Process -Id $p -Force -ErrorAction SilentlyContinue; "stopped PID $p" }

Write-Host "[kill-switch] DONE. Supabase stack left running (use cleanup.ps1 to stop it)."
