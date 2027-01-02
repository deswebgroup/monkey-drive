# Monkey Drive 1.1

## Índice para la IA · Windows 1.1.32 · 01/01/27

Leer [AGENTS.md](AGENTS.md), [Continuidad](docs/CONTINUIDAD.md), [Arquitectura](docs/ARCHITECTURE.md), [Roadmap](docs/ROADMAP.md) y [Motor Plex](docs/PLEX_ENGINE.md) hasta el final. Verificar package.json, Releases y versión instalada por separado. Las notas de versiones previas son históricas.

La espera al publicar el índice ya no detiene por sí sola la lectura de vídeo. En el Lenovo mantener activa la prioridad Plex. Actualizar sin reproducciones ni escrituras activas, conservar los datos y validar dos capítulos consecutivos desde T:. Consultar Diagnóstico si continúa la espera.

**PRIORIDAD VIGENTE:** congelación de nuevas funcionalidades hasta validar Monkey Backup y puntos de control. Ver [Roadmap](docs/ROADMAP.md) y [Continuidad](docs/CONTINUIDAD.md).

**Continuidad vigente (29/12/2026):** consultar la validación operativa y próxima etapa Recovery & Integrity al final de este documento y en [Roadmap](docs/ROADMAP.md). Las notas de versiones anteriores son históricas.

Aplicación Windows x64 de DESWEBGROUP para acceder a archivos autorizados almacenados en un canal privado de Telegram mediante una unidad virtual configurable. Diseñada para escritorio, con lectura bajo demanda y compatibilidad de prueba con Plex.

**Estado: versión 1.1.0, base de producción adoptada por el propietario el 26 de diciembre de 2026.** CI Windows y publicación exitosos (51908008609). El propietario confirma funcionamiento correcto en su entorno. Esto no constituye certificación general de estabilidad; se mantienen las advertencias de respaldo y validación en otros equipos. Las próximas mejoras se evaluarán sin alterar esta base. Consulta Continuidad y Roadmap.

