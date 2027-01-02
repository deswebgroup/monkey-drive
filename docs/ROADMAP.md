# Roadmap
- [x] Definir alcance y arquitectura inicial.
- [ ] Validar dependencias y licencias; registrar aplicación Telegram propia.
- [ ] Implementar autenticación local y prueba de lectura de un documento autorizado.
- [ ] Implementar índice y rangos; pruebas unitarias con datos sintéticos.
- [ ] Montaje Windows y biblioteca Plex de prueba privada.
- [ ] Transferencias verificadas, caché, recuperación y protección de sesión.
- [ ] Propuesta visual para aprobación, interfaz y bandeja.
- [ ] Arranque desatendido e instalador x64.
- [ ] Pruebas reales en Lenovo; medir concurrencia, integridad, reinicio y desconexión.
- [ ] Aprobar piloto antes de incorporar contenido de producción.

## Avance Alpha 2
Código inicial de autenticación, almacenamiento, WebDAV, montaje, escritorio y empaquetado incorporado. Las casillas anteriores se mantienen pendientes hasta validar cada criterio. Diseño visual aprobado; implementación no probada. No hay EXE generado.

Alpha 4: validar progreso, concurrencia, lecturas parciales, reanudación, accesos directos y reproducción real antes de aprobar piloto.

Validar archivos de 1.5 y 4 GB con cuenta estándar y Premium, memoria, integridad y recuperación a nivel documento.

Alpha 5: verificar caché, reserva, diagnóstico y prioridad por documento; completar backup remoto, deduplicación, reconexión, horarios y actualizador autenticado.


## Piloto 1.0.0
- [x] Reproducción Plex desde T: validada por usuario en Alpha 19.
- [x] CI Alpha 19: 48 pruebas superadas.
- [x] Rediseño de escritorio implementado.
- [ ] CI 1.0.0 y prueba de interfaz en Windows.
- [ ] Instalación en segundo equipo y recuperación de archivos, movimientos y sesiones.
- [ ] Prueba de tres cargas simultáneas con reproducción y recuperación tras reinicio.
- [ ] Firma de instalador, revisión de seguridad y evaluación de distribución amplia.


## 1.0.5
- [x] Separar envíos y verificación, preservar integridad y recuperación.
- [ ] Validar en Windows 39 archivos, concurrencia efectiva, rendimiento, reinicio y reproducción Plex simultánea.


## 1.0.7
- [x] Estados reales de escritura y constancia de integridad persistente.
- [x] CI definitivo 1.0.7 exitoso; usuario reporta 14 archivos cargados más rápido y estados separados.
- [ ] Confirmar recuperación de todos los pendientes, S01E11/E12 y temporada completa desde Lenovo.


## 1.0.8 y siguiente revisión de estabilidad
- [x] Cabeceras compactas, botón contextual de unidad y guía Telegram.
- [x] CI 1.0.8 exitoso e instalador publicado (51902117706).
- [x] Analizar informe de campo de 113 eventos y documentar hallazgos.
- [ ] Normalizar FloodWaitError (RPC 420), separar códigos de cancelación y RPC, correlacionar registros por operación.
- [ ] Gestionar espera de lectura con presupuesto acotado, cancelación y reanudación por rango; tratar pausas temporales sin cascada de 502.
- [ ] Adaptar concurrencia de lectura/verificación a respuestas del servidor, sin cambiar sesiones ni evadir pausas.
- [ ] Pruebas con FLOOD_WAIT de 2–10 s y pausas más largas, abortos normales, rangos parciales y verificación simultánea; verificar integridad y rendimiento real con Plex y Lenovo.


