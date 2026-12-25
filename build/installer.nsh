!include "LogicLib.nsh"
!macro customInstall
 SetRegView 32
 ReadRegStr $0 HKLM "SOFTWARE\WinFsp" "InstallDir"
 SetRegView 64
 ${If} $0 == ""
   MessageBox MB_OKCANCEL|MB_ICONINFORMATION "Monkey Drive necesita WinFsp, un controlador de archivos de terceros. Se descargara desde su repositorio oficial y Windows solicitara permisos. Pulsa Aceptar para continuar." IDOK +2
   Abort
   InitPluginsDir
   File /oname=$PLUGINSDIR\winfsp-setup.ps1 "${BUILD_RESOURCES_DIR}\winfsp-setup.ps1"
   ExecWait '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$PLUGINSDIR\winfsp-setup.ps1"' $1
   ${If} $1 == 3010
     SetRebootFlag true
   ${ElseIf} $1 != 0
     MessageBox MB_ICONSTOP "No se pudo preparar WinFsp (codigo $1). Comprueba Internet y permisos e inicia el instalador nuevamente."
     Abort
   ${EndIf}
 ${EndIf}
!macroend
