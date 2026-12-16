@echo off
cd /d "%~dp0"
echo Pull the latest published CTG Games Lab files between shows.
node --use-system-ca tools/pull-games.mjs
pause