### Cola VFS / aprovechamiento de concurrencia (prioridad siguiente revisión)
- [x] Documentar captura de 32 pendientes y cero envíos mientras se verifica un archivo.
- [ ] Exponer elegibilidad, intentos y demora VFS, ocupación de recepción/transferencias/verificaciones, espacio y razones de rechazo WebDAV; distinguir espera local, API y recuperación.
- [ ] Reproducir caso de 32 pendientes con verificación lenta y comprobar que las tres posiciones de envío pueden mantenerse ocupadas cuando hay archivos elegibles y no hay pausa ni falta de recursos.
- [ ] Validar recuperación de 409/503/507 y evitar duplicados o bloqueos de PUT; conservar comprobantes y confirmación durable; probar en Windows y Lenovo con Plex.


## 1.0.9
- [x] Margen de recepción y preparación durable, unión de trabajo PUT/planificador, diagnóstico de admisión y VFS.
- [x] Reintento de bloque ante pausa breve, clasificación FLOOD_WAIT y cancelación normal.
- [ ] CI y prueba de 32 pendientes en Windows, medición de tiempos elegibles, caudal, memoria/disco y reproducción Plex simultánea. Validar pausas largas y recuperación desde Lenovo.


## 1.1.0
- [x] Telegram Direct, importación de vídeos y movimiento sin recarga.
- [x] Recuperación VFS acotada y unión de PUT repetidos.
- [ ] CI, pruebas reales de 32 archivos, diagnóstico de motivos VFS restantes y sincronización desde segundo equipo. Validar vídeos enviados desde móvil como documento y multimedia, colisiones, movimientos y reproducción Plex.


### Estado de producción y propuestas de evolución (26/12/2026)
- [x] CI y release 1.1.0; propietario adopta 1.1.0 en producción y reporta funcionamiento correcto.
- [ ] 1.1.1 propuesta: sincronización incremental, bandeja Direct con importación manual/organización sin recarga, diagnóstico de espacio/pendientes y exportación de índice con recuperación comprobable. Mantener motor estable, preparar perfiles aislados por cuenta/canal con migración reversible; alcance sujeto a aprobación y pruebas.
- [ ] 1.2.0 propuesta MultiDrive: varias letras distintas, canales privados seleccionados/creados con consentimiento, índices, cachés y colas aislados; un planificador y presupuesto API compartidos por cuenta, prioridad Plex, montaje selectivo, compatibilidad con T: existente, pruebas de reinicio, escrituras y recuperación. No se promete mayor velocidad por multiplicar canales. Modo solo lectura por equipo como protección adicional.
- [ ] Posterior: copia entre canales con referencia nueva y confirmación previa a cualquier eliminación, perfiles de cuentas independientes opcionales y auditoría de permisos. Revisar términos API, distribución y firma del instalador.


## 1.1.1 (aprobado, rama de desarrollo)
- [x] Código de Direct para vídeo/póster como documento, organizador por lotes, exportación de índice, estadísticas y solo lectura.
- [x] Incremental de nuevos mensajes con revisión completa periódica; pruebas añadidas, ejecución pendiente.
- [ ] Eventos Telegram y reconciliación inmediata de edición/borrado, restauración de índice validada, limpieza de caché segura, importador masivo directo.
- [ ] MultiDrive real con migración reversible de perfiles, presupuesto API compartido, canales aislados y pruebas de varios montajes; no habilitado todavía.
- [ ] Android: TDLib, compatibilidad de índice, SAF, lectura de rangos, CI y APK sin firma; diseño en ANDROID.md. No APK generado.
- [ ] CI de rama y validación Windows/Android antes de promover 1.1.1.

- [x] Primera implementación de importador nativo de medios por carpeta/archivos; pendiente probar Windows, lote grande y cancelación/avance durante preparación.

- [x] Código inicial Android, interfaz, autenticación, índice compatible, SAF solo lectura y CI.
- [ ] Validar compilación APK, revisar dependencia binaria, autenticar cuenta de prueba, comparar índice Windows/Android, reproducir y buscar rangos de vídeos segmentados, comprobar compatibilidad de reproductores y política de caché.
- [ ] Persistencia de raíces, QR, sincronización incremental móvil, escritura y carga móvil, MultiDrive Windows.

