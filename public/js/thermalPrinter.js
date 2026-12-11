/**
 * thermalPrinter.js — Impresora Térmica ESC/POS (58mm/80mm) vía Web Serial API
 * con fallback automático a ventana de impresión térmica @media print 80mm.
 */
(function (global) {
  const mxn = (v, d = 2) => Number(v).toLocaleString('es-MX', { minimumFractionDigits: d, maximumFractionDigits: d });
  let serialPort = null;

  async function conectarImpresoraSerial() {
    if (!('serial' in navigator)) {
      throw new Error('Tu navegador no soporta Web Serial API. Se usará el ticket térmico 80mm.');
    }
    serialPort = await navigator.serial.requestPort();
    await serialPort.open({ baudRate: 9600 });
    return true;
  }

  function buildEscPosBytes(business, order, items) {
    const enc = new TextEncoder();
    const lines = [
      '\x1B\x40', // Init
      '\x1B\x61\x01', // Center
      `${(business.name || 'FOGON AI').toUpperCase()}\n`,
      `${business.city || 'Mexico'}\n`,
      `WhatsApp: ${business.whatsapp || '-'}\n`,
      '--------------------------------\n',
      '\x1B\x61\x00', // Left
      `FOLIO: ${order.folio}\n`,
      `CLIENTE: ${order.customer_name || 'Mostrador'}\n`,
      `PAGO: ${(order.payment_method || 'cash').toUpperCase()}\n`,
      '--------------------------------\n',
      ...items.map(
        (it) => `${it.quantity}x ${it.item_name.slice(0, 20).padEnd(20)} $${mxn(it.line_total, 0)}\n`
      ),
      '--------------------------------\n',
      '\x1B\x45\x01', // Bold ON
      `TOTAL: $${mxn(order.total)} MXN\n`,
      '\x1B\x45\x00', // Bold OFF
      Number(order.cash_received) > 0
        ? `Recibido: $${mxn(order.cash_received)} | Cambio: $${mxn(order.change_given)}\n`
        : '',
      '\n\x1B\x61\x01Gracias por tu compra!\nFogonAI\n\n\n\n',
      '\x1D\x56\x41\x10', // Cut
    ];
    return enc.encode(lines.join(''));
  }

  function imprimirFallback80mm(business, order, items) {
    const win = window.open('', '_blank', 'width=360,height=600');
    if (!win) {
      alert('Permite ventanas emergentes para imprimir el ticket térmico.');
      return;
    }

    const rows = items
      .map(
        (it) => `
        <tr>
          <td style="padding:3px 0;">${it.quantity}x ${it.item_name}</td>
          <td style="text-align:right;padding:3px 0;">$${mxn(it.line_total)}</td>
        </tr>`
      )
      .join('');

    win.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8" />
        <title>Ticket ${order.folio}</title>
        <style>
          @page { size: 80mm auto; margin: 4mm; }
          body {
            font-family: 'Courier New', monospace;
            width: 72mm;
            margin: 0 auto;
            color: #000;
            font-size: 12px;
          }
          h2 { text-align:center; margin:0 0 4px; font-size:15px; }
          .center { text-align:center; }
          .sep { border-top: 1px dashed #000; margin: 8px 0; }
          table { width: 100%; border-collapse: collapse; }
          .total { font-size: 15px; font-weight: bold; text-align: right; }
        </style>
      </head>
      <body>
        <h2>${business.name}</h2>
        <div class="center">${business.city || 'México'}</div>
        <div class="center">WA: ${business.whatsapp || '-'}</div>
        <div class="sep"></div>
        <div><strong>FOLIO:</strong> ${order.folio}</div>
        <div><strong>Cliente:</strong> ${order.customer_name || 'Mostrador'}</div>
        <div><strong>Pago:</strong> ${(order.payment_method || 'cash').toUpperCase()}</div>
        <div><strong>Fecha:</strong> ${new Date().toLocaleString('es-MX')}</div>
        <div class="sep"></div>
        <table>${rows}</table>
        <div class="sep"></div>
        <div class="total">TOTAL: $${mxn(order.total)} MXN</div>
        ${
          Number(order.cash_received) > 0
            ? `<div style="text-align:right;">Recibido: $${mxn(order.cash_received)}</div>
               <div style="text-align:right;">Cambio: $${mxn(order.change_given)}</div>`
            : ''
        }
        <div class="sep"></div>
        <div class="center">¡Gracias por tu compra!</div>
        <div class="center" style="font-size:10px;margin-top:4px;">FogónAI POS</div>
        <script>
          window.onload = function() {
            window.print();
          };
        </script>
      </body>
      </html>
    `);
    win.document.close();
  }

  async function imprimirTicket(business, order, items) {
    if (serialPort && serialPort.writable) {
      try {
        const writer = serialPort.writable.getWriter();
        await writer.write(buildEscPosBytes(business, order, items));
        writer.releaseLock();
        return { mode: 'escpos_serial' };
      } catch (err) {
        console.warn('[ThermalPrinter] Falló escritura serial, usando fallback 80mm:', err);
      }
    }
    imprimirFallback80mm(business, order, items);
    return { mode: 'print_80mm' };
  }

  // ───── Ticket de prueba (asistente, paso 3) ─────
  function sinAcentos(t) {
    return String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[¡¿]/g, '');
  }
  function escHtml(t) {
    return String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }

  function estadoImpresora() {
    return { soportaSerial: 'serial' in navigator, conectada: !!(serialPort && serialPort.writable) };
  }

  function bytesPrueba(business, muestra, ancho) {
    const cols = ancho === 58 ? 32 : 48;
    const linea = '-'.repeat(cols) + '\n';
    const fila = (izq, der) => {
      izq = sinAcentos(izq).slice(0, cols - der.length - 1);
      return izq + ' '.repeat(Math.max(1, cols - izq.length - der.length)) + der + '\n';
    };
    const regla = Array.from({ length: cols }, (_, i) => String((i + 1) % 10)).join('') + '\n';
    return new TextEncoder().encode([
      '\x1B\x40', '\x1B\x61\x01',
      '\x1B\x45\x01', sinAcentos(business.name).toUpperCase() + '\n', '\x1B\x45\x00',
      'TICKET DE PRUEBA\n',
      new Date().toLocaleString('es-MX') + '\n',
      '\x1B\x61\x00', linea,
      ...muestra.map((it) => fila('1x ' + it.name, '$' + mxn(it.price_direct, 0))),
      linea,
      'Regla de ancho (' + ancho + 'mm):\n', regla,
      linea, '\x1B\x61\x01',
      'Si lees todo completo,\ntu impresora quedo lista.\n',
      'WhatsApp: ' + (business.whatsapp || '-') + '\n\n\n\n',
      '\x1D\x56\x41\x10',
    ].join(''));
  }

  function ventanaPrueba(business, muestra, ancho) {
    const win = window.open('', '_blank', 'width=380,height=620');
    if (!win) throw new Error('Permite ventanas emergentes para imprimir la prueba.');
    const util = ancho === 58 ? 48 : 72;
    const filas = muestra.map((it) =>
      `<tr><td>1x ${escHtml(it.name)}</td><td style="text-align:right">$${mxn(it.price_direct, 0)}</td></tr>`).join('');
    win.document.write(`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Ticket de prueba</title>
      <style>@page{size:${ancho}mm auto;margin:3mm}body{font-family:'Courier New',monospace;width:${util}mm;margin:0 auto;font-size:12px;color:#000}
      h2{text-align:center;margin:0;font-size:15px}.c{text-align:center}.s{border-top:1px dashed #000;margin:8px 0}table{width:100%;border-collapse:collapse}
      .regla{display:flex;justify-content:space-between;font-weight:bold}</style></head><body>
      <h2>${escHtml(business.name)}</h2><div class="c">TICKET DE PRUEBA</div><div class="c">${new Date().toLocaleString('es-MX')}</div>
      <div class="s"></div><table>${filas}</table><div class="s"></div>
      <div class="regla"><span>|&lt;</span><span>${ancho} mm</span><span>&gt;|</span></div><div class="s"></div>
      <div class="c">Si lees todo completo,<br>tu impresora quedó lista.</div><div class="c">WhatsApp: ${escHtml(business.whatsapp || '-')}</div>
      <script>window.onload=function(){window.print();}<\/script></body></html>`);
    win.document.close();
  }

  async function imprimirPrueba(business, muestra, ancho) {
    ancho = Number(ancho) === 58 ? 58 : 80;
    if (serialPort && serialPort.writable) {
      const writer = serialPort.writable.getWriter();
      try {
        await writer.write(bytesPrueba(business, muestra, ancho));
        return { mode: 'escpos_serial' };
      } finally {
        writer.releaseLock();
      }
    }
    ventanaPrueba(business, muestra, ancho);
    return { mode: ancho === 58 ? 'print_58mm' : 'print_80mm' };
  }

  // ───── Comanda de cocina automática (KDS) ─────

  // Reabre una impresora que el usuario ya autorizó antes (no requiere clic).
  async function reconectarAutorizada() {
    if (serialPort && serialPort.writable) return true;
    if (!('serial' in navigator)) return false;
    const puertos = await navigator.serial.getPorts();
    if (!puertos.length) return false;
    serialPort = puertos[0];
    if (!serialPort.writable) await serialPort.open({ baudRate: 9600 });
    return true;
  }

  const CANAL = { pos: 'CAJA', store: 'TIENDA EN LINEA', whatsapp: 'WHATSAPP' };

  function bytesComanda(business, order, items) {
    const linea = '-'.repeat(32) + '\n';
    const hora = new Date(order.created_at || Date.now()).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
    return new TextEncoder().encode([
      '\x1B\x40', '\x1B\x61\x01',
      'COMANDA DE COCINA\n',
      '\x1D\x21\x11', sinAcentos(order.folio) + '\n', '\x1D\x21\x00', // doble tamaño
      sinAcentos(CANAL[order.channel] || order.channel || '') + ' - ' + hora + '\n',
      (order.order_type === 'delivery' ? 'A DOMICILIO' : 'PARA RECOGER') + '\n',
      '\x1B\x61\x00', linea,
      '\x1D\x21\x01', // doble alto
      ...items.map((it) => sinAcentos(`${it.quantity}x ${it.item_name}`).slice(0, 32) + '\n'),
      '\x1D\x21\x00', linea,
      order.notes ? '\x1B\x45\x01NOTA: ' + sinAcentos(order.notes) + '\x1B\x45\x00\n' + linea : '',
      'Cliente: ' + sinAcentos(order.customer_name || '-').slice(0, 22) + '\n',
      '\x1B\x61\x01', sinAcentos(business.name || '') + '\n\n\n\n',
      '\x1D\x56\x41\x10',
    ].join(''));
  }

  // Sin impresora USB: imprime desde un iframe oculto (no lo bloquea el navegador
  // como a las ventanas emergentes). Con Chrome --kiosk-printing sale sin diálogo.
  function iframeComanda(business, order, items) {
    let fr = document.getElementById('fogonComandaFrame');
    if (!fr) {
      fr = document.createElement('iframe');
      fr.id = 'fogonComandaFrame';
      fr.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0';
      document.body.appendChild(fr);
    }
    const filas = items.map((it) => `<div class="it">${it.quantity}× ${escHtml(it.item_name)}</div>`).join('');
    const doc = fr.contentWindow.document;
    doc.open();
    doc.write(`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Comanda ${escHtml(order.folio)}</title>
      <style>@page{size:80mm auto;margin:3mm}body{font-family:'Courier New',monospace;width:72mm;margin:0 auto;color:#000;font-size:12px}
      .c{text-align:center}.f{font-size:26px;font-weight:bold;text-align:center}.s{border-top:1px dashed #000;margin:6px 0}
      .it{font-size:16px;font-weight:bold;margin:3px 0}</style></head><body>
      <div class="c">COMANDA DE COCINA</div><div class="f">${escHtml(order.folio)}</div>
      <div class="c">${escHtml(CANAL[order.channel] || order.channel || '')} · ${order.order_type === 'delivery' ? 'A domicilio' : 'Para recoger'}</div>
      <div class="s"></div>${filas}<div class="s"></div>
      ${order.notes ? `<div><b>NOTA:</b> ${escHtml(order.notes)}</div><div class="s"></div>` : ''}
      <div>Cliente: ${escHtml(order.customer_name || '-')}</div></body></html>`);
    doc.close();
    setTimeout(() => fr.contentWindow.print(), 150);
  }

  async function imprimirComanda(business, order, items) {
    if (serialPort && serialPort.writable) {
      const writer = serialPort.writable.getWriter();
      try {
        await writer.write(bytesComanda(business, order, items));
        return { mode: 'escpos_serial' };
      } catch (err) {
        console.warn('[ThermalPrinter] Falló la comanda por USB, se usa impresión del navegador:', err);
      } finally {
        writer.releaseLock();
      }
    }
    iframeComanda(business, order, items);
    return { mode: 'print_80mm' };
  }

  global.FogonPrinter = {
    conectarImpresoraSerial,
    reconectarAutorizada,
    imprimirTicket,
    imprimirPrueba,
    imprimirComanda,
    estadoImpresora,
  };
})(window);
