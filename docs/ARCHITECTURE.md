# Arquitectura propuesta — Monkey Drive
Estado: diseño inicial, no validado en Windows.
## Alcance
Aplicación local Windows x64 en Lenovo. Dos raíces: Movies y Series. Plex lee la unidad T: configurable. Ningún tráfico multimedia pasa por la VPS. No integrar ventas ni cuentas de Monkey TV.
## Diseño
UI de escritorio en español y proceso de montaje independiente de la ventana. Candidatos: Electron, Node.js, GramJS, WebDAV local, rclone y WinFsp; validar versiones, licencias y compatibilidad antes de fijar dependencias. Alternativa: adaptador WinFsp directo si WebDAV no cumple latencia.
Telegram mediante MTProto con API propia, autenticación QR/2FA, sesión protegida por DPAPI. Canales privados exclusivos del proyecto, sin importar conversaciones ajenas. Respetar FloodWait y términos de servicio.
Índice local SQLite con identificadores estables, rutas normalizadas, tamaño, hash SHA-256, segmentos ordenados y referencias remotas. Publicar archivos solo al terminar la subida y verificación; exportación de índice versionada y respaldo independiente. Un escritor inicial. No prometer almacenamiento ilimitado.
Lectura de rangos de bytes, caché acotada en disco configurable, deduplicación de lecturas concurrentes, límites de concurrencia, cancelación y reintentos con espera. No devolver archivos vacíos ante fallos remotos. WebDAV solo loopback con autenticación aleatoria, sin escritura desde Plex. Importación por cola separada, nunca borrar origen automáticamente.
Montaje con letra libre, comprobar visibilidad bajo la identidad real de Plex. Inicio automático al arrancar Windows: evaluar servicio o tarea programada con cuenta dedicada; inicio al login por sí solo no satisface arranque desatendido. Recuperación con espera progresiva y cierre limpio. No ejecutar con privilegios administrativos salvo instalación del controlador.
Instalador EXE x64 con dependencias verificadas y licencias incluidas; firma de código pendiente.
## Referencias
https://github.com/XerifeTech-code/xerife-teledisco (conceptos descritos en README; licencia personalizada, no copiar código ni recursos)
https://core.telegram.org/api/terms
https://rclone.org/commands/rclone_mount/
https://winfsp.dev/
## Criterios de salida
Montaje visible para Plex, reproducción 1080p y seek correctos, reinicio sin intervención, recuperación de red, pruebas 1/5/10/20 streams, medición de caché y latencia, restauración de índice. Solo medios autorizados con respaldo. No conectar bibliotecas productivas durante el prototipo.

## Implementación Alpha 2
Índice JSON provisional, segmentos de 64 MiB, WebDAV de solo lectura, Rclone y WinFsp externos, Electron con inicio al login. SQLite, jerarquía de series, arranque desatendido y recuperación siguen pendientes. Consultar BUILD_WINDOWS.md.

## Alpha 4
Escritura WebDAV con cola local persistente por archivo y checkpoint de segmentos confirmados. Un archivo activo, tres workers de subida, segmentos nuevos 128 MiB, lectura por bloques de 512 KiB; compatible con partes antiguas. El índice definitivo sigue publicándose al completar. Métricas de bytes de carga estimados y bytes de lectura remota. No confundir caché local con respaldo. Sin recuperación automática de temporales Alpha 3 sin manifiesto.

La revisión adaptativa reemplaza el valor fijo de 128 MiB para segmentos nuevos: 4000/8000 bloques de 512 KiB según cuenta y configuración del servidor, copia por bloques de 1 MiB y nombre original si cabe en un documento. Se mantiene lectura parcial y compatibilidad con segmentos registrados anteriormente.

Alpha 5 inicial: caché por bloques LRU y coalescencia, read-ahead VFS, reserva de disco y prioridad por documento. El límite VFS es blando; la reserva no garantiza espacio frente a procesos externos. Diagnóstico local y acceso a Releases, no actualización automática. Pendientes backup remoto, recuperación, deduplicación y scheduling.

Alpha 6: descarga bajo demanda desde API pública, selección numérica de versiones alpha y verificación SHA256; instalación manual confirmada con unidad desmontada. Requiere distribución pública y firma de código pendiente.