- [x] MultiDrive fase 1: unidades adicionales de solo lectura, selección/creación de canales privados y aislamiento de perfiles.
- [ ] Probar montajes simultáneos, prioridad Plex, reinicio, desmontaje y letras ocupadas; después evaluar escritura multicanal y automontaje.

- [x] CI Android 51958262132 exitoso; APK debug y release sin firma disponibles como artefacto de desarrollo.
- [ ] CI Windows MultiDrive 51958520550 y validación real de ambas plataformas antes de promoción.

- [x] CI Windows 1.1.1 de desarrollo 51958520550 exitoso. Propietario autoriza publicación mediante actualizador integrado.
- [ ] Confirmar CI de main, release y detección por actualizador; validación en Windows y Android real pendiente.


## Windows 1.1.2
- [x] Confirmación de campo: M: creada y montada junto a T: en 1.1.1.
- [x] Inicio multiunidad, selector y navegación por canal en Mis archivos, montaje y apertura por unidad.
- [ ] CI y prueba visual/funcional con una, dos y varias unidades, cambios de selección, sincronización y desmontaje. Mantener escritura principal y adicionales solo lectura.


## 1.1.3 aprobado
- [x] Código inicial de carpetas libres, Telegram App, eliminación vacía persistente, documentos generales y modo RW adicional.
- [ ] CI, validación de regresión en Windows, simultaneidad entre canales, prueba de migración, actualización compatible Android y soporte para mensajes de texto/fotos nativos. No promover automáticamente.

- [x] Código de compatibilidad Android 1.1.3 (rutas libres, alias, rmdir y documentos generales).
- [ ] CI Android, prueba de lectura del índice compartido y prueba real antes de usar 1.1.3 en producción.

- [x] CI Windows y Android 1.1.3 de desarrollo exitosos; promoción Windows a main autorizada, simplificación de Inicio.
- [ ] CI oficial y release Windows 1.1.3, pruebas reales de migración y escritura.

- [x] Android 1.1.4: logo original Windows, navegación, persistencia de vínculos por cuenta y paquete de firma local.
- [ ] CI Android 1.1.4, prueba de cierre forzado/reinicio y restauración, actualización con firma propia, validación de SAF.

- [x] Windows 1.1.4: Monkey Plex Engine, recuperación y caché de lectura, prioridad y diagnóstico básico.
- [ ] CI oficial y pruebas reales Plex Web/móvil, múltiples sesiones y carga simultánea. Media Optimizer FFprobe/FFmpeg queda separado.


## 29/12/2026 — Validación operativa y próxima etapa Recovery & Integrity
El propietario confirma reproducción desde tres PCs: Lenovo dedicado a Plex (T:), All-in-One dedicado a cargas y PC del trabajo para seguimiento y reproducción; Android 1.1.14 permite abrir y reproducir contenido. Son resultados de campo reportados, no certificación de recuperación integral. Windows: README documenta hasta 1.1.26; 1.1.27 fue aprobada previamente, publicación y versión instalada no verificadas en esta revisión. Mantener la versión funcional y un escritor por canal; no modificar motor, formatos, credenciales ni Android sin necesidad. Próxima versión: priorizar recuperación e integridad según docs/ROADMAP.md. No considerar Telegram copia única ni garantía de disponibilidad.

