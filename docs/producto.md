# Especificación de Producto — FogónAI

## 1. Visión y Regla de Oro
FogónAI elimina la barrera técnica y financiera para abrir y operar una dark kitchen o restaurante en México. **No es un chatbot**: el usuario llena un formulario operativo de 4 campos y el sistema ejecuta un pipeline de agentes autónomos que despliega todos los activos y módulos operativos listos para vender en menos de un minuto.

## 2. Asistente "Monta tu cocina" (`/montar`) — flujo principal
Cada paso se guarda en la base de datos (`businesses.wizard_step`), así que se puede salir y retomar.
1. **Identidad (`/montar/:slug/identidad`)**: nombre, tipo de comida (chips) + descripción en una línea, WhatsApp (10 dígitos), ciudad, color de marca, iniciales, frase opcional y gastos fijos opcionales. Vista previa en vivo del encabezado de la tienda.
2. **Menú (`/montar/:slug/menu`)**: botón **"Armar borrador con IA"** (Agentes Costeador, Director de Marca y Analista vía SSE) y editor manual de platillos (crear/editar/borrar). Cada cambio se costea en vivo con `costearConPrecio()` de `finanzasTool.js` (merma 8%, empaque, precio sugerido al 65% de margen, delivery +28%, semáforo de margen). Al confirmar se regenera el menú PDF.
3. **Equipo (`/montar/:slug/equipo`)**: checklist persistente (`businesses.equipment_json`). Obligatorios: computadora, internet y celular con WhatsApp. Para tickets: impresora térmica y papel. Detecta si el navegador soporta Web Serial y si hay conexión. Se elige el ancho de papel (58/80 mm). **Ticket de prueba** con `FogonPrinter.imprimirPrueba()`: ESC/POS por USB o ventana de impresión al ancho elegido, con regla de ancho y platillos reales. El cocinero confirma "¿salió bien?"; si no, ve una guía de solución. Para avanzar se necesita la prueba aprobada o marcar "Todavía no tengo impresora".
4. **Lanzamiento** — tienda móvil, QR descargable y compartir por WhatsApp, más el menú en PDF (`/montar/:slug/lanzar`).
5. **Operación** — panel compacto `/panel/:slug` con caja, comandero, pedidos, alertas e insumos/gastos; `/dashboard/:slug` redirige ahí.

## 2b. Modo exprés (`/`)
1. **Onboarding (`/`)**: El usuario ingresa:
   - Nombre del negocio (ej. *Brazas del Barrio*).
   - Concepto o tipo de comida (ej. *Hamburguesas al carbón, papas con queso y malteadas*).
   - Ciudad / Zona y WhatsApp de pedidos (10 dígitos MX).
   - Presupuesto estimado de gastos fijos mensuales en MXN (renta, luz, gas, sueldos).
   - Botón **"Probar con un negocio de ejemplo"**: llena los 4 campos con un negocio realista y lanza a los agentes en 1 clic.
2. **Ejecución Autónoma en Vivo (SSE)**: Al presionar **"Lanzar con agentes"**, cada agente aparece como tarjeta con su bitácora de herramientas: cada costeo de `finanzasTool`, cada `INSERT`, el archivo QR (`public/qr/<slug>.png`), el enlace `wa.me`, el estado de Stripe y el PDF escrito (con su tamaño).
3. **Resultado**: QR de pedidos visible y descargable, y accesos a Panel, Tienda, Caja, Cocina, Menú PDF y WhatsApp.
4. **Panel de Operación (`/panel/:slug`)**: Al terminar, el usuario accede a su panel con:
   - Link directo a su **Tienda Pública** (`/tienda/:slug`).
   - Botón de descarga de su **Menú PDF profesional** (`/menus/<slug>-menu.pdf`).
   - Tabla de **Costeo real** (costo insumo, empaque, precio mostrador, precio delivery +28%, margen neto).
   - Accesos directos a **Caja (POS)**, **Comandero (KDS)** y **Administración**.

## 3. Los 4 Agentes Autónomos con Herramientas
1. **Agente Costeador (`finanzasTool.js`)**:
   - Genera la carta propuesta (platillos, bebidas, extras) vía Gemini API (o motor estructurado fallback) y ejecuta `calcularCosteoPlatillo()` de forma determinista.
   - Calcula costo de ingredientes, merma (8%), empaque desechable, precio sugerido en mostrador/tienda propia (objetivo margen bruto ~65%), sobreprecio automático para apps de delivery (+28%) y utilidad neta por platillo en MXN.
