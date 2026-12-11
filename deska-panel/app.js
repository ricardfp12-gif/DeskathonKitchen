// FogónAI · Costeo — panel de Deska.
// Misma fórmula determinista que src/tools/finanzasTool.js de la app FogónAI.

const MERMA = 0.08;           // 8% merma operativa
const MARGEN_OBJETIVO = 0.65; // precio sugerido al 65% de margen
const DELIVERY = 0.28;        // +28% para apps de delivery
const DIAS_OPERATIVOS = 26;
const PLATOS_POR_TICKET = 1.45;

const r2 = (n) => Number(Number(n).toFixed(2));
const redondearMXN = (v) => Math.max(25, Math.ceil(v / 5) * 5);
const mx = (n) => '$' + Number(n || 0).toLocaleString('es-MX', { maximumFractionDigits: 0 });

export function costear({ nombre = '', insumos = [], empaque = 8, precio = 0 } = {}) {
  const costoInsumos = r2((insumos || []).reduce((s, i) => s + (Number(i && i.costo) || 0), 0));
  const merma = r2(costoInsumos * MERMA);
  const emp = r2(Math.max(0, Number(empaque) || 0));
  const costoTotal = r2(costoInsumos + merma + emp);
  const precioSugerido = redondearMXN(costoTotal / (1 - MARGEN_OBJETIVO));
  const p = Number(precio) > 0 ? r2(precio) : precioSugerido;
  const precioDelivery = redondearMXN(p * (1 + DELIVERY));
  const utilidad = r2(p - costoTotal);
  const margenPct = p > 0 ? Number(((utilidad / p) * 100).toFixed(1)) : 0;
  const salud = margenPct < 45 ? 'riesgo' : margenPct < 60 ? 'justo' : 'sano';
  return { nombre: String(nombre).slice(0, 80), costoInsumos, merma, empaque: emp, costoTotal, precioSugerido, precio: p, precioDelivery, utilidad, margenPct, salud };
}

export function puntoEquilibrio(gastos, platillos) {
  const fijos = Math.max(0, Number(gastos) || 0);
  if (!platillos.length || fijos <= 0) {
    return { gastosFijosMensuales: fijos, margenPromedioPct: 65, ticketPromedio: 160,
      ventaMensual: fijos > 0 ? Math.ceil(fijos / 0.65) : 0,
      ventaDiaria: fijos > 0 ? Math.ceil(fijos / 0.65 / DIAS_OPERATIVOS) : 0,
      pedidosDiarios: fijos > 0 ? Math.ceil(fijos / 0.65 / DIAS_OPERATIVOS / 160) : 0 };
  }
  const margen = platillos.reduce((s, p) => s + p.margenPct, 0) / platillos.length;
  const precioProm = platillos.reduce((s, p) => s + p.precio, 0) / platillos.length;
  const ticket = Math.round(precioProm * PLATOS_POR_TICKET);
  const ventaMensual = Math.ceil(fijos / Math.max(0.2, margen / 100));
  const ventaDiaria = Math.ceil(ventaMensual / DIAS_OPERATIVOS);
  return { gastosFijosMensuales: fijos, margenPromedioPct: Number(margen.toFixed(1)), ticketPromedio: ticket,
    ventaMensual, ventaDiaria, pedidosDiarios: Math.max(1, Math.ceil(ventaDiaria / ticket)) };
}

// ── Puente con Deska (o vista previa local sin Deska) ──
const memoria = {};
const deska = window.deska || {
  ready: async () => ({}),
  on: () => {},
  agent: { respond: async () => true },
  storage: { get: async (k) => (k in memoria ? memoria[k] : null), set: async (k, v) => { memoria[k] = v; return true; } },
};

let estado = { gastos: 28000, platillos: [] };

async function guardar() {
  try { await deska.storage.set('estado', estado); } catch (err) { console.warn('[FogónAI] no se pudo guardar', err); }
}

function upsert(platillo) {
  const i = estado.platillos.findIndex((p) => p.nombre.toLowerCase() === platillo.nombre.toLowerCase());
  if (i >= 0) estado.platillos[i] = platillo; else estado.platillos.push(platillo);
}

// Acciones para otros agentes: se registran antes de ready().
deska.on('agent.action', async ({ callId, action, input }) => {
  try {
    if (action === 'costear_platillo') return deska.agent.respond(callId, costear(input || {}));
    if (action === 'leer_menu') {
      return deska.agent.respond(callId, {
        gastosFijosMensuales: estado.gastos,
        platillos: estado.platillos.slice(0, 100).map(({ nombre, costoTotal, precio, precioDelivery, margenPct }) => ({ nombre, costoTotal, precio, precioDelivery, margenPct })),
      });
    }
    if (action === 'punto_equilibrio') {
      const g = input && Number(input.gastosFijosMensuales) > 0 ? Number(input.gastosFijosMensuales) : estado.gastos;
      return deska.agent.respond(callId, puntoEquilibrio(g, estado.platillos));
    }
    if (action === 'agregar_platillo') {
      if (!input || !String(input.nombre || '').trim()) return deska.agent.respond(callId, { ok: false, error: 'invalid' });
      upsert(costear({ ...input, nombre: String(input.nombre).trim() }));
      await guardar();
      pintar();
      return deska.agent.respond(callId, { ok: true, revision: String(estado.platillos.length) });
    }
    return deska.agent.respond(callId, { ok: false, error: 'invalid' });
  } catch (err) {
    console.error('[FogónAI] acción', action, err);
    return deska.agent.respond(callId, { ok: false, error: 'failed' });
  }
});

