@echo off
rem CaseWatch PH - open the local prototype in your default browser
cd /d "%~dp0"
if exist "CaseWatch-PH.html" (
  start "" "CaseWatch-PH.html"
) else (
  start "" "index.html"
)
