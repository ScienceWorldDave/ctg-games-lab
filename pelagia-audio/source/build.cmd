@echo off
setlocal
cd /d "%~dp0"
zig cc -target x86_64-windows-gnu -O2 -c decode.c -o dec.obj || exit /b 1
zig c++ -target x86_64-windows-gnu -O2 -fno-exceptions -fno-rtti -nostdlib++ -s main.cpp app.rc dec.obj -luser32 -lgdi32 -lcomctl32 -lws2_32 -lole32 -ladvapi32 -luuid -lshell32 -Wl,--subsystem,windows -o ..\Pelagia-Audio.exe
