// FogónAI — arte de platillo compartido (Tienda y vista previa del asistente).
// Sin fotos en BD: cada platillo obtiene un ícono, palabra gigante e ingredientes flotantes.
(function () {
  const reglas = [
    [/sushi|roll|maki|nigiri/i, '🍣', 'SUSHI', ['🥑', '🍚', '🥒']],
    [/ramen|udon|sopa|caldo|pozole|menudo/i, '🍜', 'CALDO', ['🌶️', '🧅', '🍋']],
    [/birria|consom/i, '🌮', 'BIRRIA', ['🌶️', '🧅', '🍋']],
    [/quesadilla|sincroniz|gringa/i, '🌮', 'QUESA', ['🧀', '🌶️', '🥑']],
    [/taco|pastor|suadero|carnitas/i, '🌮', 'TACOS', ['🌶️', '🧅', '🍋']],
    [/burrito|wrap/i, '🌯', 'BURRITO', ['🥑', '🌶️', '🧀']],
    [/hamburgues|burger|smash/i, '🍔', 'BURGER', ['🧀', '🥓', '🍅']],
    [/hot ?dog|jocho|banderilla/i, '🌭', 'HOTDOG', ['🧅', '🌶️', '🍅']],
    [/pizza/i, '🍕', 'PIZZA', ['🍅', '🧀', '🌿']],
    [/papa|fries|gajo/i, '🍟', 'PAPAS', ['🧀', '🌶️', '🧂']],
    [/alita|wing|pollo|chicken/i, '🍗', 'POLLO', ['🌶️', '🍯', '🧄']],
    [/ensalada|bowl|poke/i, '🥗', 'BOWL', ['🥑', '🥬', '🍋']],
    [/torta|sandwich|baguette|lonche/i, '🥪', 'TORTA', ['🥑', '🍅', '🧀']],
    [/enchilada|chilaquil|mole/i, '🫔', 'ANTOJO', ['🌶️', '🧀', '🧅']],
    [/pasta|spaghetti|lasa/i, '🍝', 'PASTA', ['🧀', '🍅', '🌿']],
    [/marisc|camar|pesca|ceviche|aguachile|pulpo/i, '🦐', 'MAR', ['🍋', '🌶️', '🥒']],
    [/postre|pastel|churro|flan|brownie|helado|pay/i, '🍰', 'POSTRE', ['🍓', '🍫', '✨']],
    [/agua|refresco|bebida|jugo|horchata|jamaica|limonada/i, '🥤', 'BEBIDA', ['🧊', '🍋', '🌿']],
    [/caf[eé]|latte|capuch/i, '☕', 'CAFÉ', ['🫘', '🥛', '✨']],
    [/cerveza|michelada|chela/i, '🍺', 'CHELA', ['🍋', '🧂', '🧊']],
  ];
  function arte(nombre, categoria) {
    const txt = `${nombre || ''} ${categoria || ''}`;
    for (const [re, icono, palabra, flotantes] of reglas) {
      if (re.test(txt)) return { icono, palabra, flotantes };
    }
    const palabra = String(categoria || nombre || 'COCINA').split(/\s+/)[0].toUpperCase().slice(0, 8);
    return { icono: '🍽️', palabra, flotantes: ['🌶️', '🌿', '✨'] };
  }
  function ingredientes(item) {
    let lista = item && item.ingredients_json;
    if (typeof lista === 'string') { try { lista = JSON.parse(lista); } catch (e) { lista = []; } }
    if (!Array.isArray(lista)) return [];
    return lista
      .map((i) => (typeof i === 'string' ? i : i && i.name) || '')
      .map((n) => n.replace(/\s*\([^)]*\)\s*/g, ' ').trim())
      .filter(Boolean)
      .slice(0, 4);
  }
  window.fxFood = { arte, ingredientes };
})();
