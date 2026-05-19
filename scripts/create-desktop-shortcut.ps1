$root = Split-Path -Parent $PSScriptRoot
$desktop = [Environment]::GetFolderPath("Desktop")
$shortcutPath = Join-Path $desktop "AI Desk Bots.lnk"
$targetPath = Join-Path $root "node_modules\electron\dist\electron.exe"

$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($shortcutPath)
$shortcut.TargetPath = $targetPath
$shortcut.Arguments = "."
$shortcut.WorkingDirectory = $root
$shortcut.Description = "AI Desk Bots 실행"
$shortcut.WindowStyle = 7
$shortcut.Save()

Write-Host "Created $shortcutPath"
