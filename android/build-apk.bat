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

call "%~dp0gradlew.bat" %TASK% -I "%~dp0payday-mirror.init.gradle"
if errorlevel 1 exit /b %errorlevel%

if exist "%~dp0app\build\outputs\apk\release\app-release.apk" (
  copy /Y "%~dp0app\build\outputs\apk\release\app-release.apk" "%~dp0..\release\Payday-Android-1.0.0.apk" >nul
  echo APK copied to release\Payday-Android-1.0.0.apk
)
if exist "%~dp0app\build\outputs\apk\debug\app-debug.apk" (
  copy /Y "%~dp0app\build\outputs\apk\debug\app-debug.apk" "%~dp0..\release\Payday-Android-1.0.0-debug.apk" >nul
)
if exist "%~dp0app\build\outputs\bundle\release\app-release.aab" (
  copy /Y "%~dp0app\build\outputs\bundle\release\app-release.aab" "%~dp0..\release\Payday-Android-1.0.0.aab" >nul
  echo AAB copied to release\Payday-Android-1.0.0.aab
)