Alpha 7: shell de escritorio con ocho vistas, navegación local, métricas mediante IPC existente y actividad observada durante la sesión. No cambia el índice, autenticación ni protocolo de almacenamiento. Mantiene actualizador público Alpha 6.

Alpha 8: tema compartido por tokens, no dependencia del panel ni de la VPS. Navegación plegable local y resumen simplificado. Actualizador y almacenamiento sin modificaciones.

Alpha 9: idempotencia por ruta, tamaño y SHA256 antes de transferir; reemplazo de contenido existente bloqueado. Cancelación cooperativa y bloqueo persistente de ruta; no borrar referencias remotas. Un worker temporalmente para limitar operaciones en vuelo. Lectura GET/HEAD no cambia índice. No garantiza cancelar copias aún en caché VFS ni detener reintentos locales.

Alpha 10 sustituye la subida GramJS uploadFile por lotes MTProto SaveFilePart/SaveBigFilePart de 512 KiB usando invoke, hasta 12 solicitudes y 1 durante lectura remota reciente. Respeta espera de servidor, no aplica limitador Mbps; cancelación no abandona promesas en vuelo. El documento solo se publica tras confirmar bloques. No garantiza saturar red ni prioridad Plex cuando toda lectura ocurre en caché VFS.

Alpha 11: lectura parcial paralela y ordenada, pool global de 12 bloques, primer bloque inmediato, cancelación de nuevos lotes al cerrar cliente. Admisión hasta 12 GET; caché LRU y coalescencia existentes. Sin límite artificial de tasa; concurrencia y recursos acotados. No garantiza 1 Gbps ni prioridad sobre lecturas exclusivamente locales.

Alpha 12: parada explícita del motor, admisión cerrada, pausa cooperativa, cola de recuperación bajo autorización; primer arranque de versión sin montaje automático. Instalación permite pendientes inactivos. No elimina archivos remotos.

Alpha 13: reconciliación aditiva de últimos 1000 mensajes con caption conocido, no reconstrucción completa de segmentos ni borrados. Aísla caché VFS previa sin borrarla, acota espera de lectura visible y conserva operaciones remotas en vuelo hasta respuesta. Diagnóstico HTTP sin nombres ni credenciales.

Alpha 14: ubicación MTProto explícita para lectura de documento original, DC y contexto de mensaje; conserva caché y rangos. No transcodifica.

Alpha 15: lectura directa upload.GetFile mediante sender del DC, reintentos acotados de referencia/migración. Diagnóstico manual de Telegram y HTTP local; conserva formato original y montaje.

Alpha 16: comprobación de documento y primer bloque antes de registrar segmento, reconciliación conservadora por ID explícitamente eliminado; no elimina documentos remotos. Caché VFS nueva. No reconstruye segmentos desconocidos ni garantiza integridad completa por prueba parcial.

Alpha 17: reconciliación por inventario completo de documentos, periódica y manual, sin borrar documentos remotos. Índice local conserva rutas existentes válidas; recuperación de documentos completos por caption. No es sincronización bidireccional completa.


## Alpha 18 (implementación experimental)
Índice local JSON atómico y diario remoto de rutas, no SQLite. Operaciones de ruta publican un registro fragmentado con marcador de commit y hash antes de confirmar el cambio local. Documentos y captions originales se conservan; un cliente Alpha 18 reconstruye rutas desde diario y documentos existentes. La sincronización periódica rechaza registros comprometidos incompletos y conflictos. No es un protocolo de edición distribuida multiusuario; usar un escritor a la vez. Cola concurrente de hasta tres trabajos, pool de 12 bloques de carga con reducción de concurrencia durante reproducción. Hash remoto previo a limpieza del staging. Historial local persistente.


Alpha 19: RC autenticado exclusivamente en 127.0.0.1 con puerto y contraseña aleatorios, consulta vfs/queue; unión con la cola interna sin duplicar por ruta. Checkpoint v2 comprimido, SHA-256, corte de ID de mensajes y respaldo local. Conserva diario v1 y documentos; reproduce operaciones posteriores al corte. Registro put para nuevos archivos segmentados. No se eliminan registros v1 en Alpha 19 hasta prueba de restauración y compatibilidad. Un escritor por canal.


