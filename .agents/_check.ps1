$content = Get-Content 'C:\Users/venug/OneDrive/Desktop/SHRISTY/.agents/agent-skill-run-report.md' -Raw
Write-Host "Length: $($content.Length)"
$bad = [char]0xFFFD
$count = ($content.ToCharArray() | Where-Object { $_ -eq $bad } | Measure-Object).Count
Write-Host "Replacement chars: $count"