# FogónAI · Costeo — Community Panel de Deska

Panel de Deska que costea platillos de una dark kitchen con la misma fórmula determinista de FogónAI (`src/tools/finanzasTool.js`): insumos + 8 % de merma + empaque, precio sugerido al 65 % de margen y precio para apps de delivery (+28 %), todo en MXN. Con los gastos fijos calcula cuánto vender al día y cuántos pedidos cubren el mes.

## Qué hace
- **Meta del día:** escribes tus gastos fijos y ves la venta diaria, los pedidos diarios y el margen promedio del menú.
- **Agregar platillo:** nombre e insumos con su costo. El precio, el precio delivery y el margen se calculan mientras escribes, con semáforo (sano, justo, riesgo).
- **Mi menú:** se guarda en `deska.storage`, así que sigue ahí al reabrir el panel.

## Acciones para otros agentes (MCP de Deska)
| Acción | Tipo | Qué hace |
|---|---|---|
| `costear_platillo` | read | Devuelve costo, merma, precio sugerido, precio delivery, utilidad y margen. No guarda. |
| `agregar_platillo` | write | Costea y guarda (o reemplaza) un platillo en el menú del panel. |
| `leer_menu` | read | Devuelve el menú guardado y los gastos fijos. |
| `punto_equilibrio` | read | Venta mensual y diaria y pedidos diarios para cubrir los gastos fijos. |

En Deska aparecen como herramientas `fogonai_costeo__<acción>`. Por ejemplo, un agente puede pedir: *"costea una orden de 4 tacos de birria: birria 220 g $34, tortillas $6, salsas $7, empaque $8"*. Respuesta: costo $58.76, precio $170, delivery $220, margen 65.4 %.

## Instalarlo
**Desde esta carpeta (desarrollo):**
1. Deska 1.26.0 o superior. Para que otros agentes usen las acciones, Deska de escritorio 2.9.0 o superior.
2. Marketplace → **Yours** → **My panels** → **Create a panel** → **Load a folder**.
3. Elige la carpeta `deska-panel/` de este repositorio. Deska la valida y abre el panel en el escritorio.

**Desde el Marketplace:** después de que Deska apruebe el envío, búscalo como "FogónAI · Costeo" y presiona **Get and open**. Pide un solo permiso: `agent`.

## Notas técnicas
- Sin red ni servidor: Deska no permite `network` en paneles con acciones, así que el cálculo vive dentro del panel.
- Sin dependencias ni paso de build: `panel.json`, `index.html`, `app.css`, `app.js`, `icon.svg` y `screenshots/`.
- Funciona en tema claro y oscuro.
- Fuera de Deska (al abrir `index.html` directo) usa un almacenamiento en memoria de prueba.
