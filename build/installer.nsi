; Finance Tracker installer (NSIS 3, Modern UI 2)
; Built by scripts/build-installer.js, which passes VERSION, SRC_DIR and OUT_FILE.
; Plain per-user install: no admin rights, no services, no drivers,
; nothing downloaded at install time. The app's own update check runs this
; installer with /S /RELAUNCH after the user presses Install now.

Unicode true
SetCompressor /SOLID lzma
ManifestDPIAware true
RequestExecutionLevel user

!ifndef VERSION
  !error "VERSION not defined"
!endif
!ifndef SRC_DIR
  !error "SRC_DIR not defined"
!endif
!ifndef OUT_FILE
  !error "OUT_FILE not defined"
!endif

!define APP_NAME "Finance Tracker"
!define APP_EXE "Finance Tracker.exe"
!define PUBLISHER "Finance Tracker"
!define UNINST_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\FinanceTracker"
!define UNINST_EXE "Uninstall ${APP_NAME}.exe"
!define SM_DIR "$SMPROGRAMS\${APP_NAME}"

Name "${APP_NAME}"
OutFile "${OUT_FILE}"
InstallDir "$LOCALAPPDATA\Programs\${APP_NAME}"
InstallDirRegKey HKCU "Software\${APP_NAME}" "InstallDir"
BrandingText "${APP_NAME} ${VERSION}"

VIProductVersion "${VERSION}.0"
VIAddVersionKey /LANG=1033 "ProductName" "${APP_NAME}"
VIAddVersionKey /LANG=1033 "CompanyName" "${PUBLISHER}"
VIAddVersionKey /LANG=1033 "LegalCopyright" "Copyright (c) 2026 ${PUBLISHER}"
VIAddVersionKey /LANG=1033 "FileDescription" "${APP_NAME} Setup"
VIAddVersionKey /LANG=1033 "FileVersion" "${VERSION}"
VIAddVersionKey /LANG=1033 "ProductVersion" "${VERSION}"
VIAddVersionKey /LANG=1033 "OriginalFilename" "Finance-Tracker-Setup-${VERSION}.exe"

!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "FileFunc.nsh"

!define MUI_ICON "icon.ico"
!define MUI_UNICON "icon.ico"
!define MUI_WELCOMEFINISHPAGE_BITMAP "sidebar.bmp"
!define MUI_UNWELCOMEFINISHPAGE_BITMAP "sidebar.bmp"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "Install ${APP_NAME}"
!define MUI_WELCOMEPAGE_TEXT "This installs ${APP_NAME} ${VERSION} for your Windows account only. It needs no administrator rights.$\r$\n$\r$\nYour entries are kept on this computer, encrypted and opened by your Windows sign-in.$\r$\n$\r$\nClick Next to continue."
!define MUI_FINISHPAGE_RUN "$INSTDIR\${APP_EXE}"
!define MUI_FINISHPAGE_RUN_TEXT "Open ${APP_NAME} now"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH

!define MUI_UNCONFIRMPAGE_TEXT_TOP "This removes ${APP_NAME} from this computer. You will be asked next whether to keep your tracker data."
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!define MUI_UNFINISHPAGE_NOAUTOCLOSE
!insertmacro MUI_UNPAGE_FINISH

!insertmacro MUI_LANGUAGE "English"

; Finance Tracker must be closed, or its files are locked. Opening the
; program file for writing fails while it runs, so try that and ask.
!macro WAIT_CLOSED UN
Function ${UN}WaitClosed
  IfFileExists "$INSTDIR\${APP_EXE}" 0 done
  StrCpy $1 0
  retry:
    ClearErrors
    FileOpen $0 "$INSTDIR\${APP_EXE}" a
    IfErrors busy
    FileClose $0
    Goto done
  busy:
    ; An update started from the app runs silently while the app is closing: wait up to 30 s.
    IfSilent 0 ask
    IntOp $1 $1 + 1
    IntCmp $1 60 ask 0 ask
    Sleep 500
    Goto retry
  ask:
    MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "${APP_NAME} is still open. Close it (and any ${APP_NAME} window in the system tray), then click Retry." /SD IDCANCEL IDRETRY retry
    Abort
  done:
