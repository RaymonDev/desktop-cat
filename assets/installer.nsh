; Always for the current user: no "who is this for?" page and no admin prompt.
!macro customInstallMode
  StrCpy $isForceCurrentInstall "1"
!macroend

; If you had asked for the cats to come when the computer starts, that goes with them,
; and so does what the window keeps to open quickly. An update leaves both.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Desktop Cat"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "Desktop Cat"
    RMDir /r "$LOCALAPPDATA\Desktop Cat\WebView"
    RMDir "$LOCALAPPDATA\Desktop Cat"
  ${endIf}
!macroend
