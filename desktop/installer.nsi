Unicode true
!include "MUI2.nsh"
!include "x64.nsh"
Name "CHESS ACADEMY"
OutFile "${OUTPUT}"
InstallDir "$LOCALAPPDATA\Programs\ChessAcademy"
RequestExecutionLevel user
CRCCheck force
SetCompressor zlib
VIProductVersion "0.3.0.0"
VIAddVersionKey "ProductName" "Chess Academy"
VIAddVersionKey "FileVersion" "0.3.0"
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
 WriteUninstaller "$INSTDIR\Uninstall.exe"
 CreateShortcut "$SMPROGRAMS\Chess Academy.lnk" "$INSTDIR\ChessAcademy.exe"
 CreateShortcut "$DESKTOP\Chess Academy.lnk" "$INSTDIR\ChessAcademy.exe"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ChessAcademy" "DisplayName" "Chess Academy"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ChessAcademy" "DisplayVersion" "0.3.0"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ChessAcademy" "UninstallString" '"$INSTDIR\Uninstall.exe"'
SectionEnd
Section "Uninstall"
 SetShellVarContext current
 Delete "$DESKTOP\Chess Academy.lnk"
 Delete "$SMPROGRAMS\Chess Academy.lnk"
 DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\ChessAcademy"
 !include "${REMOVE_LIST}"
 Delete "$INSTDIR\Uninstall.exe"
 RMDir "$INSTDIR"
SectionEnd
