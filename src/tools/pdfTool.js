const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');
const mxn = (v, d = 2) => Number(v).toLocaleString('es-MX', { minimumFractionDigits: d, maximumFractionDigits: d });

const MENUS_DIR = path.join(__dirname, '..', '..', 'public', 'menus');

function ensureMenusDir() {
  if (!fs.existsSync(MENUS_DIR)) {
    fs.mkdirSync(MENUS_DIR, { recursive: true });
  }
}

/**
 * Genera un Menú PDF profesional editorial en public/menus/<slug>-menu.pdf
 */
function generarMenuPDF(business, menuItems) {
  return new Promise((resolve, reject) => {
    try {
      ensureMenusDir();
      const fileName = `${business.slug}-menu.pdf`;
      const fullPath = path.join(MENUS_DIR, fileName);
      const publicUrl = `/menus/${fileName}`;

      const doc = new PDFDocument({ size: 'LETTER', margin: 48 });
      const stream = fs.createWriteStream(fullPath);
      doc.pipe(stream);

      // Encabezado editorial cálido
      doc.rect(0, 0, doc.page.width, 130).fill('#1C1917');
      doc
        .fillColor('#FAF8F5')
        .font('Helvetica-Bold')
        .fontSize(26)
        .text(business.name.toUpperCase(), 48, 36, { align: 'left' });

      if (business.slogan) {
        doc
          .fillColor('#FDBA74')
          .font('Helvetica-Oblique')
          .fontSize(12)
          .text(business.slogan, 48, 70);
      }

      doc
        .fillColor('#E5E0D8')
        .font('Helvetica')
        .fontSize(10)
        .text(
          `${business.city || 'México'}  •  Pedidos por WhatsApp: ${business.whatsapp || 'En tienda'}  •  Precios en MXN`,
          48,
          96
        );

      doc.moveDown(3);
      let y = 152;

      // Agrupar por categoría
      const grouped = {};
      for (const item of menuItems) {
        const cat = item.category || 'Especialidades';
        if (!grouped[cat]) grouped[cat] = [];
        grouped[cat].push(item);
      }

      for (const [category, items] of Object.entries(grouped)) {
        if (y > 680) {
          doc.addPage();
          y = 54;
        }

        doc
          .fillColor('#D94E1F')
          .font('Helvetica-Bold')
          .fontSize(14)
          .text(category.toUpperCase(), 48, y);

        y += 20;
        doc
          .moveTo(48, y - 4)
          .lineTo(doc.page.width - 48, y - 4)
          .strokeColor('#E5E0D8')
          .lineWidth(1)
          .stroke();

        for (const item of items) {
          if (y > 700) {
            doc.addPage();
            y = 54;
          }

          const priceText = `$${mxn(item.price_direct, 0)} MXN`;
          doc
            .fillColor('#1C1917')
            .font('Helvetica-Bold')
            .fontSize(12)
            .text(item.name, 48, y, { width: 410 });

          doc
            .fillColor('#1C1917')
            .font('Helvetica-Bold')
            .fontSize(12)
            .text(priceText, 460, y, { width: 100, align: 'right' });

          y += 16;

          if (item.description) {
            doc
              .fillColor('#57534E')
              .font('Helvetica')
              .fontSize(9.5)
              .text(item.description, 48, y, { width: 430 });
            y = doc.y + 10;
          } else {
            y += 6;
          }
        }

        y += 10;
      }

      // Pie de página
      doc
        .fillColor('#78716C')
        .font('Helvetica')
        .fontSize(8.5)
        .text(
          `Menú generado automáticamente por FogónAI • Pide en línea en /tienda/${business.slug}`,
          48,
          doc.page.height - 46,
          { align: 'center', width: doc.page.width - 96 }
        );

      doc.end();
      stream.on('finish', () => resolve(publicUrl));
      stream.on('error', reject);
    } catch (err) {
      reject(err);
    }
  });
}

/**
 * Genera un Ticket Térmico 80mm en PDF (stream directo a respuesta HTTP)
 */
function streamTicketPDF(res, business, order, items) {
  const widthPt = 226; // ~80mm
  const estimatedHeight = 260 + items.length * 24;
  const doc = new PDFDocument({
    size: [widthPt, Math.max(320, estimatedHeight)],
    margin: 12,
  });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="ticket-${order.folio}.pdf"`);
  doc.pipe(res);

  doc.font('Courier-Bold').fontSize(11).text(business.name.toUpperCase(), { align: 'center' });
  doc.font('Courier').fontSize(8).text(business.city || 'México', { align: 'center' });
  doc.text(`WhatsApp: ${business.whatsapp || '-'}`, { align: 'center' });
  doc.text('--------------------------------', { align: 'center' });

  doc.font('Courier-Bold').fontSize(9).text(`FOLIO: ${order.folio}`);
  doc.font('Courier').fontSize(8).text(`Fecha: ${new Date(order.created_at).toLocaleString('es-MX')}`);
  doc.text(`Cliente: ${order.customer_name || 'Mostrador'}`);
  doc.text(`Canal: ${(order.channel || 'pos').toUpperCase()} | Pago: ${(order.payment_method || 'cash').toUpperCase()}`);
  doc.text('--------------------------------');

  for (const it of items) {
    const line = `${it.quantity}x ${it.item_name}`;
    const price = `$${mxn(it.line_total)}`;
    doc.font('Courier').fontSize(8).text(line, { continued: false });
    doc.text(price, { align: 'right' });
  }

  doc.text('--------------------------------');
  doc.font('Courier-Bold').fontSize(10).text(`TOTAL: $${mxn(order.total)} MXN`, {
    align: 'right',
  });

  if (Number(order.cash_received) > 0) {
    doc.font('Courier').fontSize(8).text(`Recibido: $${mxn(order.cash_received)} MXN`, {
      align: 'right',
    });
    doc.text(`Cambio:   $${mxn(order.change_given)} MXN`, {
      align: 'right',
    });
  }

  doc.moveDown(1);
  doc.font('Courier').fontSize(8).text('¡Gracias por tu compra!', { align: 'center' });
  doc.text('Powered by FogónAI', { align: 'center' });

  doc.end();
}

module.exports = { generarMenuPDF, streamTicketPDF };
