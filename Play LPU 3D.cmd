@echo off
setlocal
set "edge=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not exist "%edge%" set "edge=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
if exist "%edge%" (
  start "" "%edge%" "%~dp0Play LPU.html"
) else (
  start "" "%~dp0Play LPU.html"
)
