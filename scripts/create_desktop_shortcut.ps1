<#
.SYNOPSIS
  Creates a 'VEDA AI' shortcut on the current user's Windows Desktop pointing to Start_VEDA.bat.
#>
$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
$TargetBat = Join-Path $ProjectRoot "Start_VEDA.bat"
if (-not (Test-Path $TargetBat)) {
    throw "Start_VEDA.bat not found at $TargetBat"
}

$DesktopPath = [Environment]::GetFolderPath("Desktop")
$ShortcutPath = Join-Path $DesktopPath "VEDA AI.lnk"

$WshShell = New-Object -ComObject WScript.Shell
$Shortcut = $WshShell.CreateShortcut($ShortcutPath)
$Shortcut.TargetPath = $TargetBat
$Shortcut.WorkingDirectory = $ProjectRoot
$Shortcut.Description = "Launch VEDA AI offline healthcare knowledge assistant"
$Shortcut.Save()

Write-Host "[OK] Desktop shortcut created: $ShortcutPath" -ForegroundColor Green
