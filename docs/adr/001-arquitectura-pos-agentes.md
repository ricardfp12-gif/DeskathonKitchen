# ADR-001: Arquitectura de Sistema Operativo POS + Pipeline de Agentes

## Estado
Aceptado — Implementación base para Deskathon (40 horas).

## Contexto
Necesitamos construir en tiempo récord un sistema operativo completo para dark kitchens que sea:
1. 100% funcional de punta a punta (sin mocks vacíos).
2. Rápido de desplegar y resistente a fallos de red o falta de API keys durante la demo.
3. Capaz de conectar agentes autónomos con herramientas deterministas reales, pagos, PDFs e impresión térmica.

## Decisiones Técnicas

### 1. Stack Web: Node.js + Express + PostgreSQL (`pg`) + EJS + Tailwind CSS (CDN)
- **Por qué:** Un solo proceso Node.js sirve tanto la API como las vistas renderizadas en servidor (EJS) con interactividad ligera en JavaScript vanilla. Esto elimina pasos complejos de build/bundling, acelera el desarrollo en hackathon y garantiza carga instantánea en móviles (Tienda) y tablets (POS/KDS).
- **PostgreSQL (`pg`):** Persistencia relacional real para negocios, platillos, órdenes, ítems de orden, gastos fijos y compras de insumos. Al iniciar `server.js`, `db.js` ejecuta `CREATE TABLE IF NOT EXISTS` para que el sistema arranque listo sin migraciones manuales.

### 2. Orquestación Nativa de Agentes con Herramientas Deterministas en JS + SSE
- **Por qué:** En lugar de frameworks pesados, implementamos un orquestador explícito (`src/agents/orchestrator.js`) que coordina 4 agentes especializados y transmite cada paso en tiempo real al navegador mediante **Server-Sent Events (SSE)**.
- **Separación IA vs. Matemáticas:** Gemini (`@google/genai` o fetch a Gemini API) genera la creatividad culinaria (nombres, descripciones, categorías, ingredientes base), mientras que `finanzasTool.js` ejecuta todas las fórmulas de escandallo, merma, empaque, margen y sobreprecio delivery (+28%) en JavaScript determinista. Si no hay `GEMINI_API_KEY`, el sistema cae automáticamente a un generador estructurado de alta calidad.

### 3. Generación de PDFs con PDFKit (Sin Puppeteer)
- **Por qué:** Puppeteer requiere binarios de Chromium pesados y suele fallar en despliegues rápidos o contenedores con poca RAM. **PDFKit** genera tanto el **Menú PDF editorial** como los **Tickets Térmicos PDF** en milisegundos, en puro JavaScript, guardando los menús directamente en `public/menus/`.

### 4. Pagos y Pedidos: Stripe SDK (Test Mode) + WhatsApp (`wa.me`)
- **Stripe:** `stripeTool.js` crea sesiones reales de Stripe Checkout (`stripe.checkout.sessions.create`) en MXN usando `STRIPE_SECRET_KEY`. Si el entorno no tiene key configurada, informa claramente y permite continuar con el flujo simulado de confirmación de prueba para no trabar la demo.
- **WhatsApp:** `whatsappTool.js` construye enlaces `https://wa.me/52...` con el desglose del pedido, folio, dirección y total en MXN, sin depender de aprobaciones lentas de WhatsApp Business API.

### 5. Impresión Térmica: Web Serial API (ESC/POS) + Fallback `@media print 80mm`
- **Por qué:** `public/js/thermalPrinter.js` implementa conexión directa a impresoras térmicas USB/Bluetooth seriales (58mm/80mm) enviando comandos binarios **ESC/POS** reales mediante Web Serial API.
- **Fallback automático:** Si el navegador no soporta Web Serial o no hay impresora conectada físicamente durante la evaluación, abre automáticamente una ventana de impresión formateada exactamente a **80mm (`@media print`)**, garantizando que el flujo de caja siempre funcione.

### 6. Alertas Sonoras en KDS vía Web Audio API
- **Por qué:** Para evitar dependencias de archivos `.mp3` externos que puedan romperse o no cargar, las alertas de comanda nueva y comanda atrasada se sintetizan en el navegador con **Web Audio API**.
