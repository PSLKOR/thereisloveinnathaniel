@echo off
cd /d "%~dp0"
echo Chant Web Server (http://localhost:8080) 를 시작합니다...
start "" http://localhost:8080
C:\flutter\bin\cache\dart-sdk\bin\dart.exe run tool/serve_web.dart 8080