2. **Agente Director de Marca y PDF (`pdfTool.js`)**:
   - Define eslogan, descripción comercial, tiempos promedio de preparación y colores de acento.
   - Ejecuta `generarMenuPDF()` con **PDFKit** para crear un menú descargable y listo para imprimir o enviar por WhatsApp en `public/menus/`.
3. **Agente Ingeniero de Tienda y Pagos (`stripeTool.js`, `whatsappTool.js`)**:
   - Publica la tienda pública `/tienda/:slug` en base de datos.
   - Configura el checkout en **Stripe Test Mode** y los mensajes estructurados de pedido vía **`wa.me`**.
4. **Agente Analista Operativo (`opsAgent.js`)**:
   - Calcula el **punto de equilibrio mensual y diario** (en pesos MXN y en número de tickets promedio) cruzando los gastos fijos contra el margen real de la carta.
   - Monitorea ventas del día, compras de insumos, productos agotados y emite alertas accionables (sin chat) en el panel administrativo.

## 4. Los 5 Módulos Operativos
1. **Onboarding con IA (`/`) y Panel (`/panel/:slug`)**:
   - Formulario limpio de 4 campos + monitor SSE + acceso a negocios creados y centro de mando.
2. **Tienda Pública (`/tienda/:slug`)**:
   - Diseño mobile-first para clientes finales.
   - Carrito interactivo, bloqueo visual y lógico de platillos marcados como **Agotados**, formulario rápido de entrega/recolección, y dos vías reales de cierre: **Pagar con Tarjeta (Stripe Checkout)** o **Pedir por WhatsApp (`wa.me`)** (ambas registran la orden en PostgreSQL y la mandan directo al KDS).
3. **Caja Registradora / POS (`/pos/:slug`)**:
   - Pantalla rápida de toma de pedidos en mostrador/teléfono.
   - Métodos de pago: **Efectivo** (con calculadora de cambio instantánea), **Transferencia** y **Tarjeta (Stripe)**.
   - Impresión de ticket térmico vía **Web Serial API (ESC/POS 58mm/80mm)** con fallback automático a ventana de impresión térmica `@media print 80mm` y descarga de ticket PDF.
   - Resumen de **Corte de Caja del día** desglosado por método de pago.
4. **Comandero de Cocina / KDS (`/kds/:slug`)**:
   - Tablero en tiempo real (polling ligero cada 4 segundos) con columnas: **Pendientes**, **En Preparación** y **Listos**.
   - Cronómetro vivo por comanda. Si una orden supera el umbral de atraso (10 minutos), se activa **alerta visual roja parpadeante** y **alerta sonora generada con Web Audio API** (sin archivos mp3 externos).
   - Botón directo para avisar al cliente por WhatsApp cuando su pedido está listo.
   - **Impresión automática de comandas** (botón "Auto-imprimir"): cada pedido nuevo (Tienda, WhatsApp o Caja) imprime al instante una comanda de cocina sin precios (folio grande, canal, platillos, notas). ESC/POS por USB (Web Serial; la impresora autorizada se reconecta sola al recargar) o, sin USB, impresión del navegador por iframe (silenciosa con Chrome `--kiosk-printing`). No reimprime lo que ya estaba en pantalla.
5. **Administración (`/admin/:slug`)**:
   - **Switch rápido de Agotados**: apaga/prende platillos en 1 clic (reflejado al instante en Tienda y POS).
   - **Registro de Gastos Fijos** (renta, luz, gas, nómina) y **Compras de Insumos** del día/mes.
   - **Reporte del Agente Analista Operativo**: punto de equilibrio, utilidad operativa estimada, alertas de margen/agotados y acciones recomendadas.

## 5. Integración Deska (Community Panel)
- **Panel embebible `/deska`**: lista las cocinas con ventas de hoy contra la meta, pedidos en cocina y alertas del Agente Ops (refresco cada 20 s), además de un formulario para crear una cocina nueva.
- **Manifiesto `/deska/manifest.json`**: describe el panel y las acciones para que otros agentes las usen.
- **Acciones REST (CORS abierto)**: `POST /api/acciones/crear-cocina`, `GET /api/acciones/resumen/:slug`, `POST /api/acciones/agotado`.
