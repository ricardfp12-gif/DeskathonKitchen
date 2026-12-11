# ADR-002: Asistente "Monta tu cocina" paso a paso

## Estado
Aceptado — implementado (5 pasos).

## Contexto
El formulario de 4 campos genera todo con IA, pero el cocinero informal no puede corregir su menú, su marca ni validar su equipo antes de vender. Necesitamos un flujo guiado y editable sin romper la regla de "cero chat".

## Decisión
1. **Flujo de 5 pasos en `/montar`** (Identidad, Menú, Equipo, Lanzamiento, Operación) con riel de progreso y vista previa móvil en vivo. El modo exprés de `/` se conserva.
2. **La IA hace el borrador y el humano edita.** `generarBorradorCarta()` en `orchestrator.js` reutiliza los agentes sobre un negocio ya creado; el editor manual usa `costearConPrecio()` en `finanzasTool.js`, así que los cálculos siguen siendo deterministas.
3. **Estado persistente** con columnas nuevas en `businesses`: `cuisine_type`, `brand_color`, `brand_initials`, `wizard_step` y `equipment_json` (los negocios anteriores quedan en 5, es decir, completos). Se agregan con migraciones aditivas e idempotentes en `db.js`, tanto en PostgreSQL como en SQLite.
4. **QR generado en el servidor** con el paquete `qrcode` (paso 4), sin servicios externos.
5. `/dashboard/:slug` redirige (301) a `/panel/:slug`; el antiguo Centro de Mando se retiró.

## Consecuencias
- El costeo en vivo hace una llamada ligera a `POST /api/montar/costeo` (con debounce) en lugar de duplicar fórmulas en el navegador.
- Paso 4 (`/montar/:slug/lanzar`): liga pública (usa `PUBLIC_URL` si existe, si no el host de la petición), QR con el color de marca descargable en PNG 1024 px y SVG (`/api/montar/:slug/qr.png|svg`), mensaje para WhatsApp (`wa.me/?text=`) y menú PDF. La tienda `/tienda/:slug` usa `brand_color` e iniciales en su encabezado.
- Paso 5 (`/panel/:slug`, `src/routes/panel.routes.js`): accesos a Caja, Cocina, Gastos y Tienda/QR; ventas de hoy contra el punto de equilibrio; pedidos del día; "Tu primera semana" medida con datos reales (primera venta en Caja, primer pedido en línea, gastos fijos, compra de insumos); alertas del Agente Ops y escandallo. Se refresca cada 20 s con `GET /api/panel/:slug/resumen`. Si el asistente quedó a medias, `/panel` regresa al paso pendiente.
- El traductor SQLite de `db.js` ahora acepta `::int[]`; antes, cobrar en Caja, pedir en Tienda y listar la Cocina fallaban sin PostgreSQL.
- La prueba de impresión la confirma una persona ("¿salió bien?"), porque el navegador no puede saber si el papel salió legible.