## 1.0.0 — capa de presentación
HTML/CSS/JS local, sin dependencias adicionales. Estado mediante IPC existente, navegación de escritorio, métricas y explorador. Nueva carpeta usa la ruta de la unidad montada y validación de nombre/ruta antes de fs.mkdir, evitando lógica alternativa de almacenamiento. Motor, montaje, Telegram, caché y perfiles permanecen en Alpha 19. Actualizador conserva verificación de SHA-256 y permite versión numérica. La release es piloto, no certificada estable.


1.0.1: startup.cjs separa restauración de sesión, autenticación y montaje. config.startup únicamente controla el inicio con Windows. El montaje mantiene la sincronización previa y los bloqueos existentes; los fallos de montaje no provocan reautenticación. Estados públicos sin credenciales. No hay bucle de remontaje tras desmontaje manual.


1.0.2: recuperación de trabajos por checkpoint o candidatos exactos de Telegram, nunca deduce que un conjunto parcial está completo. Confirmación SHA-256 contra temporal local, persistencia previa a publicación, relectura acotada desde el byte confirmado. Actualización con pendientes inactivos solo tras verificar persistencia de manifiestos y temporales. Sin borrado remoto ni cambio de ruta de caché.


1.0.3: verificación multipart por documento en orden con hash global, lectura alternativa GramJS por rangos sin cargar archivo completo en RAM. Los errores identifican segmento, byte y código; no se intenta eludir FLOOD_WAIT. El índice confirmado conserva nombre original y referencias de partes; no se altera formato remoto ni se publican segmentos huérfanos automáticamente. Lectura de archivo de un solo documento conserva ruta anterior.


1.0.4: ReadCooldown registra el plazo máximo solicitado por Telegram, impide iniciar nuevas lecturas MTProto durante la pausa y la verificación espera antes de continuar con el mismo lector y offset. Una solicitud por flujo de verificación para reducir presión; no es un límite de Mbps. Las lecturas de reproducción no esperan dentro del servidor WebDAV: si requieren bloques remotos durante la pausa pueden fallar temporalmente. Los hashes de verificación permanecen en memoria durante la pausa; no sobreviven reinicio. No se evaden cuotas ni se cambia de sesión.


1.0.5: transfer-policy.cjs define 3 posiciones de envío y 2 de verificación, hasta 5 trabajos activos. WebDAV conserva confirmación PUT al terminar; no expone pendientes como remotos. La cola persistente permite reintentos automáticos acotados de errores transitorios, conserva marcadores de envío incierto y no reenvía a ciegas. Cooldown compartido para lecturas y bloques de envío; no cambia sesión para eludir límites. La verificación SHA-256 completa mantiene una solicitud por flujo, no reduce por sí sola concurrencia de carga. Plex conserva prioridad. Las pausas y confirmaciones inciertas pueden requerir intervención.


1.0.6: diagnostic-log.cjs recoge eventos estructurados de error, escribe registro local rotado por cantidad (500), expone informe mediante IPC restringido. Anotación de etapa y bloque no modifica políticas de reintento. Manifiesto de trabajo conserva últimos 20 eventos; historial conserva detalle. Se ignoran textos libres de excepciones y credenciales.


1.0.7: constancia de SHA-256, tamaño, referencias ordenadas de mensajes e identidad del documento antes/después de lectura completa. Reutilización exige hash local y referencias actuales iguales. Se persiste antes del índice y en nodo confirmado. WebDAV mantiene ACK posterior al commit y expone última respuesta PUT (500 rutas en memoria). La vista no oculta escritura por coincidencia de tamaño. No se modifica ruta de reproducción ni se elimina contenido remoto.


1.0.8: ajustes de presentación sin cambios en transferencia, reproducción ni almacenamiento. mountView deriva etiqueta y disponibilidad del estado real comunicado por IPC; conserva los manejadores existentes de montaje/desmontaje. Portal Telegram mediante acción IPC de destino fijo https://my.telegram.org/.


### Incidencia abierta: espera de Telegram y lecturas WebDAV (1.0.8)

