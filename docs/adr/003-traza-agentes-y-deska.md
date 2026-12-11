# ADR-003: Traza visible de agentes, demo de 1 clic e integración Deska

## Estado
Aceptado — implementado.

## Contexto
El jurado evalúa sin presentación en vivo: con la demo pública y un video de 2 minutos. Tiene que ver en pantalla que los agentes **ejecutan** herramientas y no solo responden texto, y tiene que poder probar todo sin capturar datos. Además, hay puntos extra si FogónAI funciona como Community Panel de Deska.

## Decisión
1. **Evento SSE `tool`** en `ejecutarPipelineNegocio()`, aparte de `step`. Por cada llamada real se emite `{ agent, tool, detail }`: propuesta de carta (Gemini o motor local), `finanzasTool.calcularCosteoPlatillo` por platillo, `INSERT` en `businesses` / `menu_items` / `fixed_expenses`, `qrcode.toFile`, `wa.me`, estado de Stripe, `pdfTool.generarMenuPDF` (ruta y tamaño) y `calcularPuntoEquilibrio`. Una pausa de 140 ms entre eventos hace legible la bitácora; el trabajo ya ocurrió antes de emitirlos.
2. **El modo exprés genera el QR como archivo** (`public/qr/<slug>.png`) y la pantalla final lo muestra con botones a Panel, Tienda, Caja, Cocina, PDF, QR y WhatsApp.
3. **Demo de 1 clic**: el botón "Probar con un negocio de ejemplo" llena y envía el formulario. Al arrancar, `prepararDemo()` asegura el negocio `brazas-del-barrio` y 4 pedidos del día en distintos estados del KDS. Es idempotente y corre con PostgreSQL o SQLite; `DEMO_SEED=false` lo desactiva.
4. **Deska** se integra sin tocar los módulos existentes (`deska.routes.js`): panel embebible `/deska`, manifiesto `/deska/manifest.json` y acciones REST con CORS (`crear-cocina`, `resumen/:slug`, `agotado`). `crear-cocina` reutiliza el mismo pipeline y devuelve su traza completa.
5. `app.set('trust proxy', true)` para que el QR y las URLs públicas usen `https` detrás del proxy del hosting. `PUBLIC_URL` tiene prioridad si existe.

## Consecuencias
- El formato exacto de manifiesto que pide Deska no estaba documentado en el repo. Si Deska exige otro esquema, solo hay que adaptar `/deska/manifest.json`, porque las acciones ya existen.
- Los endpoints de acciones no tienen autenticación (demo de concurso). Antes de producción hay que agregar una API key.
