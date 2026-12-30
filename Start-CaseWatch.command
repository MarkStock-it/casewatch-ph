#!/bin/bash
# CaseWatch PH - open the local prototype in your default browser (macOS)
cd "$(dirname "$0")" || exit 1
if [ -f "CaseWatch-PH.html" ]; then
  open "CaseWatch-PH.html"
else
  open "index.html"
fi
