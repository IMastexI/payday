@echo off
setlocal
rem Builds a signed Android APK. Override JAVA_HOME / ANDROID_HOME if your
rem toolchain lives somewhere else.
if not defined JAVA_HOME set "JAVA_HOME=%LOCALAPPDATA%\PaydayToolchain\jdk21\jdk-21.0.13.1+2"
if not defined ANDROID_HOME set "ANDROID_HOME=%LOCALAPPDATA%\PaydayToolchain\android-sdk"
set "ANDROID_SDK_ROOT=%ANDROID_HOME%"
set "PATH=%JAVA_HOME%\bin;%PATH%"

set "TASK=assembleRelease"
if not "%~1"=="" set "TASK=%*"

set "VERSION=1.0.0"
for /f "tokens=2 delims= " %%v in ('findstr /c:"versionName" "%~dp0app\build.gradle" 2^>nul') do set "VERSION=%%~v"

call "%~dp0gradlew.bat" %TASK% -I "%~dp0payday-mirror.init.gradle"
if errorlevel 1 exit /b %errorlevel%

if exist "%~dp0app\build\outputs\apk\release\app-release.apk" (
  copy /Y "%~dp0app\build\outputs\apk\release\app-release.apk" "%~dp0..\release\Payday-Android-%VERSION%.apk" >nul
  echo APK copied to release\Payday-Android-%VERSION%.apk
)
if exist "%~dp0app\build\outputs\apk\debug\app-debug.apk" (
  copy /Y "%~dp0app\build\outputs\apk\debug\app-debug.apk" "%~dp0..\release\Payday-Android-%VERSION%-debug.apk" >nul
)
if exist "%~dp0app\build\outputs\bundle\release\app-release.aab" (
  copy /Y "%~dp0app\build\outputs\bundle\release\app-release.aab" "%~dp0..\release\Payday-Android-%VERSION%.aab" >nul
  echo AAB copied to release\Payday-Android-%VERSION%.aab
)
