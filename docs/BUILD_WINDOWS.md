# Compilación local Windows x64
Alpha experimental; no usar con bibliotecas de producción.
1. Instalar Node.js 22 LTS o versión LTS compatible y Git. Clonar este repositorio privado.
2. Instalar WinFsp desde https://winfsp.dev/ y descargar Rclone desde https://rclone.org/downloads/. Verificar origen, firmas/hashes y licencias. No se empaquetan todavía.
3. En PowerShell dentro de monkey-drive: npm install; npm test; npm run dist:win. Si cualquiera falla, detenerse.
4. Salida prevista: dist/MonkeyDrive-Setup.exe. Instalador no firmado; no desactivar protecciones del sistema. No hay binario publicado todavía.
5. Abrir aplicación, introducir API ID/hash propios de https://my.telegram.org, conectar QR o teléfono. Se crea un canal privado al confirmar autenticación interactiva. Importar un archivo autorizado pequeño. Elegir rclone.exe, letra T: o libre, montar.
6. Validar apertura y desplazamientos antes de conectar una biblioteca Plex privada de prueba. Mantener originales.
Limitaciones: inicio al login (no servicio antes del login), montaje y reconexión sin validar, caché rclone 20G no límite duro, índice JSON local sin recuperación remota, categorías planas sin subcarpetas, segmentos 64 MiB descargados íntegros para rangos, sin hash remoto completo. No hay garantía de rendimiento ni disponibilidad. No compartir secretos. No se han ejecutado pruebas Windows ni Telegram reales.
