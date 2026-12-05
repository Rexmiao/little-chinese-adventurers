@echo off
setlocal DisableDelayedExpansion
chcp 65001 >nul
title Little Chinese Adventurers
pushd "%~dp0"
if errorlevel 1 goto folder_error

set "GAME_NODE_EXE="
for /f "delims=" %%N in ('"%SystemRoot%\System32\where.exe" node.exe 2^>nul') do if not defined GAME_NODE_EXE set "GAME_NODE_EXE=%%N"
if not defined GAME_NODE_EXE if exist "%ProgramFiles%\nodejs\node.exe" set "GAME_NODE_EXE=%ProgramFiles%\nodejs\node.exe"
if not defined GAME_NODE_EXE if exist "%ProgramW6432%\nodejs\node.exe" set "GAME_NODE_EXE=%ProgramW6432%\nodejs\node.exe"
if not defined GAME_NODE_EXE if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "GAME_NODE_EXE=%LOCALAPPDATA%\Programs\nodejs\node.exe"
if not defined GAME_NODE_EXE goto node_missing

echo Starting Little Chinese Adventurers...
echo Keep this window open while playing. Close it when you finish.
if /i "%~1"=="--no-open" goto run_without_browser
"%GAME_NODE_EXE%" "%~dp0server.mjs" --open
set "GAME_EXIT_CODE=%ERRORLEVEL%"
goto finished

:run_without_browser
"%GAME_NODE_EXE%" "%~dp0server.mjs"
set "GAME_EXIT_CODE=%ERRORLEVEL%"

:finished
popd
if "%GAME_EXIT_CODE%"=="0" exit /b 0
echo The game could not start. See the message above.
if /i not "%~1"=="--no-open" pause
exit /b %GAME_EXIT_CODE%

:node_missing
echo Node.js was not found. Install Node.js, then open this file again.
echo Or download the standalone Windows EXE from GitHub Releases:
echo https://github.com/Rexmiao/little-chinese-adventurers/releases/latest
popd
if /i not "%~1"=="--no-open" pause
exit /b 1

:folder_error
echo The game folder could not be opened. Please extract the whole ZIP first.
if /i not "%~1"=="--no-open" pause
exit /b 1
