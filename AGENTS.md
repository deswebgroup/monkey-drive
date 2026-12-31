# Monkey Drive · almacenamiento y reproducción

Repositorio **deswebgroup/monkey-drive** · rama **main**. No confundir con monkey-drive1 ni con el panel web deswebgroup/monkey.tv. Base revisada el 31/12/2026 en fd09acc, Windows 1.1.31 según package.json. Comprueba por separado la versión instalada, la publicada y la de Android.

## Al comenzar cada chat

1. Lee este archivo en la raíz de la rama vigente. Identifica el repositorio, rama, último commit y cambios locales. Si hay instrucciones más específicas en la ruta afectada, léelas también. Si trabajas con los dos proyectos, consulta ambos AGENTS.md.
2. Lee los documentos indicados abajo, incluidas sus últimas secciones. Contrasta cada decisión con el código, dependencias y pruebas de la revisión actual. Distingue lo que está en GitHub de lo instalado en cada equipo. Si hay diferencias, informa qué comprobaste y conserva los datos mientras aclaras el estado.
3. Responde en español, con instrucciones prácticas. Trabaja sobre la aplicación existente en pasos pequeños. Respeta el trabajo ajeno. Usa main como referencia y destino habitual de cambios solicitados. Revisa el diff antes de publicar. No actives automatizaciones nuevas, despliegues ni lanzamientos por iniciativa propia.
4. Para un módulo nuevo o rediseño importante, presenta primero una propuesta visual y espera aprobación. Para correcciones puntuales solicitadas, procede directamente. Conserva identidad, accesibilidad, navegación por teclado, mensajes claros y estados visibles de carga, éxito y error.
5. Prueba en aislamiento. Antes de operaciones importantes prepara respaldo recuperable y plan de reversión. Requiere autorización explícita para acciones destructivas sobre datos reales. Mantén secretos y datos personales fuera de Git, capturas, registros y respuestas.
6. Al cerrar una tarea importante, actualiza continuidad, arquitectura, cambios, pendientes y operaciones según corresponda. Corrige este archivo si cambian las reglas o la infraestructura. Informa archivos y commit, decisiones, pruebas y resultados, qué se desplegó, qué se validó en equipo real y qué queda pendiente. Incluye pasos manuales solo cuando hagan falta.

## Cómo se relacionan los equipos

- El **Lenovo con Windows** ejecuta Plex Media Server. Plex lee las bibliotecas locales y puede acceder a Monkey Drive mediante la letra configurada, habitualmente T:. Comprueba que la sesión que ejecuta Plex vea la unidad después de reiniciar.
- El operador sitúa **Tuner** en el Lenovo para pruebas de canales 24/7 y listas IPTV autorizadas. Antes de intervenir, verifica allí el nombre exacto del software (posible Tunarr), versión, puerto, origen y enlace con Plex. La instalación local y una parrilla en emisión son estados distintos. No des por validada la integración.
- **Monkey Drive** proporciona archivos bajo demanda desde Telegram. El All-in-One se dedica a cargas y el PC de trabajo a seguimiento y reproducción, según el operador. Prioriza la reproducción del Lenovo.
- **Monkey Cloud** administra accesos desde la VPS y consulta Plex por una conexión privada. Los archivos y el tráfico de reproducción de Drive permanecen fuera de la VPS. No montes T: en Cloud ni traslades medios. Mantén separados almacenamiento, permisos comerciales y programación de canales.
- Si falla una reproducción, comprueba primero la lectura de la ruta desde el Lenovo, luego la reproducción directa en Plex y después los permisos de la cuenta. Si solo falla un canal, revisa su fuente y programación local. Evita cambios de saldo, invitaciones o reconstrucciones de índices como prueba.

## Qué leer y dónde intervenir

Lee README.md, docs/CONTINUIDAD.md, docs/ARCHITECTURE.md y docs/ROADMAP.md hasta el final. Localiza la prioridad del 29/12/2026 y las correcciones posteriores. Las notas Alpha y las versiones anteriores explican decisiones históricas. Sigue el flujo afectado desde la interfaz hasta almacenamiento y sus pruebas.

| Componente | Responsabilidad |
| --- | --- |
| package.json y package-lock.json | Node.js 22 o posterior, Electron, Telegram, pruebas y empaquetado Windows x64 con NSIS. Preserva appId club.monkey.drive, perfil y compatibilidad de actualización. |
| src/desktop/main.cjs | Proceso principal, IPC, sesión, unidades, sincronización, notificaciones, bandeja y actualizaciones. |
| src/desktop/index.html y renderer.js | Interfaz, filtros, selección, actividad y mensajes por unidad. |
| src/auth/ | Autenticación y bóveda local. Protege sesión, QR, códigos, segundo factor y credenciales de API. |
| src/storage/ | catalog.cjs y tree.cjs mantienen el índice y el árbol. queue.cjs gestiona transferencias. telegram.cjs accede al canal. dav.cjs sirve WebDAV local. permanent-delete.cjs protege el borrado. |
| test/ | Pruebas aisladas, incluidos escenarios de eliminación en test/delete-1130.test.cjs. |

