import app from './src/app.js';
import { runMigrations } from './src/db/migrate.js';
import { testConnection } from './src/config/db.js';

let booted = false;

async function boot() {
  if (booted) return;
  booted = true;
  await testConnection();
  await runMigrations();
}

export default async function handler(req, res) {
  try {
    await boot();
    return app(req, res);
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message || 'Server error' });
  }
}

