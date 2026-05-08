$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $here
& "C:\Users\moksh\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe" "nesting_server.py" 2>&1
