# Monkey Drive 1.0 — Manual de usuario
Windows x64, versión piloto. Conserva copias independientes.

## Primer inicio
Instala desde Releases y comprueba SHA-256. El instalador no está firmado. Permite la instalación oficial de WinFsp si hace falta. En Telegram, escanea el QR desde Ajustes > Dispositivos > Vincular dispositivo. Si no hay credenciales preconfiguradas, introduce el API ID y API Hash de tu aplicación Telegram. La verificación en dos pasos puede requerir contraseña. Vincula el canal existente si se detecta. No borres los mensajes técnicos.

## Explorar
En Mis archivos, abre Movies o Series, navega por las tarjetas, usa las migas de pan o Regresar y Subir nivel. Alterna cuadrícula y lista. La búsqueda abarca la ubicación actual y sus descendientes; el tamaño de las carpetas es acumulado. Nueva carpeta requiere unidad montada y estar dentro de Movies o Series. Se crea mediante Windows y el WebDAV existente. Abrir en Windows permite mover, renombrar o copiar con el Explorador; abrir un archivo utiliza su aplicación predeterminada.

## Transferencias
Inicio muestra cargas activas y pendientes conocidas. Transferencias conserva historial local. Los archivos aún abiertos por Windows pueden no aparecer. Las cargas canceladas conservan sus temporales; liberar ruta requiere desmontar. No elimines caché ni originales manualmente.

## Plex
Monta T: o una letra libre, configura una biblioteca de prueba de Plex apuntando a la ruta correspondiente y reproduce contenido autorizado. Cierra Plex antes de desmontar. La reproducción en Alpha 19 fue confirmada por el usuario; cada equipo requiere su propia validación. No hay garantía de disponibilidad o rendimiento.

## Actualizar
Finaliza cargas y desmonta antes de instalar. El actualizador de Alpha 19 solo reconoce alphas, así que el salto inicial a 1.0.0 requiere descargar manualmente el instalador desde Releases. La versión 1.0 reconoce versiones numéricas posteriores y conserva la verificación de tamaño y SHA-256. No borres el perfil de usuario.

## Recuperación
No borres el canal, documentos, mensajes de índice ni temporales. Si el índice no coincide, detén escrituras, conserva originales, usa Sincronizar y revisa Diagnóstico. Mantén un único escritor activo por canal. La compactación de Alpha 19 crea checkpoints verificados pero no elimina el diario histórico. La restauración de segmentos heredados sin manifiesto aún no está garantizada.


## Montaje automático (1.0.1)
Cada vez que se inicia Monkey Drive, recupera la sesión de Telegram, sincroniza y monta la letra configurada. No necesitas pulsar Montar. La preferencia Inicio automático solo determina si Windows abre la aplicación al iniciar sesión. Si desmontas manualmente, permanece desmontada hasta que pulses Montar o reinicies la aplicación. Si la letra está ocupada o falla la conexión, revisa el mensaje en Unidad virtual y corrige el problema. No se monta antes de iniciar sesión en Windows.


## Recuperar una carga con error (1.0.2)
Conserva los originales, los temporales y los documentos de Telegram. Pulsa Reanudar pendientes con la unidad montada. Se buscarán referencias existentes y se comprobará SHA-256; durante la comprobación puede verse descarga sin subida. Si los datos son completos y coinciden, se registra el archivo y desaparece de la cola. Si faltan datos o hay ambigüedad, se conserva el error específico. No liberes rutas canceladas ni borres archivos para forzar una recuperación. Si una versión antigua bloquea el actualizador por trabajos fallidos, cierra Plex, desmonta, sal completamente de Monkey Drive y ejecuta el instalador nuevo desde Releases sin desinstalar ni borrar datos. No fuerces el cierre durante actividad.


1.0.3: los documentos segment-N.bin son fragmentos binarios, no vídeos convertidos. No renombrar ni borrar en Telegram. Si la comprobación falla, Reanudar pendientes reintenta las referencias guardadas; se muestra segmento y byte del error. Tras comprobar SHA-256 se publica el índice que permite sincronizar otro equipo. La presencia en T: antes de confirmación puede corresponder a caché local. Comprobar en un segundo equipo y mantener un escritor por canal.


