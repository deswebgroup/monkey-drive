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
- [ ] CI, recuperar 16 pendientes, validar S01E11/E12 y temporada completa desde Lenovo.