## Instalación
1. Descarga el instalador Windows desde [Releases](https://github.com/deswebgroup/monkey-drive/releases). Comprueba la versión y SHA-256. El instalador no tiene firma digital.
2. Instala WinFsp cuando el asistente lo solicite.
3. Vincula Telegram mediante QR o teléfono. Si el instalador no tiene credenciales de aplicación preconfiguradas, introduce tus credenciales API siguiendo la guía del módulo Telegram.
4. Si existe un único canal Monkey Drive de tu cuenta, confirma su vinculación; de lo contrario sigue las instrucciones.
5. Espera la sincronización y el montaje automático de la letra configurada. Abre Mis archivos o la unidad de Windows. Si el montaje falla, revisa Unidad virtual.

## Uso
- Inicio: estado de Telegram, unidad y transferencias.
- Mis archivos: navegación por carpetas, búsqueda, vista lista/cuadrícula, tamaños acumulados y nueva carpeta mediante la unidad montada.
- Transferencias: actividad, cola detectada e historial local.
- Unidad virtual: letra, montaje y desmontaje.
- Telegram: vinculación y sincronización.
- Actualizaciones, diagnóstico y ajustes: mantenimiento y preferencias.

## Seguridad y límites
No cortes ni elimines la única copia de tus archivos; una escritura local no implica confirmación remota. Conserva los mensajes del índice y un respaldo independiente. Usa un escritor por canal. Telegram no garantiza una cuota ilimitada ni disponibilidad comercial. No se comparte la sesión entre equipos; cada equipo se autentica. La VPS de Monkey TV es independiente. Consulta los términos de Telegram y usa únicamente contenido autorizado.

## Documentación
- [Manual de usuario](docs/USER_GUIDE.md)
- [Arquitectura](docs/ARCHITECTURE.md)
- [Roadmap](docs/ROADMAP.md)
- [Seguridad](docs/SECURITY.md)
- [Compilación Windows](docs/BUILD_WINDOWS.md)
- [Continuidad](docs/CONTINUIDAD.md)

## Referencias
Xerife TeleDisco como referencia conceptual; Google Drive, OneDrive y el Explorador de Windows como referencias de navegación y organización. Identidad Monkey Panel: Storm Gray, Matte Black y Monkey Orange. Sin copiar código, logotipos o credenciales de terceros.


1.1.0: Telegram Direct importa vídeos enviados directamente al canal, sin recarga; mueve los archivos a Movies o Series mediante la unidad virtual. La recuperación VFS utiliza la API local de Rclone con límites y solo para resolver esperas locales. Mantiene confirmación remota y SHA-256 de cargas desde Windows. CI exitoso; funcionamiento general confirmado por el propietario. Quedan pendientes pruebas específicas de carga y sincronización en otros equipos.


## Desarrollo 1.1.1
La rama develop/1.1.1 prepara mejoras sin reemplazar 1.1.0. Consulta [Android](docs/ANDROID.md) para la aplicación móvil de desarrollo y descarga de APK. MultiDrive fase 1 está en código de desarrollo (adicionales de solo lectura). No instalar en producción hasta validar la rama.


Android 1.1.1: primer cliente nativo de solo lectura en android/ y CI separado. CI Android exitoso y APK generada; no considerar funcional en producción hasta completar las pruebas en un teléfono. Credenciales introducidas localmente, sin secretos de GitHub. MultiDrive de escritorio en fase 1, pendiente de CI y prueba real.

MultiDrive de desarrollo: hasta cuatro canales adicionales de solo lectura, selección explícita y creación de canal privado, letras distintas, montaje manual. El principal conserva lectura/escritura y perfil existente. No publicar hasta probar múltiples montajes Windows.

### Distribución 1.1.1
El propietario autoriza la promoción a main para publicación controlada de Windows mediante GitHub Releases y el actualizador integrado. CI de desarrollo exitoso; CI de publicación y validación real pendientes. Se conserva 1.1.0 como respaldo. Android sigue como artefacto de desarrollo separado, sin auditoría binaria completada.


## Windows 1.1.2
MultiDrive integrado en Inicio y Mis archivos. Selector de unidades, navegación por biblioteca, apertura y sincronización por canal, controles de montaje independientes. La unidad principal conserva escritura y las adicionales solo lectura. Android permanece en 1.1.1. CI y validación visual pendientes.


## Windows 1.1.3 (desarrollo)
Almacenamiento general por canal, Telegram App, carpetas libres y modos de escritura por unidad. Nuevas unidades sin Movies/Series por defecto; las existentes conservan sus carpetas. Las carpetas vacías se eliminan con registro remoto. Documentos de cualquier extensión se importan y organizan; mensajes de texto nativos y fotos nativas aún pendientes. Actualizar todos los clientes compatibles antes de modificar la estructura; 1.1.2 y Android 1.1.1 no entienden las nuevas operaciones. Rama separada, no distribución automática hasta validar.

Windows 1.1.3: promoción controlada a main autorizada por el propietario tras CI de desarrollo exitoso. Se simplifica Inicio sin retirar tarjetas de unidades. Publicación oficial pendiente de CI; actualizar clientes compatibles antes de editar estructura compartida.

Android 1.1.4: identidad Windows, vínculos persistentes y firma local PowerShell incluida en artefacto Android. Mantiene mismo applicationId y solo lectura. CI y prueba real pendientes; Windows conserva 1.1.3.

## Firma y distribución Android
Consultar [registro de firma Android](docs/FIRMA_ANDROID.md) antes de generar o distribuir cualquier APK nueva. Mantener applicationId, aumentar versionCode, usar el JKS local existente y verificar la huella pública registrada. Nunca almacenar claves privadas en GitHub.

Windows 1.1.4 — Monkey Plex Engine: lectura adaptativa, recuperación temporal y caché para Plex. Ver [guía técnica](docs/PLEX_ENGINE.md). No altera formatos, bibliotecas ni Android. CI oficial y validación real pendientes.


Windows 1.1.5: Ajustes separa Cerrar sesión de Telegram (desmontaje seguro, revocación de autorización actual, eliminación de session.dpapi) de Salir de Monkey Drive (conserva sesión). Bloquea desvinculación con operaciones activas o VFS pendiente; conserva perfiles, archivos y temporales. Android y Monkey Plex Engine sin cambios. CI y validación Windows pendientes.


## Windows 1.1.6 — Monkey Storage Engine / Explorer
Primera etapa: selección múltiple (Ctrl), abrir con doble clic, mover, renombrar, cortar/pegar dentro de la misma unidad y estados de integridad. Los movimientos masivos de archivos a una carpeta no raíz comparten un registro `put` v1 compatible con lectores existentes; no retransmiten contenido. MKCOL existente es idempotente, MOVE independiente no se bloquea por toda la cola; se mantienen bloqueos por rutas afectadas y no se sobrescribe. Los registros se envían serializados y espaciados, respetan FloodWait; checkpoint a partir de 100 operaciones. Nuevas subidas usan caption `Monkey Drive pending` y solo aparecen mediante índice publicado tras verificar; recuperación acepta ambos captions. Archivos antiguos y directos permanecen accesibles y diferenciados. Android no se modifica; compatibilidad revisada en código, pendiente prueba real. No borrar mensajes antiguos ni originales. Pendientes: eventos Telegram, fotos nativas, favoritos, vista previa, arrastrar y soltar, menú contextual completo, gestión de borrado, duplicados por contenido y prueba Windows/Lenovo. CI y publicación pendientes al crear este commit.


## Windows 1.1.7 — Monkey Performance Engine
Base Windows 1.1.6 publicada con CI exitoso (52175305468). Perfiles por equipo: equilibrado 3 cargas / 2 verificaciones, 12 workers subida, 4 bloques verificación, 12 solicitudes escritura; alto rendimiento experimental 5/3, hasta 24 workers, 6 bloques, 16 escrituras; servidor Plex 1/1, 4 workers, 2 bloques, 4 escrituras. Pools compartidos entre unidades, reducción por actividad multimedia, latencia y errores transitorios/FloodWait; prioridad de reproducción y límite de lectores SHA-256 de fondo. Lectura paralela entrega en orden y mantiene hash completo, sin publicación prematura. Caché VFS por unidad 20/50/100/200 GiB o automática, objetivo flexible, reserva 10 GiB intacta, ajustar desmontando todo. Medición separada de tráfico remoto de lectura/verificación (ruta principal MTProto; no incluye fallback GramJS). Sincronización incremental manual/automática durante cargas en unidades montadas; escaneo completo diferido si Plex activo, se reintenta al próximo ciclo de 60 s. Reconciliación protegida por identidad del árbol, rutas en escritura/cola y confirmaciones; si conflicto, conserva índice y difiere. Confirmación de subida dentro de transacción de árbol, no sobrescribe cambios concurrentes. No se adelanta ACK WebDAV: Windows puede conservar datos en VFS hasta que Telegram y SHA-256 confirmen, con límites de disco y cola. Importación interna masiva sigue exclusiva mientras prepara. No se elimina contenido ni cambia formato remoto/Android. Sin cambios en ruta de caché ni credenciales. Pendientes: benchmark real, verificación Windows/Lenovo, pruebas CI y publicación del EXE. Mantener originales hasta confirmar.


## Windows 1.1.8 — Monkey Explorer UX Refresh
Base 1.1.7 publicada con CI exitoso (52179006084). Rediseño aprobado de Mis archivos: resumen oscuro con seis indicadores, tarjetas de unidades horizontales, barra global Importar / Nueva carpeta / Abrir en Windows / Más; selección contextual, menús por archivo (también clic derecho y Shift+F10), navegación compacta, lista/cuadrícula y estados reales de integridad. Se mantienen IDs, acciones, permisos, atajos y menú principal. Iconos diferenciados: carpetas, vídeo morado, imágenes y otros documentos. Miniaturas reales JPG/PNG/WebP de hasta 3 MiB, solo visibles en unidad montada; una lectura de fondo a la vez, pausada si hay reproducción, subidas o verificación en la unidad. Se verifica ruta, identidad de referencias, tamaño y firma básica del formato; solo data URI raster en renderer aislado, caché RAM acotada, sin guardar credenciales ni imágenes en disco. Imágenes grandes/incompatibles muestran icono, no se descargan vídeos ni se inventa duración. No se modifica protocolo, cola ni hash; lectura de miniaturas se etiqueta como fondo y se excluye de Mbps de reproducción/verificación. Sin cambios Android. Pendientes: CI, instalación y revisión visual real en Windows, comparación con propuesta aprobada, prueba de miniaturas y Plex. Sin captura de Windows validada en este commit.


## Windows 1.1.9 — Control Center UX Refresh
Base 1.1.8 publicada con CI exitoso (52197905660). Rediseño visual aprobado del Centro de control: fondo grafito, unidades horizontales compactas (principal y adicionales), seis indicadores con iconos, siete estados operativos, barra de diagnóstico conservada, transferencias en filas con progreso/porcentaje/estado/ruta y acción de cancelar, pipeline de tres paneles con iconos y estados vacíos compactos (verde integridad, azul confirmación Windows, violeta cola). Adaptación a ancho disponible. Se conservan todos los trabajos visibles, historial, acciones, estados y cifras reales de la 1.1.8. No se inventa cuota de Telegram ni porcentaje de ocupación: se muestra espacio registrado, no capacidad total. Navegación y logotipo originales intactos. No se modifica el backend, la importación, la concurrencia, los perfiles ni Android. Pendientes: pruebas CI, instalador Windows y revisión visual real contra la propuesta. No se declara equivalencia pixel a pixel hasta validar en Windows.


## Windows 1.1.10 — corrección de navegación y unidades
Base 1.1.9 publicada con CI exitoso (52207473808). Mis archivos > Mis unidades / Todas las unidades muestra las unidades reales con acceso a su raíz y carpetas principales agrupadas por identificador de unidad; no combina canales ni rutas. Selección de carpetas navega directamente a su unidad, búsqueda general filtra nombres de unidad y carpetas principales. Las acciones de escritura siguen requiriendo una unidad concreta montada con permiso. Inventario no disponible se indica explícitamente. Inicio muestra dos unidades por fila con ancho suficiente, una por fila en ventana estrecha; tarjetas compactas con acciones existentes, iconos de disco coherentes y acceso a explorar la biblioteca. El espacio registrado permanece visible, sin cuota ficticia. Sin cambios de backend, transferencia, sesiones ni Android. Pendiente CI y validación visual Windows.


## Windows 1.1.11 — montaje automático de todas las unidades
Base 1.1.10 publicada con CI exitoso (52211194107). Tras restaurar o vincular la sesión de Telegram, se montan consecutivamente la unidad principal y todas las adicionales guardadas para esa cuenta, usando sus letras, canales, perfiles VFS y permisos existentes. Un fallo de montaje no invalida la sesión ni bloquea el intento de las demás unidades; no se duplican montajes ni se cambia una letra ocupada automáticamente. Se usa el bloqueo global de administración durante el arranque, con estado visible en Inicio y diagnósticos de fallos por unidad adicional. Se respeta el cooldown de Telegram y no se fuerza un reintento ilimitado; si una unidad falla, puede montarse manualmente tras resolver la causa. El desmontaje manual sigue vigente hasta el próximo arranque o vinculación. Sin cambios en formato de datos, verificación, caché, sesiones o Android. Pendiente CI, publicación del instalador y prueba real de reinicio con varias unidades en Windows.


## Windows 1.1.12 — Smart Transfer Engine
Base 1.1.11 publicada. Ventana continua de bloques de 512 KiB: cada worker repone su plaza sin barrera de lote, conserva la espera de RPC en vuelo y el SHA-256 completo. Límites de hasta 24 workers, reducción ante errores (agrupada por segundo), perfil Inteligente y objetivo de tráfico de bloques configurable 10–1000 Mbps, compartido entre unidades de la misma sesión; no equivale a velocidad garantizada ni incluye sobrecarga del protocolo. Perfil y objetivo ajustables en caliente, caché VFS y límite interno de Rclone al remontar. Pausa individual persistente y pausa global por unidad montada, diferenciadas de cancelación y de desmontaje; reanudar todas elimina pausas manuales. Temporal y referencias de documentos confirmados permanecen; el segmento sin documento confirmado puede retransmitirse, y la verificación interrumpida puede reiniciarse. Los PUT pausados devuelven HTTP 503, nunca éxito prematuro. Priorización de trabajos locales en espera (no fuerza orden de Rclone ni interrumpe activos). Importación local permite agregar contenido durante transferencias ya preparadas, bloquea escrituras entrantes durante preparación y difiere si hay recepción local o sincronización activa; comprueba conflictos con rutas VFS. Estado de espera Telegram con segundos, workers efectivos y objetivo de red. Sin cambios de formato remoto ni Android. Pendiente CI, pruebas reales Windows/Lenovo y medición de Mbps y FLOOD_WAIT en conexión de 1 Gbps.

La verificación usa además una ventana de lectura anticipada continua y acotada, sin cambiar el orden de los bytes ni la estrategia de reproducción Plex. El perfil Inteligente aumenta la ventana más gradualmente que Alto rendimiento. La preparación local reserva espacio compartido entre unidades.


## Windows 1.1.13 — Smart Sequential Engine
Modo secuencial obligatorio para esta prueba: una plaza remota compartida entre unidades de una sesión, desde recuperación hasta verificación SHA-256 y publicación del índice. El siguiente archivo espera su turno; preparación local y lectura Plex siguen independientes. Los perfiles no aumentan las plazas de envío/verificación. Ventana de bloques inicial 2, máximo 8, crecimiento de uno tras 128 confirmaciones y al menos 30 s, reducción a uno ante errores transitorios y recuperación conservadora tras FLOOD_WAIT. Objetivo de red hasta 1000 Mbps, no garantizado. Pausas y temporales conservados. No coordina procesos en PCs distintos. Prioridad se aplica a trabajos aún no admitidos. Pendiente prueba real Windows y medición de esperas.

Corrección 1.1.13: las pruebas históricas de solapamiento ahora comprueban exclusión remota, orden de verificación/publicación y drenaje de 32 trabajos. Se espera la liberación efectiva de la plaza remota y se limita cada prueba a 90 segundos. Primera compilación cancelada por espera en pruebas incompatibles con el modo secuencial; pendiente nueva CI.


## Windows 1.1.14 — Smart Duplex Engine
Base 1.1.13 (a4998f2) publicada. Dos admisiones remotas compartidas por sesión local, una plaza de envío/recuperación y una de verificación SHA-256, con publicación solo después de integridad. Preparación local independiente. Se conserva enfriamiento compartido general; diagnóstico diferencia FLOOD_PREMIUM_WAIT y FLOOD_WAIT. Se conserva detección dinámica de capacidad Premium, se consulta también al conectar. Opción local de prioridad Plex aplicable en caliente; conserva la protección previa por defecto hasta que el usuario la desactive en equipos de gestión. No confunde prioridad con permisos solo lectura. Ajustes, unidades, transferencias, actualizaciones y navegación renovados; Ajustes al pie. Actualización verifica hash y desmonta todas las unidades si no hay lecturas/escrituras activas y los pendientes son conservables. No fuerza cierre ni borra caché. No crea conexiones MTProto adicionales ni garantiza 1 Gbps. Pendiente CI y validación real de velocidad, interfaz y actualización en Windows.


## Android 1.1.14 — Biblioteca móvil
Actualización independiente de Windows 1.1.14, base APK 1.1.4. Mismo applicationId club.monkey.drive.mobile; versionCode 124 (anterior 114). Barra superior fija con sincronización naranja por icono: unidad actual en Archivos, todas las vinculadas desde Inicio/Ajustes/raíz. Elimina tarjeta de navegación duplicada; Atrás del sistema navega al padre o lista de unidades. Lista vertical compacta desde arriba, carpetas primero y orden alfabético sin distinguir mayúsculas, iconos vectoriales de carpeta/vídeo/imagen/documento, menú inferior con iconos y estado seleccionado. Foto real pequeña del canal mediante TDLib cuando está disponible; miniatura en RAM acotada y fallback de disco, sin descargar contenido multimedia para decorar. Conserva autorización, unidades cifradas, formato de índice compatible con publicaciones verificadas de Windows y DocumentsProvider de solo lectura; no altera lectura segmentada ni reproductor externo. No incorpora motor de escritura/dúplex Windows en Android. Firma local con JKS original y alias monkeydrive, sin claves en GitHub. Pendiente CI Android, firma y comprobación real del dispositivo.


## Windows 1.1.15 — Pipeline multiunidad
Unifica actividad, etapas, indicadores, búsqueda e historial disponible por unidad (ID, nombre y letra). Elimina panel separado. Contadores de recepción/ACK agregados; los turnos remotos compartidos se cuentan una sola vez. Recuperar pendientes solicita preparación en todas las unidades montadas RW y muestra resultado; conserva pausas manuales y retryAt. La sincronización automática se difiere mientras hay transferencias activas o espera Telegram. Se espera el cooldown antes de recuperación/envío y se actualiza el estado al retomar RPC. No se fuerza reenvío, no se borra VFS ni se cambia formato, permisos o límite dúplex. Captura del propietario confirma tres trabajos U: y FLOOD_WAIT; causa de falta de avance real no demostrada sin diagnóstico local. Pendiente CI y validación con archivos reales en U:.


## Windows 1.1.16 — Paridad multiunidad y recuperación de rutas
Capturas del propietario: U: RW con WebP verificado y tres trabajos cancelados, IMPORT_CONFLICT. Importador diferenciaba mal conflictos; toda selección era rechazada y Liberar ruta solo existía para principal desmontada. Se unifica control de pausa/reanudación/prioridad/cancelación/restauración/liberación por ID de unidad montada RW. Canceladas visibles en Inicio y Transferencias, separadas de pendientes activos. Restaurar conserva temporal, hash y referencias, verifica tamaño y hash previo si existe, respeta pausa global y cooldown; no publica sin SHA-256. Liberar requiere confirmación, ausencia de escritura VFS y operaciones activas en esa unidad, consulta fresca Rclone y guarda historial; elimina temporal cancelado explícitamente, no documentos Telegram. Si Rclone conserva una copia, restaurar primero; no se elimina la caché. Importación muestra rutas y motivos y permite omitir conflictos explícitamente, sin reemplazos, conservando originales y revalidación. VFS sin manifiesto aún no tiene controles individuales; se informa. Android, formatos y roles intactos. Pendiente CI y prueba real U:/T:.


## Windows 1.1.17 — Pausas persistentes y reanudación multiunidad
Captura: tres trabajos U: pausados, cero bytes, sin espera Telegram, botón Reanudar todo disponible. La cola conserva manualHold por unidad; restaurar canceladas no levanta una pausa intencional. Se distingue pausa global de unidad, individual y motor detenido; banner y acción Reanudar U: en ambos paneles, sin tocar T:. Reanudar todo usa el mismo método por unidad. Se conserva motivo de aborto en el trabajo para evitar convertir una pausa en cancelación al reanudar rápidamente. El contador global deja de duplicar extras. No se eliminan temporales, referencias, caché ni pausas sin una acción expresa. Pruebas con Queue real, archivos/manifiestos reales y MultiDrive.start con montaje y Telegram simulados, más carrera pausa/reanudación. Rama de validación develop/1.1.17: ejecuta regresión dedicada y suite Windows antes de publicar en main. Pendiente verificación en equipo real y restricciones Telegram.


## Windows 1.1.18 — Recepción automática multiunidad
El propietario confirmó que Reanudar todo en 1.1.16 desbloqueó U:. La antigua regla de pausa global persistente retenía también las copias posteriores. Se sustituye por pausa de rutas presentes al pulsar Pausar actuales: trabajos existentes y rutas VFS consultadas. Archivos nuevos con otras rutas no heredan pausas; restauración explícita libera su propia pausa, no las demás. Migración idempotente del control legado held:true a rutas de manifiestos existentes, sin eliminar archivos. Pausas individuales se conservan; reanudación por unidad y global siguen disponibles. Rclone pendiente sin manifiesto puede quedar retenido por ruta, no se elimina su caché; controles individuales al recibir temporal. Importación dispara planificador al terminar. Mantiene turnos globales y perfil común de red; no promete Mbps idénticos. Pruebas nuevas en Windows con cuatro colas, WebDAV HTTP real y disco real, Telegram simulado, lectura, carpetas, pausas/cancelación/recuperación, importación. Pendiente CI y validación real de Rclone/Telegram. No cambia Android.


## Windows 1.1.19 — Native Transfer Engine
Referencia técnica: Xerife TeleDisco 0.10 commit 5d97a342b9ca3a53d279598e8ca21e336e0a74d3, src/telegram.js (envío directo), y GramJS 2.26.22. Implementación propia con sender.send para bloques de 512 KiB, no copia literal ni reduce esperas impuestas. Una única puerta de cooldown compartida conservadora; elimina el segundo temporizador local, registra el error real una sola vez, las excepciones sintéticas no renuevan la espera ni cuentan como nuevos rechazos. Reintento mismo bloque/fileId hasta 12 rechazos reales o 15 minutos sin avance antes de devolver error a cola; conserva documentos confirmados, verificación SHA-256 y persistencia. Control adaptativo de 1–6 bloques, arranque 2, un bloque tras saturación. Diagnóstico indica método/fase real, contador de eventos y ETA oculta durante espera. No cambia canales, cuenta, sesión, Android ni formato de datos. No se divide la restricción general por dirección sin evidencia del alcance del servidor. Se mantiene motor dúplex cuando Telegram permite ambas operaciones. Pruebas de reloj simulado, transporte nativo con Api real y servidor Telegram simulado; velocidad real pendiente de validación en PC del propietario.


## Windows 1.1.20 — Parallel Transfer Engine
Referencia histórica: Alpha 17 d5d0f1651516d57d9e5b19a070fa929d83d18077, cola de un archivo y hasta 12 bloques concurrentes de 512 KiB, lectura hasta 12, sin descarga SHA-256 completa posterior. No es una reversión de esa versión. A solicitud del propietario se recupera presupuesto inicial/global de 12 bloques de subida (adaptativo, reduce ante rechazos y respeta cooldown), hasta 3 envíos + 3 verificaciones globales entre todas las unidades; máximo 6 trabajos admitidos remotamente, con reparto de bloques según ocupación. Conservador sigue 1+1; prioridad Plex independiente, limita bloques si hay reproducción. Mantiene sender.send de 1.1.19, temporales y referencias persistentes, SHA-256 remoto, índices serializados por árbol, restricciones Telegram, recepción automática, controles multiunidad y Android intacto. Sin promesa de velocidad real ni de eliminar FLOOD_WAIT. Prueba de barreras 3+3 y cuatro unidades, reducción de concurrencia, y suite completa en rama develop/1.1.20 antes de publicación. Validación real pendiente.

## Windows 1.1.22 — lectura directa y recuperación de bloques

- Se conserva la copia durable de la cola y su comprobación SHA-256 previa. El envío lee directamente los rangos de esa copia, sin preparar archivos por segmento en la carpeta temporal de Windows. El cálculo de SHA-256 y del MD5 para documentos pequeños sigue el orden de lectura, aunque Telegram acepte los bloques en otro orden. La verificación remota sigue siendo obligatoria antes de publicar.
- Cada archivo usa bloques de 512 KiB y un último bloque de longitud variable. Si Telegram devuelve el error 400 FILE_PART_X_MISSING, se intenta reparar el bloque indicado con el mismo identificador y número de partes. El límite es una reparación por índice y ocho por documento. Una desconexión al confirmar requiere consultar el canal para evitar duplicados.
- Se mantiene la recuperación gradual de 1.1.21. Ante un FLOOD_WAIT explícito al confirmar, se conserva el documento en memoria durante la espera. Tras cinco rechazos la cola toma el control. Al reiniciar se conservan los documentos confirmados, pero un segmento sin confirmar puede requerir un nuevo envío.
- Para actualizar, pausa las transferencias, cierra archivos abiertos y usa Actualizaciones. Conserva los originales hasta que se complete la verificación. Si la espera persiste, revisa en Diagnóstico el método, el bloque, la duración solicitada y el progreso confirmado.

### Validación de rendimiento

Ejecuta `npm test` y `node test/bench-upload.cjs` con Node 22 o posterior y las dependencias instaladas. Se requiere espacio local para el archivo de prueba y las pruebas de WebDAV requieren más de 10 GiB libres en el volumen temporal. El ensayo usa datos sintéticos y un transporte simulado. Mide las lecturas y escrituras del envío desde la cola, sin incluir la recepción WebDAV, la huella previa, la verificación remota ni la latencia de Internet.

Referencias de Telegram en [transferencia de archivos](https://core.telegram.org/api/files) y [gestión de errores](https://core.telegram.org/api/errors).

## Windows 1.1.23 — control de envíos y restauración

Inteligente y Equilibrado reciben hasta dos transferencias de Rclone por unidad, con un envío y una verificación simultáneos compartidos entre unidades. Alto rendimiento mantiene el paralelismo opcional. La recepción en disco sigue protegiendo las copias pendientes.

El envío comienza con un bloque en vuelo. Un rechazo de Telegram reduce el ritmo de los siguientes bloques y conserva el plazo solicitado más largo sin multiplicarlo. La espera de los bloques de subida está separada del control de lecturas. Un límite persistente de Telegram puede seguir impidiendo terminar la carga.

Si aparece PATH_CANCELLED, abre Transferencias y revisa Canceladas. Usa Restaurar carga para probar con un archivo. Puedes restaurar las cargas canceladas de una carpeta con el botón del grupo. La acción pide confirmación y comprueba cada temporal. Reanudar todo conserva las cancelaciones. Liberar ruta descarta el temporal y no sirve para reanudar.

## Windows 1.1.24 — diagnóstico de restricciones por sesión

En Inicio y Diagnóstico, la barra de sesión muestra el tipo de cuenta, la velocidad efectiva y las respuestas de espera generales y Premium. La alerta de subida Premium requiere un FLOOD_PREMIUM_WAIT al guardar bloques. Las esperas de lectura se distinguen de las de subida. El adaptador de GramJS 2.26.22 conserva el código antes de que se pierda la distinción, sin cambiar el tiempo solicitado ni los reintentos.

La velocidad efectiva divide los bits aceptados en la fase de subida entre el tiempo con envíos activos, incluidas las esperas. Dos envíos simultáneos comparten el mismo tiempo. No mide documentos finalizados ni incluye la verificación posterior. Los bloques de reparación no incrementan el progreso. Al reiniciar una carga completa, sus nuevos envíos cuentan como tráfico.

La sesión empieza al abrir el programa y se reinicia al cerrar sesión en Telegram. Diagnóstico muestra por defecto la sesión actual. El selector permite consultar y copiar también los eventos anteriores. La lista conserva los últimos 500 eventos entre todas las sesiones. Los contadores de la sesión activa se calculan por respuesta RPC, incluso si la lista se llena. Las rutas virtuales aparecen en los informes. Los registros anteriores a 1.1.24 no permiten deducir retroactivamente la clase de espera.

## Windows 1.1.25 — subida adaptativa en Turbo

Se conservan tres envíos y tres verificaciones compartidos entre unidades. La cola distribuye también los cupos sobrantes entre archivos. Turbo conserva el arranque gradual y, a partir de 192 bloques aceptados con capacidad estable, compara 12, 15 y hasta 18 bloques simultáneos en total. Cada muestra exige al menos 12 segundos y 48 confirmaciones. Si el caudal aumenta menos de 8 % o la latencia media aumenta más de 60 %, vuelve al nivel anterior. Respeta la velocidad configurada, la prioridad Plex y las esperas de Telegram.

En Diagnóstico → Copiar, el apartado uploadEngine indica limit (cupo global), activeBlocks (cupos en uso), queuedBlocks (esperando cupo), latencyMs (media móvil de confirmación), targetMbps, recoveryMbps, reason, probing y lastSampleMbps. La velocidad de sesión sigue siendo acumulada. Para comparar dos mediciones de la misma sesión, dividir el incremento de acknowledgedBytes multiplicado por 8 entre el incremento de uploadMs y entre 1000. Validar con los mismos archivos y condiciones de reproducción. La velocidad final depende del equipo, red y servicio.

## Windows 1.1.26 — Alto rendimiento sostenido

Turbo prueba 12, 15, 18, 21 y 24 bloques globales. Conserva en memoria el último nivel validado mientras se mantenga estable. Tras un aumento sin mejora suficiente espera 60 segundos antes de probar el siguiente nivel desde el último aceptado. Dos intervalos consecutivos con deterioro sostenido reducen un nivel. Las esperas de Telegram, los fallos de transporte y la prioridad de Plex siguen teniendo preferencia. No hace falta cambiar los ajustes ni volver a vincular la cuenta.

En Diagnóstico → Copiar, session muestra peak5sMbps (mayor promedio de cinco segundos), avg30sMbps y avg60sMbps. Se calculan con bytes confirmados y tiempo activo de subida, incluidas esperas. Un valor null indica que falta completar la ventana. En uploadEngine se incluyen stableBlocks, bestSample, reductions y limitHistory. El mejor intervalo registrado puede corresponder a condiciones anteriores. Para comparar versiones, usar la misma carga y revisar avg60sMbps varias veces durante cinco minutos junto con los contadores de esperas.


## 29/12/2026 — Validación operativa y próxima etapa Recovery & Integrity
El propietario confirma reproducción desde tres PCs: Lenovo dedicado a Plex (T:), All-in-One dedicado a cargas y PC del trabajo para seguimiento y reproducción; Android 1.1.14 permite abrir y reproducir contenido. Son resultados de campo reportados, no certificación de recuperación integral. Windows: README documenta hasta 1.1.26; 1.1.27 fue aprobada previamente, publicación y versión instalada no verificadas en esta revisión. Mantener la versión funcional y un escritor por canal; no modificar motor, formatos, credenciales ni Android sin necesidad. Próxima versión: priorizar recuperación e integridad según docs/ROADMAP.md. No considerar Telegram copia única ni garantía de disponibilidad.


## Prioridad obligatoria — Monkey Backup y puntos de control (29/12/2026)
Decisión del propietario: congelar nuevas modalidades y desarrollos funcionales hasta implementar y validar ambas funciones de protección. Solo se permiten correcciones críticas de seguridad/estabilidad y trabajo necesario para esta etapa. Esta directiva prevalece sobre roadmaps anteriores; conservar motor de carga, Plex y Android funcionales.
1. Monkey Backup: canal privado secundario propiedad de otra cuenta Telegram (inicialmente gratuita), con la cuenta Premium principal como administradora de publicación con permisos mínimos, sin gestión de administradores ni borrado cuando sea posible. No comprar otro Premium sin necesidad comprobada. Validar copia directa entre canales de documentos, incluidos >2 GB y segmentados, referencias independientes, lectura desde cuenta secundaria y supervivencia a eliminación del original mediante datos de prueba autorizados. Respetar cuotas y permisos; no usar cuentas para evadir restricciones. Backlog persistente incremental e idempotente de archivos existentes y nuevos confirmados, reintentos, reconciliación, cobertura por archivos/bytes y verificación de integridad. No propagar eliminaciones ni sobrescrituras destructivas. Prioridad Plex; ejecutar preferentemente en All-in-One. Si copia directa no es viable, evaluar transferencia controlada sin prometer rendimiento.
2. Recovery & Integrity: puntos de control consistentes, versionados, con manifiesto de rutas, tamaños, hashes disponibles, segmentos y referencias de ambos canales; exportación cifrada independiente de Telegram sin sesiones ni secretos; retención del último respaldo válido, auditoría rápida y profunda, historial, restauración simulada y recuperación en perfil aislado/solo lectura. Probar instalación limpia, pérdida de índice, segmento faltante, interrupciones, recuperación desde cuenta secundaria y montaje T: compatible con Plex. No confundir copia de metadatos con copia de bytes; ambos canales dependen de Telegram, conservar copia externa de contenido irremplazable.
Puerta de salida: ambas funciones implementadas, pruebas automatizadas y recuperación real documentadas, cobertura y limitaciones visibles, aprobación del propietario antes de retomar nuevas modalidades. Estado: pendiente de desarrollo; no se han creado canales ni cambiado código. Leer esta sección al iniciar cualquier nueva tarea, incluida continuidad con Astra u otra conversación.

## Windows 1.1.27 — estabilidad de transferencias

En Alto rendimiento, Turbo controla los cambios por latencia y caudal. Una fluctuación aislada ya no recorta la ventana base. Tras dos muestras débiles consecutivas retrocede un nivel de tres bloques. Las esperas reales de Telegram, los errores de transporte y la prioridad Plex conservan sus límites inmediatos. En lecturas normales la aplicación repone bloques a medida que se consumen. La verificación conserva SHA-256 y el orden de los datos.

Diagnóstico incluye uploadEngine.byLevel (promedio ponderado por tiempo de las muestras completas de cada nivel), senderMs (espera para obtener el emisor), ackMs (tiempo desde el envío hasta la confirmación, incluida la cola de GramJS) y dispatchMbps (techo de envío aplicado). Comparar avg60sMbps, archivos confirmados, esperas y latencia en tandas equivalentes. La actualización mantiene la configuración existente.

La sincronización puede reconstruir carpetas desde el canal original. Los puntos del índice dependen de los documentos de ese canal. La versión 1.1.27 no crea una segunda copia de los archivos ni exporta un respaldo independiente. Se mantiene la prioridad de recuperación definida en docs/ROADMAP.md.

## Windows 1.1.28 — montaje tras una espera de Telegram

Al abrir la aplicación, la unidad principal sincroniza el canal una sola vez antes del montaje. Si Telegram responde FLOOD_WAIT durante el recorrido, deja la aplicación abierta. Se muestra la espera y la lectura continúa automáticamente desde el último mensaje recibido. Evita pulsar Sincronizar y Montar repetidamente. El montaje exige completar el índice. Si se supera el presupuesto de espera, respeta el tiempo indicado y pulsa Montar unidad una sola vez. No es necesario desvincular Telegram ni borrar los datos locales.

## Windows 1.1.29 — estado de sincronización y papelera

En Mis archivos, selecciona la unidad y pulsa Sincronizar. El aviso indica la letra, mensajes revisados, pausas de Telegram y el resultado. El índice actualizado muestra la hora y el total de archivos registrados. La sincronización incremental consulta mensajes posteriores al último registro. El estado de cada transferencia y la comprobación SHA-256 se consultan por separado en Transferencias.

Selecciona hasta 200 archivos y pulsa Eliminar o abre el menú del archivo. Confirma para moverlos a la carpeta Papelera Monkey Drive de la unidad. En Más → Abrir papelera, selecciona un archivo y pulsa Restaurar. Si ya existe otro en la ruta original, usa Mover para elegir una ubicación distinta. La papelera se sincroniza con los demás dispositivos y conserva el contenido en Telegram. No libera espacio ni reemplaza una copia de seguridad. Esta función corresponde al explorador interno. No modifica la eliminación desde Windows.

## Windows 1.1.30 — eliminación definitiva

Esta versión reemplaza el envío a la papelera. En Mis archivos, selecciona uno o más archivos de la unidad y pulsa Eliminar. También puedes solicitarlo desde el Explorador de Windows con la unidad montada. Comprueba la unidad y las rutas en la ventana de Monkey Drive. Cancelar es la opción predeterminada. Eliminar definitivamente quita los mensajes del canal de Telegram, incluidos los segmentos del archivo. No se puede deshacer. Afecta a todos los equipos vinculados cuando actualicen el inventario. No elimina copias independientes. No se vacía la papelera anterior. Para recuperar una entrada antigua usa Mover.

Se admiten hasta 100 mensajes por operación. Las carpetas no se borran de forma recursiva. Si aparece un plazo de Telegram, espera sin repetir la acción y sincroniza antes de volver a confirmar. Las restricciones, archivos en uso y permisos insuficientes pueden impedir el borrado.

## Windows 1.1.31 — Eliminar y sincronizar

En Mis archivos selecciona la unidad. El estado indica si el recorrido es automático, completo o incremental, los mensajes revisados y la hora del resultado. Sincronizar en reposo revisa también las eliminaciones realizadas desde Telegram. Durante la reproducción se prioriza el acceso al contenido. Si Telegram aplaza la operación, revisa el tiempo restante y la hora indicada antes de repetirla. La notificación de Windows para solicitudes manuales en segundo plano depende de los permisos del sistema.

Para borrar, selecciona el archivo, pulsa Eliminar y comprueba la ruta antes de confirmar. Es irreversible. Si aparece un bloqueo, el aviso distingue una lectura abierta, una escritura de Windows y una transferencia pendiente. No se programan borrados automáticos.