1.0.4: si aparece Esperando verificación, deja la aplicación abierta y respeta la cuenta regresiva de Telegram. El archivo no necesita volver a enviarse. La barra muestra bytes verificados, no bytes subidos. Si cierras, la siguiente verificación comienza de nuevo, conservando las referencias remotas. No pulses Reanudar repetidamente ni borres segmentos. Una pausa de Telegram también puede afectar reproducciones que necesiten leer bloques remotos.


## Transferencias masivas (1.0.5)
Copia, no cortes, mientras se valida la versión piloto. La aplicación admite hasta tres envíos y dos comprobaciones solapados. Los estados de envío, verificación y recuperación son distintos; un 100 % de envío no implica disponibilidad remota. Los fallos transitorios se reintentan automáticamente con espera visible y límite de intentos, respetando las pausas de Telegram. Los errores permanentes o ambiguos conservan los archivos y requieren revisión. No borres temporales o documentos. Reanudar pendientes permite volver a intentar errores una vez revisados. Los contadores de completados corresponden a la sesión de la interfaz, no a un lote histórico.


## Registro de fallos (1.0.6)
En Inicio o Transferencias pulsa Ver detalle junto a un archivo con error. En Diagnóstico > Registro de fallos pulsa Actualizar registro o Copiar informe. El registro persiste entre reinicios y conserva los últimos 500 eventos, sin claves ni sesiones. Incluye rutas virtuales: revisa antes de compartir. Los fallos previos a 1.0.6 no tienen detalle técnico recuperable; el siguiente intento podrá registrar la causa reconocida. UNKNOWN_ERROR significa que el código no se reconoce; comparte etapa y contexto. No borres temporales ni fuerces reenvíos para diagnosticar.


## Confirmación de transferencias (1.0.7)
Inicio distingue envío, verificación, índice, escritura Windows y espera. Confirmación Windows pendiente significa que existe archivo del mismo tamaño en índice, pero no se ha retirado la escritura Rclone. Último PUT HTTP 201/204 aceptado, 409 conflicto, 502 fallo. Constancia permite evitar otra descarga completa si hash y referencias coinciden. Archivos antiguos sin constancia pueden requerir una verificación. Si se necesita actualizar, cierra Plex, desmonta conservando pendientes y sal; no canceles ni liberes rutas. Ver detalle y Diagnóstico siguen disponibles.


## Obtener las credenciales de Telegram
1. Abre https://my.telegram.org/ e inicia sesión con el número asociado a tu cuenta y el código recibido en Telegram.
2. En API development tools, consulta tu aplicación existente o crea una si no tienes. Copia App api_id (número) y App api_hash (32 caracteres hexadecimales).
3. En Monkey Drive > Telegram, abre Configuración de aplicación Telegram, introduce ambos valores y pulsa Conectar con QR. Si el instalador tiene credenciales configuradas, omite la entrada manual.
4. En el teléfono abre Telegram > Ajustes > Dispositivos > Vincular dispositivo y escanea el QR. Si se solicita, confirma tu contraseña de dos pasos.
5. Vincula el canal existente Monkey Drive de esa cuenta. No necesitas Chat ID ni token de bot. Si no existe canal, se crea al vincular; si existen varios con el mismo nombre, no se selecciona uno a ciegas.
Documentación oficial: https://core.telegram.org/api/obtaining_api_id y https://core.telegram.org/api/qr-login. No compartas claves ni códigos.

En 1.0.8 el botón de unidad muestra Montar unidad si está desmontada y Desmontar unidad si está montada. Durante la preparación/cierre se bloquea. El montaje automático al abrir se conserva.


## Si aparece FLOOD_WAIT o HTTP 502 durante la lectura