### Criterios de aceptación de la próxima versión (numeración por confirmar)
- [ ] Inventario por cuenta/canal: rutas, tamaños, segmentos, referencias, hashes existentes y estado verificado/no verificado; distinguir archivos directos sin hash original.
- [ ] Puntos de control consistentes, versionados, con manifiesto y checksum; captura atómica del índice confirmado, pendientes separados; exportación cifrada a almacenamiento independiente, sin sesiones ni secretos; retención configurable sin borrar último respaldo válido.
- [ ] Auditoría rápida de referencias y tamaños; auditoría profunda de lectura y SHA-256 cuando exista hash de origen; informar faltantes, discrepancias, inaccesibles y no verificables, sin falsos positivos de integridad. Pausable, reanudable, limitada por recursos, prioridad Plex y FloodWait.
- [ ] Restauración simulada primero, comparación de diferencias, confirmación explícita y respaldo previo; restaurar en perfil aislado, nunca borrar mensajes remotos ni sobrescribir archivos automáticamente. Reconstruir desde registros Telegram y puntos de control; reportar referencias irrecuperables.
- [ ] Exportación masiva de archivos recuperables con verificación, historial de auditorías y restauraciones, informes sin secretos. Centro de seguridad con estados reales y fecha de última comprobación.
- [ ] Prueba de instalación limpia en equipo independiente, pérdida simulada de índice, respaldo corrupto, segmento faltante, interrupción, conflictos y compatibilidad Android 1.1.14; comparar inventario y hashes, reproducción Plex durante auditoría y recuperación. Hitos sugeridos 500 GB, 1, 2, 5 y 10 TB, no límites técnicos. No publicar hasta validar regresiones y recuperación.


## Prioridad obligatoria — Monkey Backup y puntos de control (29/12/2026)
Decisión del propietario: congelar nuevas modalidades y desarrollos funcionales hasta implementar y validar ambas funciones de protección. Solo se permiten correcciones críticas de seguridad/estabilidad y trabajo necesario para esta etapa. Esta directiva prevalece sobre roadmaps anteriores; conservar motor de carga, Plex y Android funcionales.
1. Monkey Backup: canal privado secundario propiedad de otra cuenta Telegram (inicialmente gratuita), con la cuenta Premium principal como administradora de publicación con permisos mínimos, sin gestión de administradores ni borrado cuando sea posible. No comprar otro Premium sin necesidad comprobada. Validar copia directa entre canales de documentos, incluidos >2 GB y segmentados, referencias independientes, lectura desde cuenta secundaria y supervivencia a eliminación del original mediante datos de prueba autorizados. Respetar cuotas y permisos; no usar cuentas para evadir restricciones. Backlog persistente incremental e idempotente de archivos existentes y nuevos confirmados, reintentos, reconciliación, cobertura por archivos/bytes y verificación de integridad. No propagar eliminaciones ni sobrescrituras destructivas. Prioridad Plex; ejecutar preferentemente en All-in-One. Si copia directa no es viable, evaluar transferencia controlada sin prometer rendimiento.
2. Recovery & Integrity: puntos de control consistentes, versionados, con manifiesto de rutas, tamaños, hashes disponibles, segmentos y referencias de ambos canales; exportación cifrada independiente de Telegram sin sesiones ni secretos; retención del último respaldo válido, auditoría rápida y profunda, historial, restauración simulada y recuperación en perfil aislado/solo lectura. Probar instalación limpia, pérdida de índice, segmento faltante, interrupciones, recuperación desde cuenta secundaria y montaje T: compatible con Plex. No confundir copia de metadatos con copia de bytes; ambos canales dependen de Telegram, conservar copia externa de contenido irremplazable.
Puerta de salida: ambas funciones implementadas, pruebas automatizadas y recuperación real documentadas, cobertura y limitaciones visibles, aprobación del propietario antes de retomar nuevas modalidades. Estado: pendiente de desarrollo; no se han creado canales ni cambiado código. Leer esta sección al iniciar cualquier nueva tarea, incluida continuidad con Astra u otra conversación.

## 01/01/27 · Estabilidad Windows 1.1.32
- [x] Aislar espera del índice y probar WebDAV por rangos con Telegram simulado.
- [ ] Validar T: en Lenovo, dos episodios, salto, concurrencia, sincronización en reposo y diagnóstico de esperas. Continúa la prioridad de Monkey Backup y puntos de control.
