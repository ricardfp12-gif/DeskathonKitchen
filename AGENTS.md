# AGENTS.md — FogónAI (Sistema Operativo Agéntico para Dark Kitchens)

## 1. Propósito del Proyecto
**FogónAI** es un sistema operativo completo de punta a punta para dark kitchens y restaurantes en México, diseñado para **Deskathon**.
Una persona sin conocimientos técnicos ni financieros monta su cocina con el **asistente paso a paso `/montar`** (Identidad → Menú → Equipo → Lanzamiento → Operación; ver ADR-002). También existe el **modo exprés** en `/`: un formulario de 4 campos con el que un pipeline de **agentes autónomos con herramientas reales (Function Calling)** construye y despliega toda la operación en segundos:
- Menú costeado con escandallo real, empaque, merma y precio diferenciado para delivery (+28%).
- Menú profesional en PDF descargable (generado con PDFKit).
- Tienda pública en vivo (`/tienda/:slug`) con carrito, control de agotados, cobro real en **Stripe (Test Mode)** y pedido formateado por **WhatsApp (`wa.me`)**.
- Sistema operativo completo: **Caja (POS)** con impresora térmica ESC/POS, **Comandero (KDS)** con cronómetros vivos y alertas de atraso, y **Panel Administrativo** con gastos fijos, compras de insumos, switch de agotados y análisis financiero del Agente Ops.

## 2. Reglas Estrictas (No Negociables)
1. **PROHIBIDO PONER CAJA DE CHAT:** Este producto NO es un chatbot. No existen inputs de chat ni burbujas conversacionales. Toda interacción de IA ocurre mediante formularios operativos, botones de acción y ejecución visible de agentes vía Server-Sent Events (SSE).
2. **Cero placeholders ni datos falsos sin persistencia:** Todos los módulos leen y escriben en la base de datos (PostgreSQL si `DATABASE_URL` responde; si no, SQLite persistente en `data/`). Los PDFs se generan en disco, los pagos crean sesiones reales en Stripe Test Mode (con fallback limpio documentado si falta la key), y los pedidos de Tienda/POS llegan en tiempo real al KDS.
3. **Idioma y Moneda:** Interfaz 100% en **español de México** (lenguaje claro, directo, de cocina y negocio real). Todos los precios y montos en **MXN ($)**.
4. **Cálculos financieros deterministas:** Ningún modelo de lenguaje calcula precios ni márgenes a ojo. Toda matemática de escandallo, empaque, comisiones de delivery (+28%), punto de equilibrio y utilidad neta vive en `src/tools/finanzasTool.js`.
5. **Resiliencia en demo:** Si `GEMINI_API_KEY` no está configurada o falla la red, el orquestador usa un motor estructurado local que mantiene el 100% de la funcionalidad y calidad de salida.

## 3. Mapa de Documentación (`docs/`)
Antes de modificar código o arquitectura, consulta:
- **[`docs/producto.md`](docs/producto.md):** Flujo de usuario completo, definición de los 4 agentes con herramientas y especificación funcional de los 5 módulos operativos.
- **[`docs/design.md`](docs/design.md):** Centro de mando oscuro (tokens en `public/css/fogon.css`), tienda inmersiva, tipografías `Plus Jakarta Sans` + `JetBrains Mono`, motion compartido.
- **[`docs/adr/001-arquitectura-pos-agentes.md`](docs/adr/001-arquitectura-pos-agentes.md):** Decisiones técnicas (Node/Express/PostgreSQL o SQLite/EJS/Tailwind, PDFKit, Stripe SDK, `wa.me`, Web Serial API ESC/POS + fallback `@media print 80mm`).
- **[`docs/adr/002-asistente-paso-a-paso.md`](docs/adr/002-asistente-paso-a-paso.md):** Asistente `/montar` de 5 pasos.
- **[`docs/adr/003-traza-agentes-y-deska.md`](docs/adr/003-traza-agentes-y-deska.md):** Traza visible de herramientas, demo de 1 clic e integración Deska.
- **[`README.md`](README.md):** Presentación pública, instalación y despliegue.

## 4. Estructura del Código
- `server.js`: Punto de entrada Express, inicialización de tablas DB y montaje de rutas.
- `src/config/db.js`: Pool PostgreSQL (`pg`) y creación automática de esquema al arrancar.
- `src/config/seed.js`: Negocio demo `brazas-del-barrio` + pedidos del día (idempotente, corre al arrancar; `DEMO_SEED=false` lo apaga).
- `src/agents/orchestrator.js`: Pipeline agéntico con streaming SSE: eventos `step` (estado del agente) y `tool` (cada herramienta, archivo, tabla o API ejecutada).
- `src/agents/opsAgent.js`: Agente Analista Operativo (punto de equilibrio, alertas de merma/agotados y salud financiera).
- `src/tools/`: Herramientas reales (`finanzasTool.js`, `pdfTool.js`, `stripeTool.js`, `whatsappTool.js`).
- `src/routes/`: Rutas de los 5 módulos (`onboarding`, `store`, `pos`, `kds`, `admin`), el panel diario `panel.routes.js`, el asistente `wizard.routes.js` (`/montar/...`) y la integración Deska `deska.routes.js` (`/deska`, `/api/acciones/*`).
- `src/views/montar-*.ejs` + `partials/wizard-open.ejs` / `wizard-close.ejs`: pantallas del asistente con riel de pasos y vista previa móvil en vivo.
- `src/views/`: Plantillas EJS limpias y responsivas.
- `deska-panel/`: Community Panel de Deska (panel.json, SDK `window.deska`, 4 acciones de agente). Su fórmula debe coincidir con `finanzasTool.js`.
- `public/js/thermalPrinter.js`: Conector Web Serial API (ESC/POS 58mm/80mm) + fallback de impresión térmica 80mm.
