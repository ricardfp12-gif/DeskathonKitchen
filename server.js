require('dotenv').config();
const path = require('path');
const express = require('express');
const { initDB } = require('./src/config/db');
const { prepararDemo } = require('./src/config/seed');

const onboardingRoutes = require('./src/routes/onboarding.routes');
const storeRoutes = require('./src/routes/store.routes');
const posRoutes = require('./src/routes/pos.routes');
const kdsRoutes = require('./src/routes/kds.routes');
const adminRoutes = require('./src/routes/admin.routes');
const wizardRoutes = require('./src/routes/wizard.routes');
const panelRoutes = require('./src/routes/panel.routes');
const deskaRoutes = require('./src/routes/deska.routes');

const app = express();
app.set('trust proxy', true); // URLs públicas correctas detrás de Render/Railway
const PORT = process.env.PORT || 3000;

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'src', 'views'));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// Montar módulos operativos
app.use('/', onboardingRoutes);
app.use('/', wizardRoutes);
app.use('/', panelRoutes);
app.use('/', deskaRoutes);
app.use('/', storeRoutes);
app.use('/', posRoutes);
app.use('/', kdsRoutes);
app.use('/', adminRoutes);

// Manejador de errores limpio
app.use((err, req, res, _next) => {
  console.error('[Server Error]', err);
  res.status(500).send(`
    <div style="font-family:sans-serif;max-width:560px;margin:60px auto;padding:24px;border:1px solid #e5e0d8;border-radius:12px;">
      <h2 style="color:#d94e1f;margin-top:0;">Error en FogónAI</h2>
      <p>${err.message || 'Ocurrió un error inesperado.'}</p>
      <a href="/" style="color:#1c1917;font-weight:bold;">Volver al inicio</a>
    </div>
  `);
});

async function start() {
  try {
    await initDB();
    // Demo de 1 clic: negocio de ejemplo + pedidos del día (idempotente)
    if (process.env.DEMO_SEED !== 'false') await prepararDemo();
    app.listen(PORT, () => {
      console.log(`\n🔥 FogónAI corriendo en http://localhost:${PORT}`);
      console.log(`   - Onboarding:  http://localhost:${PORT}/`);
      console.log(`   - Asistente:   http://localhost:${PORT}/montar`);
      console.log(`   - Deska:      http://localhost:${PORT}/deska`);
      console.log(`   - Demo:        http://localhost:${PORT}/panel/brazas-del-barrio\n`);
    });
  } catch (err) {
    console.error('[Startup Error] Verifica que PostgreSQL esté activo y DATABASE_URL sea correcta:', err.message);
    process.exit(1);
  }
}

start();
