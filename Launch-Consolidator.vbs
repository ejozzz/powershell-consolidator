Option Explicit

Dim shell, fso, rootDir, psCommand
Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")

rootDir = fso.GetParentFolderName(WScript.ScriptFullName)
psCommand = "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File """ & rootDir & "\scripts\run.ps1"""

shell.CurrentDirectory = rootDir
shell.Run psCommand, 0, False