Evidencia de campo: FLOOD_WAIT / RPC 420 y abortos en GET. ReadCooldown comparte el plazo en memoria y evita nuevas solicitudes protegidas antes de tiempo; un GET interactivo puede propagar la excepción, a diferencia de la verificación que espera y retoma. El catch exterior de WebDAV registra HTTP 502 incluso si se cerró la respuesta después de comenzar a transmitir. Se requiere coordinar las esperas con los plazos de Rclone/WebDAV y priorizar rangos interactivos sin evadir límites. Una espera superior al presupuesto seguro de la solicitud debe comunicarse como indisponibilidad temporal antes de enviar cabeceras; si ya se enviaron, preservar semántica HTTP y recuperar por rango. No se implementa todavía. El diagnóstico debe reconocer la clase FloodWaitError, separar abortos de errores RPC y correlacionar eventos entre capas.


### Incidencia abierta: alimentación del pipeline desde Rclone
La concurrencia de Rclone (--transfers=5) no garantiza tres envíos Telegram si los trabajos no entran a WebDAV. PUT mantiene la posición hasta el commit remoto; la admisión depende de pausa, exclusión por ruta/metadatos, capacidad y disco. La interfaz actual pierde expiry/tries/delay del VFS y no distingue todos los motivos de rechazo. Se requiere instrumentar estas fronteras y evaluar la programación con backlog elegible antes de cambiar semántica de ACK. No se debe confirmar un archivo como remoto por haberlo recibido en disco ni incrementar solicitudes para eludir FLOOD_WAIT.


1.0.9: MAX_WRITES=8 separa posiciones de PUT de MAX_JOBS=5 (3 envíos, 2 verificaciones). El PUT conserva ACK posterior a commit remoto, espera capacidad tras persistencia local, comparte promesa con planificador y libera reserva de recepción; no se cambia semántica de durabilidad ni se fuerza expiry VFS. ReadCooldown interactive reintenta bloque con presupuesto de espera de 12 s, recuperación 2/4 solicitudes antes de volver al máximo; el plazo HTTP existente sigue acotado. GET distingue espera conocida y fallo, abortos normales y respuesta iniciada. No cambia formato ni comprobación SHA-256.


1.1.0: direct.cjs indexa documentos de vídeo ajenos al protocolo Monkey Drive en raíz Telegram Direct, deduplica IDs y resuelve nombres repetidos; journal MOVE admite esta raíz y preserva referencias. Se examinan documentos antiguos no registrados incluso tras checkpoint. VFS recovery acotado usa API RC local autenticada; mantiene límites de 3 envíos/2 comprobaciones/8 PUT, no evade espera API. PUT repetido se une al mismo trabajo después de hash del cuerpo, no por tamaño. MKCOL independiente usa serialización Tree. ACK remoto y SHA-256 de cargas Windows se mantienen.


### Propuesta MultiDrive (no implementada)
La aplicación 1.1.0 usa un único contexto storage/dav/child y perfil account-ID. Antes de montar múltiples canales, separar directorios, manifiestos, índices y VFS por identidad cuenta+canal (IDs de mensaje solo únicos dentro de cada canal), conservar la identidad del canal actual y migrar con respaldo y rollback; no compartir directorios de caché de unidades. Cada unidad tendrá servidor WebDAV local, proceso Rclone y letra únicos, con presupuesto global de recursos, pausas Telegram y prioridad Plex. Una sesión autorizada puede acceder a varios canales; no se requiere otro API ID/hash por unidad. La creación/vinculación será explícita y verificada por ID, no solo nombre. No cambia formato de índice ni código en esta propuesta. Referencias: https://core.telegram.org/api/obtaining_api_id, https://core.telegram.org/api/channel, https://core.telegram.org/api/updates.


1.1.1 (rama desarrollo): SyncInventory conserva metadatos de mensajes en memoria, obtiene minId para deltas, fuerza revisión completa cada 5 min y al montar/manualmente; ediciones/borrados se reflejan en revisión completa, sin eventos en tiempo real todavía. Exportación de índice excluye secretos y constancias no transferibles; checksum detecta corrupción, no autentica. Solo lectura protege WebDAV y Rclone, pausa cola y evita publicación de checkpoint, usa caché independiente. Función channelProfile define aislamiento futuro; no se migra perfil existente. Android se diseña con TDLib/SAF, protocolo de índice compartido; ver ANDROID.md.

