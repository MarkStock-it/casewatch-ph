#!/bin/sh
# CaseWatch PH - open the local prototype in your default browser (Linux)
cd "$(dirname "$0")" || exit 1
if [ -f "CaseWatch-PH.html" ]; then
  xdg-open "CaseWatch-PH.html" >/dev/null 2>&1 &
else
  xdg-open "index.html" >/dev/null 2>&1 &
fi