## Operación y diagnóstico

- Windows x64 expone una unidad virtual mediante WinFsp y rclone sobre WebDAV local. Plex solicita rangos de archivos y Drive recupera los documentos o segmentos autorizados del canal privado de Telegram. Comprueba las raíces Movies y Series, letra, unidad, cuenta y canal antes de diagnosticar. No presupongas que todos los equipos usan las mismas rutas.
- Mantén WebDAV restringido al equipo local y valida mensajes IPC, rutas y permisos. Conserva el aislamiento entre unidades. Evita exponer sesiones, datos de canal o rutas privadas en diagnósticos. No incorpores al cliente ventas ni credenciales de administración de Cloud.
- En cargas distingue escritura local, cola, transferencia, verificación y confirmación remota. Conserva originales y datos pendientes. Antes de actualizar, desmontar o limpiar caché verifica escrituras abiertas y trabajos en curso. Respeta las pausas por ruta y evita bloquear cargas nuevas con una pausa antigua. Mantén lectura, búsqueda temporal y reanudación durante cargas.
- Sincronización en 1.1.31. La solicitud manual en reposo recorre el canal completo para conciliar bajas externas. Informa unidad, tipo de recorrido, avance, resultado y hora. Si Telegram aplaza, distingue espera de trabajo activo. El límite local de espera activa de 120 segundos no acorta la restricción remota. Respeta el plazo y evita reintentos en bucle. La causa de la espera reportada de 150 minutos sigue sin demostrarse. Comprueba la notificación de Windows con la ventana minimizada y los permisos del sistema.
- **Eliminar** exige ruta visible y confirmación explícita. Distingue lectura abierta, escritura de Windows y transferencia pendiente. Verifica canal, documentos y todos los segmentos. Bloquea nuevas lecturas de la ruta durante la operación. Si cambia el árbol, descarta el recorrido obsoleto dentro de Tree.change. Nunca programes un borrado automático, ocultes un fallo parcial ni restaures una entrada desde un índice anterior. Reinstalar no recupera bytes borrados.

## Prioridad del propietario

Mantén congeladas las nuevas modalidades y funcionalidades hasta implementar y validar las dos protecciones siguientes. Se permiten correcciones críticas de seguridad y estabilidad y el trabajo necesario para esta etapa. Conserva cargas, Plex y Android. El roadmap las marca pendientes. Verifica avances posteriores antes de iniciar desarrollo.

1. **Monkey Backup.** Canal privado secundario de otra cuenta, inicialmente gratuita. Cuenta principal con permisos mínimos de publicación. Copia incremental e idempotente de archivos confirmados, reintentos, conciliación y cobertura por archivos y bytes. Prioriza Plex y usa preferiblemente el All-in-One. Valida referencias independientes, archivos de más de 2 GB, segmentos y lectura secundaria después de eliminar un original sintético autorizado. No propagues borrados ni sobrescrituras destructivas. Respeta límites de Telegram.
2. **Recovery & Integrity.** Puntos de control consistentes y versionados con rutas, tamaños, hashes disponibles, segmentos y referencias de ambos canales. Exportación cifrada independiente sin sesiones ni secretos. Retén el último respaldo válido. Prueba auditoría, simulación, pérdida de índice, interrupción, segmento ausente, recuperación en perfil aislado y montaje para Plex. Un manifiesto conserva metadatos. La recuperación de contenido requiere bytes disponibles. Conserva copia externa de lo irremplazable porque ambos canales dependen de Telegram.

Para levantar la congelación documenta pruebas automatizadas, recuperación real, cobertura y limitaciones de ambas protecciones y obtén aprobación del propietario.

## Validación y lanzamiento

1. En un entorno aislado con Node.js 22 o posterior ejecuta `npm ci` y `npm test`. Comprueba más de 10 GiB libres en el volumen temporal para las pruebas WebDAV. Para cambios de rendimiento usa `node test/bench-upload.cjs` con datos sintéticos.
2. En Windows comprueba montaje tras reinicio, lectura parcial y salto en Plex, carga y verificación, sincronización concurrente, pausa, reanudación y reconexión. Para eliminación usa solo material desechable autorizado, cancela primero y después confirma y resincroniza. Verifica que no reaparezca ni afecte a otras unidades.
3. Para un lanzamiento solicitado revisa versión, configuración privada de compilación y actualizador. El comando Windows es `npm run dist:win`. Comprueba instalador, SHA-256, perfil conservado y versión instalada. Reporta por separado pruebas simuladas, canal real, Lenovo, Android y publicación.