FunctionEnd
!macroend
!insertmacro WAIT_CLOSED ""
!insertmacro WAIT_CLOSED "un."

Section "Install"
  Call WaitClosed
  SetOutPath "$INSTDIR"
  ; Remove files of an older version first, so nothing stale is left behind.
  RMDir /r "$INSTDIR\resources"
  RMDir /r "$INSTDIR\locales"
  File /r "${SRC_DIR}\*.*"

  WriteUninstaller "$INSTDIR\${UNINST_EXE}"

  ; Start menu folder with the app and its uninstaller. Versions before
  ; 1.3.0 put a single shortcut straight in Programs; remove it.
  Delete "$SMPROGRAMS\${APP_NAME}.lnk"
  CreateDirectory "${SM_DIR}"
  CreateShortCut "${SM_DIR}\${APP_NAME}.lnk" "$INSTDIR\${APP_EXE}" "" "$INSTDIR\${APP_EXE}" 0
  CreateShortCut "${SM_DIR}\Uninstall ${APP_NAME}.lnk" "$INSTDIR\${UNINST_EXE}" "" "$INSTDIR\${UNINST_EXE}" 0
  ; A silent update leaves the desktop as it is, in case the shortcut was removed on purpose.
  IfSilent +2
  CreateShortCut "$DESKTOP\${APP_NAME}.lnk" "$INSTDIR\${APP_EXE}" "" "$INSTDIR\${APP_EXE}" 0

  WriteRegStr HKCU "Software\${APP_NAME}" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayName" "${APP_NAME}"
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINST_KEY}" "Publisher" "${PUBLISHER}"
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayIcon" "$INSTDIR\${APP_EXE}"
  WriteRegStr HKCU "${UNINST_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINST_KEY}" "UninstallString" '"$INSTDIR\${UNINST_EXE}"'
  WriteRegStr HKCU "${UNINST_KEY}" "QuietUninstallString" '"$INSTDIR\${UNINST_EXE}" /S'
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  IntFmt $0 "0x%08X" $0
  WriteRegDWORD HKCU "${UNINST_KEY}" "EstimatedSize" "$0"
  WriteRegDWORD HKCU "${UNINST_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINST_KEY}" "NoRepair" 1

  ; Started by the app's update: open Finance Tracker again when done.
  ${GetParameters} $R0
  ClearErrors
  ${GetOptions} $R0 "/RELAUNCH" $R1
  IfErrors +2
    Exec '"$INSTDIR\${APP_EXE}"'
SectionEnd

Section "Uninstall"
  Call un.WaitClosed

  Delete "${SM_DIR}\${APP_NAME}.lnk"
  Delete "${SM_DIR}\Uninstall ${APP_NAME}.lnk"
  RMDir "${SM_DIR}"
  Delete "$SMPROGRAMS\${APP_NAME}.lnk"
  Delete "$DESKTOP\${APP_NAME}.lnk"
  RMDir /r "$INSTDIR"

  ; The encrypted tracker and settings live in %APPDATA%\Finance Tracker.
  ; Keeping them is the default (No is the default button, and a silent
  ; uninstall keeps them). A backup and Excel copy in a folder the user
  ; chose are never touched.
  IfSilent keep
  MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "Also delete your ${APP_NAME} data from this computer?$\r$\n$\r$\nNo (recommended): your accounts stay here, and they open again with your Windows sign-in if you reinstall ${APP_NAME}.$\r$\n$\r$\nYes: your accounts and entries on this computer are deleted for good. To get them back you would need a backup file from your backup folder and the recovery key you saved when you set up the account.$\r$\n$\r$\nYour backup folder and Excel copy are not touched either way." /SD IDNO IDNO keep
    RMDir /r "$APPDATA\${APP_NAME}"
    DetailPrint "Deleted your ${APP_NAME} data from this computer."
    Goto regs
  keep:
    DetailPrint "Kept your ${APP_NAME} data in $APPDATA\${APP_NAME}."
  regs:

  DeleteRegKey HKCU "${UNINST_KEY}"
  DeleteRegKey HKCU "Software\${APP_NAME}"
SectionEnd
