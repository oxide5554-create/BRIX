@echo off
chcp 65001 >nul
title BRIX Cloudflare Launcher (TCP Mode)

echo [BRIX] Запуск Cloudflare туннелей (режим TCP)...
echo -----------------------------------------------

if not exist "cloudflared.exe" (
    echo ОШИБКА: cloudflared.exe не найден!
    pause
    exit /b
)

REM Порт 8780 - Меню (принудительный HTTP2/TCP)
start "TUNNEL-8780-MENU" cmd /k "chcp 65001 && cloudflared.exe tunnel --url http://localhost:8780 --protocol http2"
timeout /t 3 >nul

REM Порт 8788 - Игра (принудительный HTTP2/TCP)
start "TUNNEL-8788-GAME" cmd /k "chcp 65001 && cloudflared.exe tunnel --url http://localhost:8788 --protocol http2"
timeout /t 3 >nul

REM Порт 8789 - PVP (принудительный HTTP2/TCP)
start "TUNNEL-8789-PVP" cmd /k "chcp 65001 && cloudflared.exe tunnel --url http://localhost:8789 --protocol http2"

echo -----------------------------------------------
echo Туннели запущены в режиме TCP (стабильнее). Жди ссылки...
pause