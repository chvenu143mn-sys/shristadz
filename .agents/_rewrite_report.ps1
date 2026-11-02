$content = Get-Content 'C:\Users/venug/OneDrive/Desktop/SHRISTY/.agents/agent-skill-run-report.md' -Encoding UTF8 -Raw
# Find the last line of the original content (before our corrupted append)
# The original content ended with the SplashScreen row 8
$marker = '| 1. In `feednext.css`, change `@keyframes fn-pop` `40%` from `transform: scale(1.28)` `'
$idx = $content.LastIndexOf('| 1. In `feednext.css`')
if ($idx -lt 0) {
    $idx = $content.IndexOf('| 1. In `feednext.css`')
}
Write-Output "Marker found at: $idx"
# Find the end of that line
$eol = $content.IndexOf("`r`n", $idx)
if ($eol -lt 0) { $eol = $content.IndexOf("`n", $idx) }
Write-Output "EOL at: $eol"
# Get original content up to EOL
$original = $content.Substring(0, $eol + 2)
Write-Output "Original length: $($original.Length)"

# Read the append file
$append = Get-Content 'C:\Users/venug/OneDrive/Desktop/SHRISTY/.agents/_find-animation-append.md' -Encoding UTF8 -Raw
Write-Output "Append length: $($append.Length)"

$combined = $original + $append
[IO.File]::WriteAllText('C:\Users/venug/OneDrive/Desktop/SHRISTY/.agents/agent-skill-run-report.md', $combined, [System.Text.Encoding]::UTF8)
Write-Output "Done writing UTF-8"
Remove-Item 'C:\Users/venug/OneDrive/Desktop/SHRISTY/.agents/_find-animation-append.md'
Remove-Item 'C:\Users/venug/OneDrive/Desktop/SHRISTY/.agents/_check2.ps1'
Remove-Item 'C:\Users/venug/OneDrive/Desktop/SHRISTY/.agents/_check3.ps1'