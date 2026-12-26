# Monkey Drive: local signing, no passwords in Git or command history.
param([string]$Keystore="",[string]$Alias="",[string]$Apk="MonkeyDrive-release-unsigned.apk")
$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
if (-not (Test-Path -LiteralPath $Apk -PathType Leaf)) {throw "No se encuentra el APK sin firmar: $Apk"}
$inputApk=(Resolve-Path -LiteralPath $Apk).Path
if (Test-Path SHA256.txt) {
 $expected=Get-Content SHA256.txt | Where-Object {$_ -match '^[a-fA-F0-9]{64}\s+\*?MonkeyDrive-release-unsigned\.apk$'} | Select-Object -First 1
 if (!$expected -or (Get-FileHash -LiteralPath $inputApk -Algorithm SHA256).Hash -ne ($expected -split '\s+')[0]) {throw 'SHA256 no coincide con el paquete original'}
}
if (!$Keystore) {$Keystore=Read-Host 'Ruta a tu archivo .jks o .keystore existente'}
$Keystore=$Keystore.Trim('"')
if (!(Test-Path -LiteralPath $Keystore -PathType Leaf)) {throw 'No se encuentra el keystore. No se genera ni reemplaza ninguna clave.'}
$Keystore=(Resolve-Path -LiteralPath $Keystore).Path
if (!$Alias) {$Alias=Read-Host 'Alias de la clave de firma'}
if (!$Alias.Trim()) {throw 'Alias obligatorio'}
$sdk=@($env:ANDROID_HOME,$env:ANDROID_SDK_ROOT,(Join-Path $env:LOCALAPPDATA 'Android\Sdk')) | Where-Object {$_ -and (Test-Path (Join-Path $_ 'build-tools'))} | Select-Object -First 1
if (!$sdk) {throw 'SDK Android no encontrado. Configura ANDROID_HOME desde Android Studio.'}
$tools=Get-ChildItem (Join-Path $sdk 'build-tools') -Directory | Where-Object {$_.Name -match '^\d+\.\d+\.\d+$' -and [version]$_.Name -ge [version]'35.0.0' -and (Test-Path (Join-Path $_.FullName 'apksigner.bat')) -and (Test-Path (Join-Path $_.FullName 'zipalign.exe'))} | Sort-Object {[version]$_.Name} -Descending | Select-Object -First 1
if (!$tools) {throw 'Instala Android SDK Build-Tools 35.0.0 o superior desde SDK Manager.'}
$signer=Join-Path $tools.FullName 'apksigner.bat'
$align=Join-Path $tools.FullName 'zipalign.exe'
if (!$env:JAVA_HOME) {
 $jbr=Join-Path $env:ProgramFiles 'Android\Android Studio\jbr'
 if (Test-Path (Join-Path $jbr 'bin\java.exe')) {$env:JAVA_HOME=$jbr}
}
$out=Join-Path $PSScriptRoot 'MonkeyDrive-release-signed.apk'
if (Test-Path $out) {throw 'Ya existe MonkeyDrive-release-signed.apk. Renómbralo o muévelo antes de firmar otra versión.'}
$tmp=Join-Path ([IO.Path]::GetTempPath()) ('monkey-sign-'+[guid]::NewGuid())
New-Item -ItemType Directory -Path $tmp | Out-Null
try {
 $aligned=Join-Path $tmp 'aligned.apk'
 $signed=Join-Path $tmp 'signed.apk'
 & $align -P 16 -f 4 $inputApk $aligned
 if ($LASTEXITCODE -ne 0) {throw 'zipalign falló'}
 Write-Host 'Introduce las contraseñas del almacén y de la clave si apksigner las solicita.'
 & $signer sign --ks $Keystore --ks-key-alias $Alias --out $signed $aligned
 if ($LASTEXITCODE -ne 0) {throw 'Firma fallida'}
 & $signer verify --verbose --print-certs $signed
 if ($LASTEXITCODE -ne 0) {throw 'Firma no válida'}
 & $align -c -P 16 4 $signed
 if ($LASTEXITCODE -ne 0) {throw 'Alineación incorrecta'}
 Move-Item -LiteralPath $signed -Destination $out
 (Get-FileHash -LiteralPath $out -Algorithm SHA256).Hash | Set-Content -Encoding ascii (Join-Path $PSScriptRoot 'SHA256-signed.txt')
 Write-Host "APK firmada: $out"
} finally {Remove-Item -LiteralPath $tmp -Recurse -Force}
