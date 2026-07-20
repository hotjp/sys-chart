@echo off
REM start.bat — Windows 一键启动中台业务全景预览
REM 双击即可，会自动启动浏览器

chcp 65001 >nul
cd /d "%~dp0"
node serve.mjs
pause
