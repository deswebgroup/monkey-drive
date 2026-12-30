# Seguridad
Nunca registrar secretos, códigos QR, tokens ni sesiones en logs o Git. Guardar sesión con protección Windows DPAPI y ACL del usuario de ejecución. API propia, revocación desde Telegram, sin credenciales compartidas. No exponer WebDAV a LAN o Internet. Validar rutas Windows y evitar traversal; limitar tamaño de peticiones, caché y concurrencia. No usar la VPS. Respetar límites y términos de Telegram; no eludir restricciones. Usar medios propios o autorizados. Verificar dependencias y conservar avisos legales. Conservar respaldo independiente de archivos e índice. Sin borrado automático de originales. Pruebas aisladas y sin cambios en Plex productivo.

Actualizador Alpha 6: sin tokens, solo repositorio fijo, HTTPS, digest de GitHub y comprobación antes de abrir EXE; no sustituye firma Authenticode. Revisar historia completa, releases, artefactos y secretos antes de cambiar visibilidad. No publicar otros repositorios ni credenciales.


Alpha 18: no borrar manualmente caché ni staging. La confirmación de un trabajo requiere lectura remota y hash SHA-256; Rclone puede aceptar la escritura local antes de subirla, por lo que no se debe cortar el único original. El registro de rutas se guarda en el mismo canal privado y no modifica los documentos. No utilizar varios escritores concurrentes desde equipos distintos. Los registros con hash incorrecto o conflicto detienen la reconciliación.


Alpha 19: no guardar API ID/hash en Git. Configuración opcional en build mediante TELEGRAM_API_ID / TELEGRAM_API_HASH, o archivo privado local telegram-app.json; cada sesión sigue protegida por DPAPI. El API hash incluido en un instalador puede extraerse: no distribuir un build con credenciales privadas como artefacto público sin aceptar ese riesgo. Sin valores configurados, continúa disponible la entrada manual. RC usa credenciales efímeras y loopback; no exponerlo a la red. Checkpoint sin borrado de registros históricos en esta alpha.


## 1.0.0
Se mantiene CSP, aislamiento de contexto, sandbox, autenticación y DPAPI. La nueva acción de carpeta valida nombre y padre y escribe únicamente mediante la unidad montada; no cambia almacenamiento. No se incluye API Hash en código. Distribución piloto sin firma; conservar respaldos y no operar con escritores simultáneos. No se garantiza uso productivo sin validación adicional.


1.0.2: la recuperación exige SHA-256 completo, no se acepta solo nombre, presencia en Telegram o tamaño. Mantiene temporales en error, no borra documentos remotos. Mensajes de error por códigos y etapas sin exponer secretos. Actualizar con pendientes detenidos requiere comprobar manifiesto y tamaño local, sin eliminar datos del usuario.


1.0.5: se conserva SHA-256 completo antes de confirmar PUT y limpiar temporales. Un envío de documento sin respuesta definitiva queda marcado como incierto; el reintento busca referencias existentes y no vuelve a enviar a ciegas. No se cambia cuenta, canal, sesión ni se borran remotos. Reintentos acotados y pausas de Telegram respetadas.


1.0.6: diagnóstico estructurado por lista permitida; no almacena texto libre de excepciones, stack, URL, peticiones, credenciales ni datos de sesión. Rutas virtuales pueden contener nombres privados; el usuario controla la copia del informe. Sin telemetría externa. Registro local limitado a 500 eventos y 20 fallos por trabajo.


1.0.7: no se acepta nombre/tamaño como prueba de identidad. Reutilizar SHA-256 exige hash local y referencias exactas (incluidos IDs de documentos); si cambian, se verifica otra vez. No se borran documentos ni temporales sin confirmación. Limpieza fallida mantiene manifiesto.


1.0.8: el tutorial no incluye credenciales reales. La apertura del portal utiliza una acción IPC sin parámetros de URL, con destino HTTPS fijo y validación de origen existente. Se mantiene CSP y bloqueo de navegación externa en la ventana Electron.


1.0.9: margen de recepción limitado a ocho PUT, reserva de disco y fsync previos al manifiesto; no confirma escritura antes de verificar e indexar. No adelanta esperas de VFS o Telegram, no usa sesiones alternativas. Diagnóstico conserva códigos permitidos, no secretos ni datos crudos.


1.1.0: importación directa limitada a vídeos de canal vinculado, nombres seguros y sin ejecución de contenido; referencia remota no equivale a SHA-256 comprobado contra original. PUT repetido requiere identidad de bytes y commit, no ACK prematuro. RC autenticado en loopback, operación de elegibilidad acotada; no se cambian sesiones, no se eliminan remotos ni caché.


1.1.1 desarrollo: exportación de metadatos sin sesión, no subir respaldo a público. Solo lectura bloquea PUT/MOVE/MKCOL/DELETE y publicación de índice; cola conservada. Pósteres se importan como documentos, no ejecución. Sin migración ni limpieza destructiva. Android requerirá Keystore y autenticación independiente, no credenciales empaquetadas en Git.

Importador: no sigue enlaces simbólicos, rechaza selección en unidad virtual, valida nombres y destinos, no sobrescribe ni corta originales; reserva de disco y persistencia antes de cola. No almacena rutas fuente en manifiestos.

Android inicial: app sin backup, tráfico claro deshabilitado, vault AES-GCM con clave Android Keystore, TDLib base cifrada, proveedor protegido por MANAGE_DOCUMENTS y URI grants, solo lectura. APK sin firma en CI de desarrollo. AAR TDLib comunitaria fijada a 0.1.1; requiere auditoría de procedencia, SBOM y verificación binaria antes de producción. No usar cuenta de producción para el primer piloto; no introducir secretos en Git.

