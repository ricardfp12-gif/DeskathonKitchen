# Sistema de Diseño — FogónAI

## 1. Dirección Estética
- **Operación (Panel, Wizard, Caja POS, Comandero KDS, Insumos):** centro de mando oscuro, táctil y de alto contraste. Superficies carbón/grafito, tarjetas bento con vidrio (`backdrop-filter`), bordes luminosos de 1px y acentos neón cálidos. Cero párrafos explicativos: todo se comunica con indicadores (pulso "en vivo", medidores circulares, sparklines, cronómetros por color).
- **Tienda pública:** experiencia gastronómica inmersiva. Escenario a pantalla completa con degradado atmosférico del color de marca, palabra gigante semitransparente detrás del platillo estrella, selector deslizable `01 / 06` y carrito flotante tipo píldora.

**Fuente única de tokens:** `public/css/fogon.css` (variables `--fx-*`). Tailwind los referencia desde `partials/head.ejs`; ninguna vista define colores base propios. Movimiento compartido en `public/js/fogon-motion.js` (librería `motion` vía CDN ESM, con degradación limpia si no carga). Arte de platillo (ícono, palabra gigante, ingredientes flotantes) en `public/js/fogon-food.js`.

## 2. Paleta de Color
| Token | Valor | Uso |
| :--- | :--- | :--- |
| `--fx-bg` | `#0B0F17` | Lienzo carbón |
| `--fx-surface` | `#131A26` | Tarjetas bento, modales |
| `--fx-raised` | `#1A2333` | Superficies elevadas, rieles |
| `--fx-line` | `rgba(255,255,255,.08)` | Bordes luminosos 1px |
| `--fx-text` | `#F1F5F9` | Texto principal |
| `--fx-muted` | `#8A94A7` | Etiquetas, metadatos |
| `--fx-fire` | `#FF5500` | Acento fuego: acciones primarias |
| `--fx-live` | `#10B981` | Esmeralda en vivo: listo, pagado, meta cubierta |
| `--fx-amber` | `#F59E0B` | Comanda de 5–9 min, avisos |
| `--fx-danger` | `#F43F5E` | Atraso de 10+ min, agotado, déficit |
| `--marca` | color del negocio | Tienda, mockup móvil y acentos del panel |

## 3. Tipografía (Google Fonts)
- **UI y títulos:** `Plus Jakarta Sans` (400–800), títulos en 800 con tracking negativo.
- **Cifras, folios, relojes y etiquetas:** `JetBrains Mono` con `tabular-nums` (clase `.fx-mono`, `.fx-eyebrow`).

## 4. Principios por Módulo
- **Onboarding y Dashboard:** Limpios, respirados, sin ruido. El monitor de agentes muestra pasos concretos con íconos de estado (pendiente, ejecutando, completado).
- **Tienda Pública (`/tienda/:slug`):** Mobile-first. Tarjetas de platillo con botón `+ Agregar` grande, barra inferior fija con resumen del carrito y estado claro de `AGOTADO` cuando aplique.
- **Caja POS (`/pos/:slug`):** Distribución en dos columnas (catálogo táctil a la izquierda, ticket/cobro a la derecha). Botones grandes para cobro rápido y cambio instantáneo.
- **Comandero KDS (`/kds/:slug`):** Alta visibilidad a distancia. Folio grande en mono, canal (`TIENDA`, `POS`, `WHATSAPP`), cronómetro mm:ss por segundo con color verde (<5 min) → ámbar (5–9) → rojo pulsante (10+), y botones de cambio de estado de un toque.
- **Tickets Térmicos (`@media print`):** Se imprimen en ventana aparte con fondo blanco y texto negro (no heredan el tema oscuro); incluye el QR de la tienda desde el paso Lanzamiento. Formato monoespaciado de 80mm de ancho, sin márgenes innecesarios, optimizado para impresoras térmicas de barra.
