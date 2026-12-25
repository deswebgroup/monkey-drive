!include "LogicLib.nsh"
!macro customInstall
  SetRegView 32
  ReadRegStr $0 HKLM "SOFTWARE\WinFsp" "InstallDir"
  SetRegView 64
  ${If} $0 == ""
    DetailPrint "Instalando controlador WinFsp incluido..."
    ExecWait '"$SYSDIR\msiexec.exe" /i "$INSTDIR\resources\vendor\winfsp.msi" /passive /norestart' $1
    ${If} $1 == 3010
      SetRebootFlag true
    ${ElseIf} $1 != 0
      MessageBox MB_ICONSTOP "WinFsp no se pudo instalar (código $1). Ejecuta el instalador con permisos de administrador."
      Abort
    ${EndIf}
  ${EndIf}
!macroend
