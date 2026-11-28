@echo off
setlocal
cd /d "%~dp0"
title Crear Papu-no-Filosophy.exe

where node >nul 2>&1
if errorlevel 1 (
    echo No se encontro Node.js.
    echo Instalalo desde https://nodejs.org ^(version LTS^) y vuelve a ejecutar este archivo.
    pause
    exit /b 1
)

echo [1/2] Instalando dependencias ^(solo la primera vez, puede tardar unos minutos^)...
call npm install
if errorlevel 1 goto error

echo [2/2] Creando el .exe...
call npm run dist
if errorlevel 1 goto error

echo.
echo Listo. Tu juego esta en: dist\Papu-no-Filosophy.exe
start "" "%~dp0dist"
pause
exit /b 0

:error
echo.
echo Algo fallo. Revisa los mensajes de arriba.
pause
exit /b 1