MultiDrive fase 1: selección explícita de canal privado por ID; perfiles y cachés aislados; sin sesiones adicionales para evadir cuotas. Solo lectura en adicionales, no borra canal al retirar vínculo. Aislamiento de cuenta/canal y pruebas de montaje real pendientes.


1.1.2: apertura adicional valida ID de canal vinculado, montaje y ruta presente en su índice; letra derivada del vínculo local, no de entrada externa. Proyección de árbol sin IDs de documentos ni secretos. No se habilitan escrituras adicionales ni cambios de sesión.


1.1.3: carpeta Telegram App protegida; eliminación de directorios vacíos con confirmación y sin borrar mensajes remotos. Archivos generales se guardan como datos, no se ejecutan automáticamente. Se conserva modo solo lectura previo; habilitación RW explícita en unidad desmontada. Validar permisos, presupuestos compartidos y conservación de pendientes antes de distribuir. No almacenar documentos personales sensibles sin cifrado de contenido adicional: canales Telegram ordinarios no son cifrado extremo a extremo.

Android 1.1.4: vinculaciones cifradas por cuenta y no expuestas hasta GetMe; comprobación de generación antes de persistir. Firma APK fuera de GitHub; script no recibe contraseñas por parámetros, comprueba hash del artefacto y firma final, conserva keystore. AAR comunitaria todavía requiere revisión.


Firma Android: [registro y custodia de firma](FIRMA_ANDROID.md). La huella pública registrada es referencia para comprobar futuras APK; comparar tras cada firma. La clave privada permanece exclusivamente bajo custodia del propietario; respaldo cifrado recomendado. No subir JKS/keystore/contraseñas. No confundir verificación de firma con auditoría de seguridad.

Windows 1.1.4: se preserva integridad de bloques y verificación SHA-256, límites de concurrencia y espera impuesta por Telegram; sin eludir cuotas. Caché local puede conservar datos 12 h y sigue sujeta a límites flexibles de Rclone. No almacenar ni publicar secretos en diagnóstico.


## 29/12/2026 — Validación operativa y próxima etapa Recovery & Integrity
El propietario confirma reproducción desde tres PCs: Lenovo dedicado a Plex (T:), All-in-One dedicado a cargas y PC del trabajo para seguimiento y reproducción; Android 1.1.14 permite abrir y reproducir contenido. Son resultados de campo reportados, no certificación de recuperación integral. Windows: README documenta hasta 1.1.26; 1.1.27 fue aprobada previamente, publicación y versión instalada no verificadas en esta revisión. Mantener la versión funcional y un escritor por canal; no modificar motor, formatos, credenciales ni Android sin necesidad. Próxima versión: priorizar recuperación e integridad según docs/ROADMAP.md. No considerar Telegram copia única ni garantía de disponibilidad.

La recuperación de metadatos no recupera bytes eliminados de Telegram. Mantener copia independiente de contenido irremplazable; respaldos cifrados, acceso mínimo, sin tokens/sesiones, pruebas de restauración periódicas. Auditoría de solo lectura por defecto; no limpiar mensajes ni caché como reparación automática.


## Prioridad obligatoria — Monkey Backup y puntos de control (29/12/2026)
Decisión del propietario: congelar nuevas modalidades y desarrollos funcionales hasta implementar y validar ambas funciones de protección. Solo se permiten correcciones críticas de seguridad/estabilidad y trabajo necesario para esta etapa. Esta directiva prevalece sobre roadmaps anteriores; conservar motor de carga, Plex y Android funcionales.
1. Monkey Backup: canal privado secundario propiedad de otra cuenta Telegram (inicialmente gratuita), con la cuenta Premium principal como administradora de publicación con permisos mínimos, sin gestión de administradores ni borrado cuando sea posible. No comprar otro Premium sin necesidad comprobada. Validar copia directa entre canales de documentos, incluidos >2 GB y segmentados, referencias independientes, lectura desde cuenta secundaria y supervivencia a eliminación del original mediante datos de prueba autorizados. Respetar cuotas y permisos; no usar cuentas para evadir restricciones. Backlog persistente incremental e idempotente de archivos existentes y nuevos confirmados, reintentos, reconciliación, cobertura por archivos/bytes y verificación de integridad. No propagar eliminaciones ni sobrescrituras destructivas. Prioridad Plex; ejecutar preferentemente en All-in-One. Si copia directa no es viable, evaluar transferencia controlada sin prometer rendimiento.
2. Recovery & Integrity: puntos de control consistentes, versionados, con manifiesto de rutas, tamaños, hashes disponibles, segmentos y referencias de ambos canales; exportación cifrada independiente de Telegram sin sesiones ni secretos; retención del último respaldo válido, auditoría rápida y profunda, historial, restauración simulada y recuperación en perfil aislado/solo lectura. Probar instalación limpia, pérdida de índice, segmento faltante, interrupciones, recuperación desde cuenta secundaria y montaje T: compatible con Plex. No confundir copia de metadatos con copia de bytes; ambos canales dependen de Telegram, conservar copia externa de contenido irremplazable.
Puerta de salida: ambas funciones implementadas, pruebas automatizadas y recuperación real documentadas, cobertura y limitaciones visibles, aprobación del propietario antes de retomar nuevas modalidades. Estado: pendiente de desarrollo; no se han creado canales ni cambiado código. Leer esta sección al iniciar cualquier nueva tarea, incluida continuidad con Astra u otra conversación.