// ── Interfaz ──
const $ = (id) => document.getElementById(id);

function filaInsumo(nombre = '', costo = '') {
  const div = document.createElement('div');
  div.className = 'insumo';
  div.innerHTML = '<input class="in-n" maxlength="80" placeholder="Insumo (ej. Birria 120 g)" /><input class="in-c" type="number" min="0" step="0.5" placeholder="$" /><button type="button" class="x" aria-label="Quitar insumo">×</button>';
  div.querySelector('.in-n').value = nombre;
  div.querySelector('.in-c').value = costo;
  div.querySelector('.x').addEventListener('click', () => { div.remove(); previa(); });
  div.addEventListener('input', previa);
  $('insumos').appendChild(div);
}

function leerFormulario() {
  const insumos = [...document.querySelectorAll('.insumo')].map((d) => ({
    nombre: d.querySelector('.in-n').value.trim(), costo: Number(d.querySelector('.in-c').value) || 0,
  })).filter((i) => i.nombre || i.costo);
  return { nombre: $('nombre').value.trim(), insumos, empaque: Number($('empaque').value) || 0, precio: Number($('precio').value) || 0 };
}

function previa() {
  const c = costear(leerFormulario());
  $('vistaPrevia').innerHTML = c.costoInsumos > 0
    ? `Costo ${mx(c.costoTotal)} · precio ${mx(c.precio)} · delivery ${mx(c.precioDelivery)} · <b class="${c.salud}">margen ${c.margenPct}%</b>`
    : 'Escribe los insumos y su costo para ver el precio.';
}

function pintar() {
  const pe = puntoEquilibrio(estado.gastos, estado.platillos);
  $('ventaDiaria').textContent = mx(pe.ventaDiaria);
  $('pedidosDiarios').textContent = pe.pedidosDiarios;
  $('margen').textContent = pe.margenPromedioPct + '%';
  if (document.activeElement !== $('gastos')) $('gastos').value = estado.gastos;
  $('cuenta').textContent = estado.platillos.length;
  $('vacio').hidden = estado.platillos.length > 0;
  const ul = $('menu');
  ul.replaceChildren();
  estado.platillos.forEach((p, i) => {
    const li = document.createElement('li');
    const info = document.createElement('div');
    const n = document.createElement('strong'); n.textContent = p.nombre;
    const s = document.createElement('small');
    s.innerHTML = `costo ${mx(p.costoTotal)} · delivery ${mx(p.precioDelivery)} · <span class="${p.salud}">${p.margenPct}%</span>`;
    info.append(n, s);
    const precio = document.createElement('span'); precio.className = 'precio'; precio.textContent = mx(p.precio);
    const x = document.createElement('button'); x.type = 'button'; x.className = 'x'; x.textContent = '×';
    x.setAttribute('aria-label', 'Quitar ' + p.nombre);
    x.addEventListener('click', async () => { estado.platillos.splice(i, 1); await guardar(); pintar(); });
    li.append(info, precio, x);
    ul.appendChild(li);
  });
}

$('masInsumo').addEventListener('click', () => filaInsumo());
$('formPlatillo').addEventListener('input', previa);
$('formPlatillo').addEventListener('submit', async (e) => {
  e.preventDefault();
  const datos = leerFormulario();
  if (!datos.nombre || !datos.insumos.length) { $('vistaPrevia').textContent = 'Falta el nombre o al menos un insumo.'; return; }
  upsert(costear(datos));
  await guardar();
  e.target.reset();
  $('empaque').value = 8;
  $('insumos').replaceChildren();
  filaInsumo(); filaInsumo();
  previa();
  pintar();
});
$('formGastos').addEventListener('submit', (e) => e.preventDefault());
$('gastos').addEventListener('input', async () => {
  estado.gastos = Math.max(0, Number($('gastos').value) || 0);
  await guardar();
  pintar();
});

(async () => {
  await deska.ready();
  try {
    const guardado = await deska.storage.get('estado');
    if (guardado && Array.isArray(guardado.platillos)) estado = guardado;
  } catch (err) { console.warn('[FogónAI] no se pudo leer el menú guardado', err); }
  filaInsumo(); filaInsumo();
  previa();
  pintar();
})();
