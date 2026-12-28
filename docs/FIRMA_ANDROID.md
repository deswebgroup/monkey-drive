# Monkey Drive Android — registro de firma y continuidad

Fecha del registro: 26 de diciembre de 2026. Fuente: captura de PowerShell del propietario tras ejecutar el script local de firma de Android 1.1.4. La salida de apksigner muestra `Verifies`, v2 y v3 `true` y un firmante. No se ha inspeccionado directamente el JKS ni la APK firmada desde GitHub; la instalación y pruebas de dispositivo son independientes.

## Identidad de firma

| Campo | Valor |
|---|---|
| Aplicación | Monkey Drive |
| Application ID | `club.monkey.drive.mobile` |
| Primera versión firmada con esta clave | 1.1.4 (versionCode 114) |
| Almacén local | JKS |
| Ubicación Windows | `%USERPROFILE%\Documents\MonkeyDrive.jks` |
| Alias | `monkeydrive` |
| Algoritmo | RSA 2048 bits |
| Validez solicitada al crear la clave | 10000 días; fechas exactas pendientes de exportar certificado |
| DN público | `CN=Monkey Drive, OU=Desarrollo, O=DESWEBGROUP, L=Bogota, ST=Bogota, C=CO` |
| SHA-256 certificado | `6ff19b8ea735daa2b39ff6d43efafa4a66f5f87177fe7a1c787b5ee8e07bb828` |
| SHA-1 certificado (identificación histórica, no verificación de integridad) | `fa98f56cf97d16ea5130ef9176b9695c869408ee` |
| SHA-256 clave pública | `492ad8673d0e73e1c396d9003bebd96383a84241cd7b21dfbb8e5d34a6f4da42` |
| Esquemas verificados | v2 y v3 |
| APK firmada | `MonkeyDrive-release-signed.apk` |

Las huellas se transcriben de la salida de apksigner de la captura. No son la clave privada ni el hash del archivo APK. No se guarda la contraseña, la clave privada ni el archivo JKS en el repositorio. El certificado público completo X.509/PEM todavía no se ha exportado; puede exportarse localmente según el procedimiento de abajo.

## Firma de cada nueva APK

1. Mantener el mismo applicationId y aumentar versionCode respecto de la versión instalada. Mantener la numeración Android independiente de Windows.
2. Confirmar CI Android exitoso. Descargar y extraer el ZIP correspondiente de GitHub Actions, con APK release sin firma, script `Firmar-MonkeyDrive.ps1` y `SHA256.txt`. Revisar que el paquete corresponda a la versión solicitada.
3. Abrir PowerShell en la carpeta extraída. Comprobar que exista el almacén original:
```powershell
Test-Path "$env:USERPROFILE\Documents\MonkeyDrive.jks"
```
4. Ejecutar la firma sin generar otra clave:
```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\Firmar-MonkeyDrive.ps1 -Keystore "$env:USERPROFILE\Documents\MonkeyDrive.jks" -Alias monkeydrive
```
5. Introducir las contraseñas de forma interactiva, sin incluirlas en el comando. El script comprueba SHA256 del original si está presente, alinea, firma, verifica y genera `MonkeyDrive-release-signed.apk` y `SHA256-signed.txt`. No reutilizar una carpeta con una APK firmada anterior sin archivarla primero.
6. Revisar `Verifies`, v2/v3 y comparar **Signer #1 certificate SHA-256 digest** con la huella de esta guía antes de distribuir. Si difiere, detener la distribución y localizar el JKS correcto. El script actual verifica la validez de la firma, no exige automáticamente esta huella concreta.
7. Instalar como actualización sobre la versión release firmada con el mismo certificado. No desinstalar para forzar una actualización: perdería datos locales. Si la versión anterior fue debug y tiene otra firma, Android no permitirá la actualización directa; la transición requiere desinstalación, con pérdida de sesión y vínculos locales. El contenido remoto permanece.
8. Comprobar versión, autenticación, restauración de unidades y apertura de archivos. Registrar versión, versionCode, huella del certificado y SHA256 de APK final por cada entrega. La firma no sustituye la auditoría TDLib ni las pruebas reales.

## Exportar y verificar el certificado público (opcional)

Este comando exporta solo el certificado público, no la clave privada. Ejecutar en el PC propietario y conservar el PEM con la documentación local. Se solicita la contraseña del almacén.
```powershell
& "C:\Program Files\Android\Android Studio\jbr\bin\keytool.exe" -exportcert -rfc -alias monkeydrive -keystore "$env:USERPROFILE\Documents\MonkeyDrive.jks" -file "$env:USERPROFILE\Documents\MonkeyDrive-public.pem"
& "C:\Program Files\Android\Android Studio\jbr\bin\keytool.exe" -printcert -file "$env:USERPROFILE\Documents\MonkeyDrive-public.pem"
```
Comparar la huella SHA-256 con el registro (ignorando mayúsculas y separadores). El PEM no permite firmar nuevas APK. No afirmar que se ha exportado hasta que se ejecute este comando.

## Custodia y recuperación

- Conservar el JKS original en Documentos y una copia de seguridad cifrada fuera de ese equipo (por ejemplo, almacenamiento externo seguro). Guardar contraseñas en un gestor de contraseñas; no compartirlas por chat ni subirlas a GitHub.
- Verificar que el respaldo se pueda leer usando keytool y que la huella coincida. No generar una clave nueva para actualizaciones. Si se pierde la clave privada, el certificado público no permite recuperarla; sin una ruta de rotación previamente compatible no será posible actualizar instalaciones firmadas con ella conservando su identidad.
- El CI crea artefactos sin firma release; la firma se realiza localmente. Nunca subir archivos JKS, keystore, contraseñas ni copias privadas al repositorio. No confundir credenciales API Telegram con la clave de firma Android.

## Historial

| Fecha | Versión | Estado |
|---|---|---|
| 2026-12-26 | Android 1.1.4 / 114 | Firma local confirmada por captura; certificado RSA, v2/v3 válidos. Hash de APK final no aportado. Instalación y prueba real pendientes de confirmación. |

| 2026-12-28 | Android 1.1.14 / 124 | APK sin firma pendiente de CI; usar mismo JKS y alias, comparar huella antes de instalar. |
