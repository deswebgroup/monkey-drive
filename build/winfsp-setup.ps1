param()
$ErrorActionPreference='Stop'
$ProgressPreference='SilentlyContinue'
$installed=Get-ItemProperty -Path 'HKLM:\SOFTWARE\WOW6432Node\WinFsp','HKLM:\SOFTWARE\WinFsp' -ErrorAction SilentlyContinue | Where-Object InstallDir | Select-Object -First 1
if ($installed) {exit 0}
$tmp=Join-Path ([IO.Path]::GetTempPath()) ('MonkeyDrive-'+[guid]::NewGuid()+'.msi')
try {
 Invoke-WebRequest 'https://github.com/winfsp/winfsp/releases/download/v2.2/winfsp-2.2.26323.msi' -OutFile $tmp
 if ((Get-FileHash $tmp -Algorithm SHA256).Hash.ToLowerInvariant() -ne '36ce01f9eedbbe6842b7fb4bedc79d7d4f71983e8aceb6877b46a07b331c7e19') {throw 'Hash WinFsp inválido'}
 if ((Get-AuthenticodeSignature $tmp).Status -ne 'Valid') {throw 'Firma WinFsp inválida'}
 $p=Start-Process -FilePath "$env:SystemRoot\System32\msiexec.exe" -ArgumentList @('/i',('"' + $tmp + '"'),'/passive','/norestart') -Verb RunAs -Wait -PassThru
 exit $p.ExitCode
} catch {Write-Error 'No fue posible instalar WinFsp desde su fuente oficial';exit 1} finally {Remove-Item $tmp -Force -ErrorAction SilentlyContinue}
