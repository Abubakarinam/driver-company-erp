@echo off
cd /d "%~dp0"
echo Drag the folder of one day (for example local-data\backups\2026-12-31) into this window and press Enter.
set /p FOLDER="> "
call "%~dp0start-windows.bat" --restore %FOLDER%
