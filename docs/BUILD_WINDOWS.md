# Compilación local Windows x64
Alpha experimental; no usar con bibliotecas de producción.
1. Instalar Node.js 22 LTS o versión LTS compatible y Git. Clonar este repositorio privado.
2. Instalar WinFsp desde https://winfsp.dev/ y descargar Rclone desde https://rclone.org/downloads/. Verificar origen, firmas/hashes y licencias. No se empaquetan todavía.
3. En PowerShell dentro de monkey-drive: npm install; npm test; npm run dist:win. Si cualquiera falla, detenerse.
4. Salida prevista: dist/MonkeyDrive-Setup.exe. Instalador no firmado; no desactivar protecciones del sistema. No hay binario publicado todavía.
5. Abrir aplicación, introducir API ID/hash propios de https://my.telegram.org, conectar QR o teléfono. Se crea un canal privado al confirmar autenticación interactiva. Importar un archivo autorizado pequeño. Elegir rclone.exe, letra T: o libre, montar.
6. Validar apertura y desplazamientos antes de conectar una biblioteca Plex privada de prueba. Mantener originales.
Limitaciones: inicio al login (no servicio antes del login), montaje y reconexión sin validar, caché rclone 20G no límite duro, índice JSON local sin recuperación remota, categorías planas sin subcarpetas, segmentos 64 MiB descargados íntegros para rangos, sin hash remoto completo. No hay garantía de rendimiento ni disponibilidad. No compartir secretos. No se han ejecutado pruebas Windows ni Telegram reales.

## Compilación automática en GitHub
Los cambios de código, pruebas, dependencias y workflow en main disparan el proceso Windows. También se puede ejecutar manualmente. Si las pruebas y la compilación terminan correctamente, se verifica SHA-256 y se crea una pre-release privada con etiqueta única por ejecución e intento. Descargar MonkeyDrive-Setup.exe y SHA256.txt desde https://github.com/deswebgroup/monkey-drive/releases. Consultar errores en https://github.com/deswebgroup/monkey-drive/actions. No se publica como versión estable ni se instala automáticamente en el Lenovo. Los minutos y almacenamiento de Actions están sujetos al plan de GitHub. Si no se dispara desde la integración, iniciar una vez con Run workflow.

## Alpha 3
El CI prepara Rclone y WinFsp de versiones fijas, verifica hashes y firma MSI, empaqueta ambos en resources/vendor. El instalador ejecuta el MSI si no detecta WinFsp. Puede requerir elevación y reinicio. Para compilar localmente ejecutar build/vendor.ps1 antes de dist:win. Conserva appId y directorio de datos. No eliminar originales: subida VFS asíncrona; recuperación automática y copia remota de índice pendientes. Validar montaje y escritura con archivos sintéticos.

## Corrección Alpha 3
Rclone incluido con COPYING oficial; WinFsp no se redistribuye: el instalador pide autorización, descarga MSI oficial fijado y comprueba SHA256 y firma antes de ejecutarlo con elevación. Requiere Internet y puede requerir reinicio. Icono generado a partir del logo oficial del usuario. Actualizar con el mismo usuario y alcance de instalación. No borrar datos de aplicación.


## Alpha 19: configuración de inicio rápido
El build acepta TELEGRAM_API_ID y TELEGRAM_API_HASH mediante secretos de Actions; si no se configuran, el instalador conserva alta manual. También se puede configurar el archivo privado telegram-app.json en el directorio local de datos (Electron userData/local), formato JSON [ID, HASH], fuera de Git, o variables de entorno. El build con valores los incluye en el paquete y son extraíbles. No publicar el instalador configurado con credenciales privadas sin evaluar ese riesgo. No se requiere copiar sesión del PC anterior: autenticar cada equipo mediante QR.


## 1.0.0
El workflow admite la versión numérica y publica un instalador piloto con verificación SHA-256. Alpha 19 no detecta esta versión por su filtro antiguo: instalar manualmente desde Releases, tras desmontar y finalizar las cargas. El nuevo actualizador admite alphas anteriores y versiones numéricas posteriores. No borrar datos de aplicación. CI no reemplaza la prueba real de Windows. El QR automático requiere configuración previa de credenciales, sin valores reales en el repositorio.


1.0.1: comprobar arranque desde escritorio con preferencia Inicio automático desactivada y activada, sesión guardada, primera vinculación y letra ocupada. Validar desmontaje manual sin remontaje inmediato. No se modifica el instalador ni el motor de montaje.


1.0.6: validar Ver detalle, persistencia tras reinicio, registro global y copia, errores simulados de bloques/espacio/red, sin exposición de credenciales. No modifica empaquetado ni concurrencia.