FLOOD_WAIT es una pausa solicitada por Telegram. En 1.0.8 una lectura de Windows puede fallar temporalmente mientras la pausa está activa, aunque el archivo esté correctamente almacenado. No lo borres ni lo vuelvas a subir solo por este error. Evita repetir inmediatamente las aperturas y las comprobaciones; si se repite, reduce temporalmente la actividad simultánea (por ejemplo, detén la reproducción o espera a que finalicen cargas activas). Conserva los originales y los temporales. ABORTED puede ser una cancelación normal del cliente; UNKNOWN_ERROR acompañado de FloodWaitError y RPC 420 indica una pausa no clasificada correctamente. Desde Diagnóstico, copia el informe y anota qué operación estabas realizando (Plex, Explorador o transferencia), si el fallo se repite y si hay otra máquina utilizando el canal. Revisa rutas privadas antes de compartir. Se está evaluando una corrección del motor de lectura; no se afirma que este problema esté resuelto.


1.0.9: Inicio muestra archivos elegibles y con espera de Windows, recepción, posiciones de envío/verificación y pausa de Telegram. Un archivo recibido en disco no está confirmado remotamente. Los últimos HTTP y razones de admisión permiten distinguir cola pausada, ruta ocupada, espacio insuficiente o capacidad local. No fuerces reintentos ni borres temporales. Las pausas breves de lectura se gestionan automáticamente; pausas largas pueden interrumpir reproducción y requieren reintento del cliente. Actualiza tras terminar cargas y desmontar.


## Telegram Direct (1.1.0)
Envía un vídeo al mismo canal privado Monkey Drive desde Telegram, preferiblemente como archivo para conservar nombre y calidad. Al sincronizar, aparece en T:\\Telegram Direct (si se envía como vídeo sin nombre se genera uno). Mueve desde esa carpeta a Movies o Series con el Explorador, sin recargar bytes. Si hay cargas pendientes, espera a que termine la actividad o sincroniza cuando esté libre. No se importan mensajes de texto, fragmentos internos ni documentos que no sean vídeos. No se permite eliminar directamente desde Telegram Direct; organiza mediante movimiento. Conserva originales. La cola intenta recuperar esperas locales de Rclone sin saltar pausas de Telegram; no vuelvas a copiar los pendientes ni borres caché. Ver detalle conserva motivos de conflicto.


1.1.1 (desarrollo): envía pósteres JPG/PNG/WebP como archivo/documento en Telegram. En Mis archivos, Organizar Telegram Direct permite mover varios a una carpeta existente si no hay actividad de escritura o lectura. Exportar índice guarda un JSON nuevo fuera de la unidad; contiene rutas e IDs privados, no multimedia ni sesión. En Unidad virtual guarda Solo lectura con la unidad desmontada; usa caché separada y conserva pendientes de escritura hasta volver al modo normal. Diagnóstico consulta tamaños locales y duplicados por hash conocido, sin borrarlos. Las ediciones y borrados remotos se reconcilian en revisión completa. Funciones aún sin validación real.

Importar archivos/carpeta: entra en Movies o Series, selecciona contenido local y conserva originales. La preparación copia al spool y requiere espacio local; no es confirmación de Telegram. El lote puede quedar parcial y los trabajos preparados continuarán mediante la cola. No cerrar mientras prepara. No se importa audio ni comprimidos. Debe estar montado y sin operaciones al iniciar.

MultiDrive desarrollo: en Unidad virtual, Nueva unidad, elige letra libre y canal privado existente o crea uno con confirmación. Monta manualmente y abre en Windows. Cada adicional es solo lectura: para cargar contenido directo usa Telegram o la unidad principal. Desmonta antes de retirar el vínculo; el canal y contenido permanecen. Cierra reproductores antes de desmontar o salir. No reemplaza T: ni migra su biblioteca.

Android 1.1.1: descarga ZIP de Actions 51958262132, verifica SHA256.txt. Firma el release con tu clave local (Android Studio/apksigner) o instala debug solo en un dispositivo de prueba. Las claves debug/release pueden diferir; no mezclar instalaciones. Abre Monkey Drive, introduce credenciales de una app Telegram y autentica una cuenta de prueba, vincula un canal privado autorizado; explora Movies, Series y Telegram Direct, prueba apertura en reproductor compatible. No hay escritura móvil ni garantía de compatibilidad universal. No usar en producción hasta validación y auditoría de dependencia.


