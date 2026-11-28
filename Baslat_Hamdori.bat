@echo off
cd /d "%~dp0"

if exist "dist\win-unpacked\Hamdori.exe" (
    start "" "%~dp0dist\win-unpacked\Hamdori.exe"
    exit /b 0
)

if exist "Hamdori.exe" (
    start "" "%~dp0Hamdori.exe"
    exit /b 0
)

if not exist "node_modules\electron\dist\electron.exe" (
    echo Ilk kurulum yapiliyor (npm install)...
    call npm install
)

if exist "node_modules\electron\dist\electron.exe" (
    start "" "%~dp0node_modules\electron\dist\electron.exe" "%~dp0."
) else (
    npm start
)
exit /b 0
