# FogónAI — Tu dark kitchen armada y operando en 60 segundos

**FogónAI** es un sistema operativo con agentes para dark kitchens y restaurantes en México. Escribes cómo se llama tu negocio y qué comida vendes. Cuatro agentes autónomos te arman **el menú costeado con precios, la tienda en línea con QR de pedidos por WhatsApp, el menú en PDF, la caja, la pantalla de cocina y tu meta diaria de ventas**. Todo queda listo para vender.

> **No es un chatbot.** No hay caja de chat: los agentes deciden, ejecutan herramientas, escriben en la base de datos y generan archivos. Tú ves cada acción en vivo.

🌐 **Demo en vivo:** https://fogonai.onrender.com (plan gratis: la primera carga puede tardar ~50 s) · 🎬 **Video (2 min):** https://youtu.be/JMdqnhchYtY · 💻 **Pruébalo local en 1 minuto:** ver [Instalación local](#instalación-local)

---

## El problema
Abrir una dark kitchen en México implica calcular costos de cada platillo, poner precios que no te hagan perder con las apps de delivery, armar un menú, recibir pedidos por WhatsApp sin perderlos, imprimir comandas y saber cuánto necesitas vender al día. La mayoría de los cocineros lo hace a ojo, en una libreta, y pierde dinero sin saberlo.

## Cómo se usa (sin saber de sistemas)
1. Entra a la demo y presiona **"▶ Probar con un negocio de ejemplo"**, o llena los 4 campos: nombre, qué vendes, ciudad + WhatsApp y gastos fijos al mes.
2. Mira a los 4 agentes trabajar: cada platillo costeado, cada archivo creado, cada tabla escrita.
3. Al terminar tienes:
   - **QR de pedidos** para imprimir y pegar en tus bolsas.
   - **Tienda en línea** (`/tienda/<tu-cocina>`) con carrito, agotados, pago con tarjeta (Stripe) o pedido por WhatsApp.
   - **Caja** (`/pos`) con cálculo de cambio, corte del día y ticket para impresora térmica.
   - **Cocina / KDS** (`/kds`) con cronómetros, alerta de atraso y aviso de "pedido listo" por WhatsApp.
   - **Panel** (`/panel`) con ventas de hoy contra tu punto de equilibrio y alertas.
   - **Menú en PDF** listo para imprimir.

¿Quieres corregir algo? El **asistente `/montar`** te lleva paso a paso: Identidad → Menú editable → Equipo (prueba tu impresora) → Lanzamiento (QR) → Operación.

¿Solo quieres ver una cocina funcionando? Abre **`/panel/brazas-del-barrio`**: ya tiene menú y pedidos del día en distintos estados.

## Qué hacen los agentes
| Agente | Decide y ejecuta | Herramientas reales |
|---|---|---|
| **Costeador** | Propone la carta y costea cada platillo: insumos + 8 % de merma + empaque, precio para margen ~65 % y precio delivery +28 % | Gemini 2.5 Flash (o motor local), `finanzasTool.calcularCosteoPlatillo` |
| **Ingeniero de Tienda y Pagos** | Publica la tienda, guarda menú y gastos, genera el QR y conecta WhatsApp y Stripe | `INSERT` en BD, `qrcode.toFile`, `wa.me`, Stripe Checkout (Test Mode) |
| **Director de Marca y PDF** | Escribe el eslogan y diseña el menú imprimible | `pdfTool.generarMenuPDF` (PDFKit, escribe en `public/menus/`) |
| **Analista Operativo** | Calcula el punto de equilibrio y vigila margen bajo, agotados y compras contra ventas | `finanzasTool.calcularPuntoEquilibrio`, `opsAgent.generarReporteOperativo` |

**Regla de oro:** ningún modelo de lenguaje calcula dinero. Toda la matemática es determinista (`src/tools/finanzasTool.js`). Si no hay `GEMINI_API_KEY` o falla la red, un motor local mantiene el 100 % del flujo.

## Integración con Deska (Community Panel)
**Panel instalable:** la carpeta [`deska-panel/`](deska-panel/) es un Community Panel de Deska (`panel.json` + SDK): calculadora de costeo y meta diaria con 4 acciones que otros agentes pueden llamar (`costear_platillo`, `agregar_platillo`, `leer_menu`, `punto_equilibrio`). Usa la misma fórmula de `finanzasTool.js`. Instalación en [`deska-panel/README.md`](deska-panel/README.md).

**Además, en la app web:**
- **Panel:** `/deska`, embebible en iframe. Muestra tus cocinas con ventas de hoy contra la meta, pedidos en cocina y alertas, y permite crear una cocina nueva.
- **Manifiesto:** `/deska/manifest.json`.
- **Acciones para otros agentes** (JSON, CORS abierto):

```bash
# Crear una dark kitchen completa (devuelve URLs, precios y la traza de herramientas)
curl -X POST $URL/api/acciones/crear-cocina -H "Content-Type: application/json" \
  -d '{"name":"Birria La Güera","concept":"tacos de birria y consomé","whatsapp":"3312345678","fixedCostsMonthly":28000}'

# Resumen operativo del día
curl $URL/api/acciones/resumen/brazas-del-barrio

# Marcar un platillo como agotado
curl -X POST $URL/api/acciones/agotado -H "Content-Type: application/json" \
  -d '{"slug":"brazas-del-barrio","item":"malteada","disponible":false}'
```

> `/deska` y `/api/acciones/*` son la versión web conectada a la base de datos (ventas y pedidos en vivo). El paquete instalable es `deska-panel/`.

## Instalación local
Requisitos: **Node.js 22.5 o superior** (se usa `node:sqlite`). PostgreSQL es opcional.

```bash
git clone https://github.com/ricardfp12-gif/DeskathonKitchen.git && cd DeskathonKitchen
npm install
cp .env.example .env    # todas las claves son opcionales
npm start               # http://localhost:3000
```

| Variable | Para qué | Si falta |
|---|---|---|
| `DATABASE_URL` | PostgreSQL | Usa SQLite persistente en `data/fogonai.sqlite` |
| `GEMINI_API_KEY` | Carta creada por Gemini | Motor local estructurado |
| `STRIPE_SECRET_KEY` | Cobro real con tarjeta (Test Mode) | Pago simulado y avisado en pantalla |
| `PUBLIC_URL` | URL del QR y los enlaces | Usa el host de la petición |
| `DEMO_SEED` | Negocio demo + pedidos del día | `true` |
| `DEMO_WHATSAPP` | WhatsApp (10 dígitos) del negocio demo | Número de ejemplo |

**Despliegue** (Render, Railway o Fly): comando de inicio `npm start` y Node ≥ 22.5. Sin base de datos externa funciona con SQLite. Usa un disco persistente si quieres conservar los datos entre despliegues.

## Stack
Node.js · Express · EJS · Tailwind · PostgreSQL / SQLite · PDFKit · Stripe · `qrcode` · Gemini API · Server-Sent Events · Web Serial API (ESC/POS) · Web Audio API.

## Documentación
- [`AGENTS.md`](AGENTS.md): reglas del proyecto y mapa del código.
- [`docs/producto.md`](docs/producto.md): agentes y módulos.
- [`docs/design.md`](docs/design.md): sistema visual.
- [`docs/adr/`](docs/adr/): decisiones de arquitectura.

Hecho para **Deskathon** 🔥 · Español de México · Precios en MXN.
