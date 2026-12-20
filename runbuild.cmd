@echo off
cd /d %~dp0
set LOG=%~dp0build-full.log
echo BUILD_START %DATE% %TIME% > %LOG%
call npm install >> %LOG% 2>&1
echo NPM_INSTALL_EXIT=%ERRORLEVEL% >> %LOG%
node node_modules\electron\install.js >> %LOG% 2>&1
echo ELECTRON_INSTALL_EXIT=%ERRORLEVEL% >> %LOG%
node --check main.js >> %LOG% 2>&1
echo CHECK_MAIN_EXIT=%ERRORLEVEL% >> %LOG%
node --check preload.js >> %LOG% 2>&1
echo CHECK_PRELOAD_EXIT=%ERRORLEVEL% >> %LOG%
call npm run bundle >> %LOG% 2>&1
echo BUNDLE_EXIT=%ERRORLEVEL% >> %LOG%
call npx electron-builder --win portable >> %LOG% 2>&1
echo BUILDER_EXIT=%ERRORLEVEL% >> %LOG%
dir dist\Merument-portable.exe >> %LOG% 2>&1
echo BUILD_END %DATE% %TIME% >> %LOG%
