Unicode true
!include "MUI2.nsh"
!include "x64.nsh"
Name "CHESS ACADEMY"
OutFile "${OUTPUT}"
InstallDir "$LOCALAPPDATA\Programs\ChessAcademy\app-${VERSION}"
RequestExecutionLevel user
CRCCheck force
SetCompressor zlib
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "Chess Academy"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "FileDescription" "Chess Academy offline installer (Windows x64)"
VIAddVersionKey "LegalCopyright" "CHESS ACADEMY contributors"
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Japanese"
Function .onInit
 ${IfNot} ${RunningX64}
  MessageBox MB_ICONSTOP "64-bit Windows is required."
  Abort
 ${EndIf}
FunctionEnd
Section
 SetShellVarContext current
 !ifdef PAYLOAD
  InitPluginsDir
  SetOutPath "$PLUGINSDIR"
  File /oname=7zr.exe "${EXTRACTOR}"
  SetCompress off
  File /oname=academy.7z "${PAYLOAD}"
  SetCompress auto
  DetailPrint "CHESS ACADEMY を展開しています…"
  nsExec::ExecToLog '"$PLUGINSDIR\7zr.exe" x "$PLUGINSDIR\academy.7z" "-o$INSTDIR" -aoa -y'
  Pop $0
  ${If} $0 != "0"
   MessageBox MB_ICONSTOP "インストールに失敗しました。アプリを閉じ、空き容量を確認して再実行してください。($0)" /SD IDOK
   SetErrorLevel 2
   Abort
  ${EndIf}
  SetOutPath "$INSTDIR"
 !else
  SetOutPath "$INSTDIR"
  File /r "${STAGE}/*"
 !endif
 IfErrors failed
 IfFileExists "$INSTDIR\ChessAcademy.exe" 0 failed
 IfFileExists "$INSTDIR\resources\app\updates.cjs" 0 failed
 IfFileExists "$INSTDIR\resources\app\dist\index.html" 0 failed
 WriteUninstaller "$INSTDIR\Uninstall.exe"
 IfErrors failed
 CreateShortcut "$SMPROGRAMS\Chess Academy.lnk" "$INSTDIR\ChessAcademy.exe"
 CreateShortcut "$DESKTOP\Chess Academy.lnk" "$INSTDIR\ChessAcademy.exe"
 IfErrors failed
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ChessAcademy" "DisplayName" "Chess Academy"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ChessAcademy" "DisplayVersion" "${VERSION}"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ChessAcademy" "UninstallString" '"$INSTDIR\Uninstall.exe"'
 Goto done
 failed:
 SetErrorLevel 2
 Abort
 done:
SectionEnd
Section "Uninstall"
 SetShellVarContext current
 ReadRegStr $0 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ChessAcademy" "DisplayVersion"
 StrCmp $0 "${VERSION}" 0 files
 Delete "$DESKTOP\Chess Academy.lnk"
 Delete "$SMPROGRAMS\Chess Academy.lnk"
 DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ChessAcademy"
 files:
 !include "${REMOVE_LIST}"
 Delete "$INSTDIR\Uninstall.exe"
 RMDir "$INSTDIR"
SectionEnd
