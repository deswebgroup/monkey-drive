# Monkey Drive Android — diseño aprobado para desarrollo
Estado: especificación técnica, sin APK ni cliente Android compilado todavía.
## Arquitectura
- Android no usa letras de unidad. Proveedor DocumentsProvider / SAF con raíces identificadas por cuenta y canal, disponibles en el selector de archivos compatible. Acceso sin root. No prometer que cualquier aplicación acepte content://.
- Cliente nativo Kotlin/Java + TDLib oficial, sesiones propias por dispositivo, Android Keystore y base privada; autenticación por teléfono/código y 2FA, QR opcional desde otro equipo. Nunca importar sesión Windows ni incluir credenciales en Git.
- Compatibilidad con captions Monkey Drive, journal v1 y checkpoint; validar fragmentos base64 y checksum, preservar referencias ordenadas, reconstruir rangos de segmentos. Implementar casos de prueba compartidos antes de habilitar escritura.
- Primera versión móvil solo lectura: explorar Movies, Series, Telegram Direct, pósteres y vídeos; lectura por rangos con openProxyFileDescriptor (API 26+) y caché acotada, o descarga explícita cuando un cliente no soporte seek. Respetar FLOOD_WAIT y cancelación.
- Siguiente fase: envío de vídeos/pósteres, organización y múltiples canales. No música ni documentos generales. No abrir WebDAV de escritorio a Internet.
## Compilación
Proyecto Android independiente en android/, Gradle y dependencias versionadas, TDLib JNI arm64-v8a y x86_64 de emulador. CI independiente en Actions: test, lint, assembleDebug y assembleRelease sin firma; artefactos de prueba separados de release Windows. El propietario firma localmente con Android Studio / apksigner, mantiene el mismo applicationId y clave para actualizaciones. No se suben keystore ni contraseñas. No crear APK vacía como sustituto de acceso real.
## Aceptación
Autenticación real, canal correcto por ID, sincronizar biblioteca Windows, reproducir y buscar posiciones en MKV segmentado, abrir desde selector Android, respetar pausas, cerrar sesión, verificar aislamiento y no modificar documentos en solo lectura.
Referencias: https://core.telegram.org/tdlib/ ; https://developer.android.com/guide/topics/providers/create-document-provider ; https://developer.android.com/reference/android/content/ContentProvider ; https://developer.android.com/build/building-cmdline .