Importador de desarrollo: selección nativa, plan de rutas, verificación de colisiones y reserva, copia exclusiva y fsync antes de manifiesto. Usa cola existente y no requiere Rclone para recibir bytes; no confirma Telegram ni elimina origen. Preparación separada y exclusiva frente a mutaciones WebDAV, no cambia presupuesto global.


Android: módulo nativo independiente. TDLib File IDs se resuelven durante lectura de historial del canal; IDs de mensajes de servidor se derivan de IDs TDLib positivos alineados a 2^20 (validar en dispositivo). LibraryIndex reconstruye rutas, verifica checksum y referencias por tamaño, resuelve documentos y segmentos. DocumentsProvider expone raíces por canal elegido en memoria, acceso solo lectura y callbacks de rango. No se comparte sesión con Windows. Keystore cifra configuración y clave TDLib. CI independiente. No multi-montaje Windows todavía.

MultiDrive fase 1: controlador extra independiente, unidades-v1.json por cuenta con persistencia atómica y validación de ID/letra. Perfil channelProfile para extras; principal mantiene directorio legado. Solo lectura aplicada en DAV, Rclone y cola, pools y ReadCooldown compartidos, prioridad de reproducción agregada. No se comparten cachés o IDs de documento. Montajes manuales; sync manual de extras; máximo cuatro extras, pruebas reales pendientes.


1.1.2: MultiDrive.snapshot expone proyección de rutas/tamaños y métricas de unidades montadas, sin partes ni credenciales; entryPath valida ID, montaje y existencia/ruta en árbol aislado. Renderer mantiene selección de unidad y ruta separadas, historial compuesto, contadores de bibliotecas consultadas y controles específicos. IPC extraOpenEntry no acepta letra suministrada por renderer. No habilita mutaciones adicionales.


1.1.3: Tree acepta rutas válidas libres, raíz Telegram App protegida, normalización de alias legado en árbol, checkpoint, journal, captions y recuperación. rmdir se publica para carpetas vacías y se aplica al replay sin retirar documentos; hijos existentes preservan su ruta. Nuevos perfiles sin categorías iniciales. MultiDrive configurable RW/RO, caches separadas, StagePool y presupuesto de espacio compartidos por cuenta, colas por canal, VFS recovery y controles locales por unidad. Cliente Android anterior incompatible con rutas nuevas/rmdir; no modificar protocolo en producción hasta actualizar clientes. Mensajes nativos y fotos nativas pendientes.

Android 1.1.4: LinkedUnits almacena ID/título por cuenta autenticada mediante Vault AES-GCM, no multimedia ni File IDs persistidos. Recuperación tras Ready en executor, GetMe identifica ámbito, generación de sesión evita guardar resultados de otra sesión y syncLock serializa sincronizaciones. Un fallo de red no elimina vínculos. Proveedor solo expone índices consultados. Logo comparte blob original Windows; firma local separada del CI.


Windows 1.1.4: módulo plex-engine.cjs coordina recuperación y tiempos de lectura, pool compartido prioriza reproducción respecto a verificación, lote adaptativo usa lectores globales y cooldown. Caché independiente por unidad, consumidores cancelables sin cancelar otros lectores. Conservación de VFS existente y prioridad de reproducción frente a sync incremental automático. Ver PLEX_ENGINE.md.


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


## 29/12/2026 — Validación operativa y próxima etapa Recovery & Integrity
El propietario confirma reproducción desde tres PCs: Lenovo dedicado a Plex (T:), All-in-One dedicado a cargas y PC del trabajo para seguimiento y reproducción; Android 1.1.14 permite abrir y reproducir contenido. Son resultados de campo reportados, no certificación de recuperación integral. Windows: README documenta hasta 1.1.26; 1.1.27 fue aprobada previamente, publicación y versión instalada no verificadas en esta revisión. Mantener la versión funcional y un escritor por canal; no modificar motor, formatos, credenciales ni Android sin necesidad. Próxima versión: priorizar recuperación e integridad según docs/ROADMAP.md. No considerar Telegram copia única ni garantía de disponibilidad.

Diseño pendiente: servicio de auditoría y checkpoints separado del pipeline de escritura, con snapshot consistente del índice, manifiesto versionado, exportación independiente y restauración en perfil aislado. Reutilizar controles de concurrencia y prioridad Plex existentes; no introducir cambios de formato hasta comprobar compatibilidad Windows/Android.
