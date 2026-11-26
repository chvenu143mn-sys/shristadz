# Post-test cleanup: stop generators, local apps, and the isolated Supabase stack.
# Does NOT touch production or the synthetic data until explicitly re-seeded.
powershell -ExecutionPolicy Bypass -File performance/scripts/kill-switch.ps1
Write-Host "[cleanup] stopping isolated Supabase stack..."
supabase stop
Write-Host "[cleanup] done. Production untouched."
