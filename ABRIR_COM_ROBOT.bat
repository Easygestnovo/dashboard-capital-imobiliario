@echo off
cd /d "%~dp0"
python -B robot_prospeccao_local.py
if errorlevel 1 pause
