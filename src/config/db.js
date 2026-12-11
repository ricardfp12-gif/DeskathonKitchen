const path = require('path');
const fs = require('fs');
const { Pool } = require('pg');
require('dotenv').config();

const connectionString =
  process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/fogonai';

let activeEngine = null; // 'pg' | 'sqlite'
let pgPool = null;
let sqliteDb = null;

const PG_SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS businesses (
    id SERIAL PRIMARY KEY,
    slug VARCHAR(120) UNIQUE NOT NULL,
    name VARCHAR(160) NOT NULL,
    concept TEXT NOT NULL,
    slogan VARCHAR(220) DEFAULT '',
    description TEXT DEFAULT '',
    city VARCHAR(120) DEFAULT 'Guadalajara, Jal.',
    whatsapp VARCHAR(30) DEFAULT '',
    fixed_costs_monthly NUMERIC(12,2) DEFAULT 0,
    menu_pdf_path VARCHAR(255) DEFAULT '',
    prep_time_avg INTEGER DEFAULT 15,
    created_at TIMESTAMPTZ DEFAULT NOW()
  );

  CREATE TABLE IF NOT EXISTS menu_items (
    id SERIAL PRIMARY KEY,
    business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    name VARCHAR(160) NOT NULL,
    category VARCHAR(80) DEFAULT 'Especialidades',
    description TEXT DEFAULT '',
    ingredients_json JSONB DEFAULT '[]'::jsonb,
    ingredient_cost NUMERIC(10,2) DEFAULT 0,
    packaging_cost NUMERIC(10,2) DEFAULT 0,
    waste_cost NUMERIC(10,2) DEFAULT 0,
    total_cost NUMERIC(10,2) DEFAULT 0,
    price_direct NUMERIC(10,2) DEFAULT 0,
    price_delivery NUMERIC(10,2) DEFAULT 0,
    margin_pct NUMERIC(6,2) DEFAULT 0,
    net_profit NUMERIC(10,2) DEFAULT 0,
    is_available BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW()
  );

  CREATE TABLE IF NOT EXISTS orders (
    id SERIAL PRIMARY KEY,
    business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    folio VARCHAR(40) NOT NULL,
    customer_name VARCHAR(140) DEFAULT 'Cliente Mostrador',
    customer_phone VARCHAR(30) DEFAULT '',
    customer_address TEXT DEFAULT '',
    order_type VARCHAR(30) DEFAULT 'counter',
    channel VARCHAR(30) DEFAULT 'pos',
    payment_method VARCHAR(30) DEFAULT 'cash',
    payment_status VARCHAR(30) DEFAULT 'paid',
    stripe_session_id VARCHAR(255) DEFAULT '',
    subtotal NUMERIC(12,2) DEFAULT 0,
    total NUMERIC(12,2) DEFAULT 0,
    cash_received NUMERIC(12,2) DEFAULT 0,
    change_given NUMERIC(12,2) DEFAULT 0,
    status VARCHAR(30) DEFAULT 'pending',
    notes TEXT DEFAULT '',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
  );

  CREATE TABLE IF NOT EXISTS order_items (
    id SERIAL PRIMARY KEY,
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    menu_item_id INTEGER REFERENCES menu_items(id) ON DELETE SET NULL,
    item_name VARCHAR(160) NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 1,
    unit_price NUMERIC(10,2) NOT NULL DEFAULT 0,
    line_total NUMERIC(12,2) NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS fixed_expenses (
    id SERIAL PRIMARY KEY,
    business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    concept VARCHAR(160) NOT NULL,
    category VARCHAR(80) DEFAULT 'Operación',
    amount_monthly NUMERIC(12,2) NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW()
  );

  CREATE TABLE IF NOT EXISTS supply_purchases (
    id SERIAL PRIMARY KEY,
    business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    supplier VARCHAR(140) DEFAULT 'Mercado de Abastos',
    item_name VARCHAR(160) NOT NULL,
    quantity_label VARCHAR(80) DEFAULT '1 lote',
    amount NUMERIC(12,2) NOT NULL DEFAULT 0,
    purchased_at TIMESTAMPTZ DEFAULT NOW()
  );
`;

const SQLITE_SCHEMA_SQL = `
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS businesses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    concept TEXT NOT NULL,
    slogan TEXT DEFAULT '',
    description TEXT DEFAULT '',
    city TEXT DEFAULT 'Guadalajara, Jal.',
    whatsapp TEXT DEFAULT '',
    fixed_costs_monthly REAL DEFAULT 0,
    menu_pdf_path TEXT DEFAULT '',
    prep_time_avg INTEGER DEFAULT 15,
    created_at TEXT DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS menu_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    category TEXT DEFAULT 'Especialidades',
    description TEXT DEFAULT '',
    ingredients_json TEXT DEFAULT '[]',
    ingredient_cost REAL DEFAULT 0,
    packaging_cost REAL DEFAULT 0,
    waste_cost REAL DEFAULT 0,
    total_cost REAL DEFAULT 0,
    price_direct REAL DEFAULT 0,
    price_delivery REAL DEFAULT 0,
    margin_pct REAL DEFAULT 0,
    net_profit REAL DEFAULT 0,
    is_available INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    folio TEXT NOT NULL,
    customer_name TEXT DEFAULT 'Cliente Mostrador',
    customer_phone TEXT DEFAULT '',
    customer_address TEXT DEFAULT '',
    order_type TEXT DEFAULT 'counter',
    channel TEXT DEFAULT 'pos',
    payment_method TEXT DEFAULT 'cash',
    payment_status TEXT DEFAULT 'paid',
    stripe_session_id TEXT DEFAULT '',
    subtotal REAL DEFAULT 0,
    total REAL DEFAULT 0,
    cash_received REAL DEFAULT 0,
    change_given REAL DEFAULT 0,
    status TEXT DEFAULT 'pending',
    notes TEXT DEFAULT '',
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    menu_item_id INTEGER REFERENCES menu_items(id) ON DELETE SET NULL,
    item_name TEXT NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 1,
    unit_price REAL NOT NULL DEFAULT 0,
    line_total REAL NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS fixed_expenses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    concept TEXT NOT NULL,
    category TEXT DEFAULT 'Operación',
    amount_monthly REAL NOT NULL DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS supply_purchases (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    business_id INTEGER NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    supplier TEXT DEFAULT 'Mercado de Abastos',
    item_name TEXT NOT NULL,
    quantity_label TEXT DEFAULT '1 lote',
    amount REAL NOT NULL DEFAULT 0,
    purchased_at TEXT DEFAULT (datetime('now'))
  );
`;

// Migraciones aditivas (asistente paso a paso). Seguras de re-ejecutar.
const BUSINESS_COLUMNS = [
  ['cuisine_type', "VARCHAR(80) DEFAULT ''", "TEXT DEFAULT ''"],
  ['brand_color', "VARCHAR(9) DEFAULT '#D94E1F'", "TEXT DEFAULT '#D94E1F'"],
  ['brand_initials', "VARCHAR(4) DEFAULT ''", "TEXT DEFAULT ''"],
  // Negocios previos al asistente se consideran completos (5)
  ['wizard_step', 'INTEGER DEFAULT 5', 'INTEGER DEFAULT 5'],
  // Checklist de equipo y resultado de la impresión de prueba (paso 3)
  ['equipment_json', "TEXT DEFAULT '{}'", "TEXT DEFAULT '{}'"],
];

function migrarPg() {
  return BUSINESS_COLUMNS.map(([col, pgType]) => `ALTER TABLE businesses ADD COLUMN IF NOT EXISTS ${col} ${pgType};`).join('\n');
}

function migrarSqlite() {
  const existentes = sqliteDb.prepare('PRAGMA table_info(businesses)').all().map((c) => c.name);
  for (const [col, , sqliteType] of BUSINESS_COLUMNS) {
    if (!existentes.includes(col)) sqliteDb.exec(`ALTER TABLE businesses ADD COLUMN ${col} ${sqliteType};`);
  }
}

const SQLITE_TS = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;

function runSqliteQuery(sql, params = []) {
  const trimmed = sql.trim();
  if (/^(BEGIN|COMMIT|ROLLBACK)$/i.test(trimmed)) {
    sqliteDb.exec(trimmed);
    return { rows: [], rowCount: 0 };
  }

  let translated = sql
    .replace(/::(int|numeric|text|jsonb)(\[\])?/gi, '')
    .replace(/created_at::date\s*=\s*CURRENT_DATE/gi, "date(created_at, 'localtime') = date('now', 'localtime')")
    .replace(/NOW\(\)/gi, "datetime('now')")
    .replace(/SET\s+is_available\s*=\s*NOT\s+is_available/gi, 'SET is_available = CASE WHEN is_available = 1 THEN 0 ELSE 1 END');

  // Expandir = ANY($n::int[]) o = ANY($n)
  const finalParams = [];
  translated = translated.replace(/=\s*ANY\(\$(\d+)\)/gi, (_m, idxStr) => {
    const arr = params[Number(idxStr) - 1] || [];
    if (!Array.isArray(arr) || arr.length === 0) return 'IN (NULL)';
    const placeholders = arr.map((v) => {
      finalParams.push(v);
      return '?';
    });
    return `IN (${placeholders.join(',')})`;
  });

  // Reemplazar $1, $2... restantes en orden
  if (finalParams.length === 0) {
    translated = translated.replace(/\$(\d+)/g, (_m, idxStr) => {
      const val = params[Number(idxStr) - 1];
      finalParams.push(val === true ? 1 : val === false ? 0 : val ?? null);
      return '?';
    });
  } else {
    // Caso mixto (ej. $1 seguido de ANY($2))
    const ordered = [];
    translated = sql
      .replace(/::(int|numeric|text|jsonb)(\[\])?/gi, '')
      .replace(/created_at::date\s*=\s*CURRENT_DATE/gi, "date(created_at, 'localtime') = date('now', 'localtime')")
      .replace(/NOW\(\)/gi, "datetime('now')")
      .replace(/=\s*ANY\(\$(\d+)\)|\$(\d+)/gi, (match, anyIdx, stdIdx) => {
        if (anyIdx) {
          const arr = params[Number(anyIdx) - 1] || [];
          if (!Array.isArray(arr) || arr.length === 0) return 'IN (NULL)';
          return `IN (${arr.map((v) => { ordered.push(v); return '?'; }).join(',')})`;
        }
        const val = params[Number(stdIdx) - 1];
        ordered.push(val === true ? 1 : val === false ? 0 : val ?? null);
        return '?';
      });
    finalParams.length = 0;
    finalParams.push(...ordered);
  }

  const stmt = sqliteDb.prepare(translated);
  const returnsRows = /^\s*SELECT/i.test(translated) || /\bRETURNING\b/i.test(translated);

  if (returnsRows) {
    const rows = stmt.all(...finalParams).map((r) => {
      if ('is_available' in r) r.is_available = Boolean(r.is_available);
      // SQLite guarda CURRENT_TIMESTAMP en UTC sin zona; se entrega en ISO con Z
      // para que el navegador no lo lea como hora local (igual que PostgreSQL).
      for (const k of Object.keys(r)) {
        if (typeof r[k] === 'string' && SQLITE_TS.test(r[k])) r[k] = r[k].replace(' ', 'T') + 'Z';
      }
      return r;
    });
    return { rows, rowCount: rows.length };
  }

  const info = stmt.run(...finalParams);
  return { rows: [], rowCount: Number(info.changes || 0) };
}

async function initDB() {
  if (activeEngine) return { isInMemory: activeEngine === 'sqlite' };

  try {
    const testPool = new Pool({
      connectionString,
      connectionTimeoutMillis: 1500,
      ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : false,
    });
    const client = await testPool.connect();
    try {
      await client.query(PG_SCHEMA_SQL);
      await client.query(migrarPg());
      pgPool = testPool;
      activeEngine = 'pg';
      console.log('[DB] Conectado a PostgreSQL externo y tablas verificadas.');
      return { isInMemory: false };
    } finally {
      client.release();
    }
  } catch (err) {
    console.warn(`[DB] PostgreSQL externo no disponible (${err.code || err.message}). Usando SQLite nativo persistente (node:sqlite)...`);
  }

  const { DatabaseSync } = require('node:sqlite');
  const dataDir = path.join(__dirname, '..', '..', 'data');
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
  const dbPath = path.join(dataDir, 'fogonai.sqlite');
  sqliteDb = new DatabaseSync(dbPath);
  sqliteDb.exec(SQLITE_SCHEMA_SQL);
  migrarSqlite();
  activeEngine = 'sqlite';
  console.log(`[DB] Base de datos local persistente lista en ${dbPath}`);
  return { isInMemory: true };
}

const pool = {
  async query(text, params) {
    if (!activeEngine) await initDB();
    if (activeEngine === 'pg') return pgPool.query(text, params);
    return runSqliteQuery(text, params);
  },
  async connect() {
    if (!activeEngine) await initDB();
    if (activeEngine === 'pg') return pgPool.connect();
    return {
      query: async (text, params) => runSqliteQuery(text, params),
      release: () => {},
    };
  },
};

module.exports = { pool, initDB };
