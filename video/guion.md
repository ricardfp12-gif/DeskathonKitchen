# Video FogónAI — Guion de dirección (2:00 máx.)

**Regla:** Flow (Veo) solo genera escenas de **ambiente** (cocina, cocinero, cliente). **Toda la app se muestra con grabación real de pantalla**: si Flow inventa la interfaz, el jurado lo nota y se pierden los 25 pts de "los agentes hacen el trabajo".

Formato: 16:9, 1080p · Música: beat latino/lo-fi suave, bajo la voz · Subtítulos en español siempre visibles (muchos jueces ven sin audio).

---

## Escaleta

| # | Tiempo | Fuente | Qué se ve | Voz en off (VO) |
|---|---|---|---|---|
| 1 | 0:00–0:08 | **Flow** | Cocinero de noche en cocina pequeña, libreta con cuentas, celular vibrando con pedidos | "Abrir una dark kitchen en México es fácil. Saber si estás ganando dinero, no." |
| 2 | 0:08–0:14 | **Flow** | Primer plano: tacha precios en la libreta, cara de duda | "La mayoría pone precios a ojo, pierde pedidos de WhatsApp y no sabe cuánto vender al día." |
| 3 | 0:14–0:20 | Pantalla | Home de FogónAI, logo y titular | "FogónAI arma y opera tu cocina por ti. Sin chat: cuatro agentes que hacen el trabajo." |
| 4 | 0:20–0:45 | Pantalla | Clic en **"▶ Probar con un negocio de ejemplo"** → tarjetas de agentes llenándose: desglose de insumos por platillo, `INSERT`, QR, PDF, meta diaria (**los 25 s de los agentes**) | "Escribo nombre y qué vendo. El Costeador calcula cada platillo: insumos, ocho por ciento de merma, empaque y precio de delivery. El Ingeniero publica la tienda, genera el QR y conecta WhatsApp. El de Marca crea el menú en PDF. Y el Analista calcula cuánto debo vender al día. Todo lo ves pasar: cada herramienta, cada archivo." |
| 5a | 0:45–0:51 | **Flow** (escena4a) | Clienta escanea el QR del volante y pide desde su celular | "En segundos tengo mi QR y mi tienda en línea. El cliente pide desde su celular…" |
| 5b | 0:51–0:56 | Pantalla | Tienda en vista móvil → carrito → "Pedir por WhatsApp" → la comanda aparece en Cocina con **Auto-imprimir: SÍ** | "…el pedido entra directo a la cocina…" |
| 5c | 0:56–1:02 | **Flow** (escena4b / impresora) | La comanda sale sola en la impresora junto al cocinero; la arranca y empieza a cocinar | "…y la comanda se imprime sola. El cocinero solo la toma y cocina." |
| 6 | 1:02–1:15 | Pantalla | Cocina (KDS): cronómetro, pasar a "Listo" → aviso por WhatsApp. Luego Caja: cobro en efectivo con cambio y ticket | "Cronómetro y alerta de atraso, aviso de listo por WhatsApp, y en mostrador cobro en caja." |
| 7 | 1:15–1:30 | Pantalla | Panel: ventas de hoy vs. meta, alertas del Agente Ops; Admin: switch de agotado | "El Agente Operativo vigila margen, agotados e insumos, y me avisa antes de que pierda dinero." |
| 8 | 1:30–1:42 | Pantalla | `/deska` y el manifiesto | "Y funciona como panel dentro de Deska: otros agentes pueden crear cocinas o consultar ventas con sus acciones." |
| 9 | 1:42–1:52 | **Flow** | El mismo cocinero, tranquilo, empacando; bolsa con QR pegado; repartidor la recoge | "Menos libreta, más cocina." |
| 10 | 1:52–2:00 | Tarjeta | Logo FogónAI + URL demo + URL GitHub | "FogónAI. Tu dark kitchen, lista para vender." |

VO total ≈ 210 palabras: se lee cómodo en 2 min.

---

## Prompts para Flow (Veo) — escribe en inglés, da mejores resultados

Usa el mismo personaje en las 3 escenas (en Flow: crea el personaje con la escena 1 y usa *"Extend"* o *ingredientes* para mantenerlo). Pide **sin texto en pantalla** y **sin diálogo** (la voz va aparte).

**Escena 1 (8 s)**
> Cinematic handheld shot, night, a small cramped Mexican dark kitchen with stainless steel counters and a comal with steam. A tired Mexican cook in his 30s, black apron, sits at the counter writing numbers in a worn paper notebook while a smartphone next to him keeps lighting up with incoming messages. Warm tungsten light mixed with cold blue phone glow, shallow depth of field, realistic, 16:9. No text, no dialogue, ambient kitchen sounds.

**Escena 2 (6–8 s)**
> Close-up of the same cook's hand crossing out handwritten prices in a paper notebook with a pen, then cut to his face looking worried at the phone. Same dark kitchen, night, warm light, realistic, cinematic, 16:9. No text, no dialogue.

**Escena 9 (8–10 s)**
> Same Mexican cook, now relaxed and smiling, packing tacos into a brown kraft takeout bag in a clean, well-lit small dark kitchen. On the bag there is a small sticker with a black and white QR code. A delivery rider with a thermal backpack picks up the bag at the door. Morning light, upbeat, realistic, cinematic, 16:9. No readable text, no dialogue.

Si un clip sale con texto raro o manos deformes: regenera; no edites. Genera 2–3 variantes de cada uno y elige.

---

## Grabación de pantalla (escenas 3–8)
- Navegador a pantalla completa, zoom 110–125 %, ventana 1920×1080, sin pestañas ni marcadores visibles.
- Antes de grabar: reiniciar el servidor (crea pedidos del día en la cocina demo) y abrir la tienda en **vista móvil** (F12 → icono de celular → iPhone 14).
- Graba cada escena como clip separado; se recortan en edición.
- Escena 4: no aceleres; la bitácora está hecha para leerse a velocidad normal.

## Voz en off
Opciones rápidas: grábala tú con el celular en un cuarto sin eco, o genera la voz con un TTS en español de México. Graba por escena para sincronizar fácil.

## Edición (CapCut o Clipchamp)
1. Pista de VO primero; acomoda los clips a la voz.
2. Subtítulos automáticos en español → revisar "FogónAI", "KDS", "Deska".
3. Zoom suave (110 %) sobre la bitácora de agentes en la escena 4.
4. Exportar 1080p, < 2:00. Subir a YouTube como **No listado** y pegar la URL en el README.