Windows 1.1.2: Inicio muestra todas las unidades vinculadas con Abrir y Montar/Desmontar. En Mis archivos selecciona T:, M: u otra unidad; pulsa Mis unidades en la ruta o Subir nivel desde su raíz para volver al selector. Sincronizar actúa sobre el canal seleccionado. Las unidades adicionales conservan solo lectura; monta para consultar su inventario. Desmonta todas antes de actualizar. Android no cambia.


1.1.3 desarrollo: las unidades nuevas solo tienen Telegram App; las existentes conservan Movies/Series. En Mis archivos selecciona la unidad y crea una carpeta en cualquier nivel incluida la raíz. Entra en una carpeta vacía y pulsa Eliminar carpeta vacía; Telegram App está protegida. Para M: desmonta, activa lectura y escritura en Unidad virtual y vuelve a montar. Envía documentos como archivo a Telegram para conservar formato; se detectan en Telegram App. Importa archivos/carpetas o usa Explorador. Mensajes nativos y fotos nativas todavía no se importan. Termina las cargas antes de desmontar adicionales; no borres cachés. Actualiza todos los equipos compatibles antes de modificar carpetas nuevas. Android 1.1.1 no es compatible con el nuevo protocolo.

Windows 1.1.4: Monkey Plex Engine automático. No requiere cambiar ajustes. Para actualizar, cierra Plex, termina cargas y desmonta todas las unidades; tras instalar, monta y prueba reproducciones. En Diagnóstico revisa caché y reintentos recuperados. La compatibilidad de audio depende también del reproductor Plex y su transcodificador.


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


## Windows 1.1.14 — Smart Duplex Engine
Base 1.1.13 (a4998f2) publicada. Dos admisiones remotas compartidas por sesión local, una plaza de envío/recuperación y una de verificación SHA-256, con publicación solo después de integridad. Preparación local independiente. Se conserva enfriamiento compartido general; diagnóstico diferencia FLOOD_PREMIUM_WAIT y FLOOD_WAIT. Se conserva detección dinámica de capacidad Premium, se consulta también al conectar. Opción local de prioridad Plex aplicable en caliente; conserva la protección previa por defecto hasta que el usuario la desactive en equipos de gestión. No confunde prioridad con permisos solo lectura. Ajustes, unidades, transferencias, actualizaciones y navegación renovados; Ajustes al pie. Actualización verifica hash y desmonta todas las unidades si no hay lecturas/escrituras activas y los pendientes son conservables. No fuerza cierre ni borra caché. No crea conexiones MTProto adicionales ni garantiza 1 Gbps. Pendiente CI y validación real de velocidad, interfaz y actualización en Windows.

Validación adicional: filtros de transferencias agrupadas, contadores globales y bloqueo temporal de recuperación durante desmontaje de actualización. Historial persistente principal se mantiene; no se fusionan historiales de unidades desconectadas.


## Windows 1.1.16 — Paridad multiunidad y recuperación de rutas
Capturas del propietario: U: RW con WebP verificado y tres trabajos cancelados, IMPORT_CONFLICT. Importador diferenciaba mal conflictos; toda selección era rechazada y Liberar ruta solo existía para principal desmontada. Se unifica control de pausa/reanudación/prioridad/cancelación/restauración/liberación por ID de unidad montada RW. Canceladas visibles en Inicio y Transferencias, separadas de pendientes activos. Restaurar conserva temporal, hash y referencias, verifica tamaño y hash previo si existe, respeta pausa global y cooldown; no publica sin SHA-256. Liberar requiere confirmación, ausencia de escritura VFS y operaciones activas en esa unidad, consulta fresca Rclone y guarda historial; elimina temporal cancelado explícitamente, no documentos Telegram. Si Rclone conserva una copia, restaurar primero; no se elimina la caché. Importación muestra rutas y motivos y permite omitir conflictos explícitamente, sin reemplazos, conservando originales y revalidación. VFS sin manifiesto aún no tiene controles individuales; se informa. Android, formatos y roles intactos. Pendiente CI y prueba real U:/T:.
