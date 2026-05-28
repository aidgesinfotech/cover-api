import dotenv from 'dotenv';
import { testConnection } from './config/db.js';
import { runMigrations } from './db/migrate.js';
import app from './app.js';

dotenv.config();

const PORT = Number(process.env.PORT) || 5646;

async function start() {
  try {
    await testConnection();
    await runMigrations();
    console.log('[db] Tables verified / created');
  } catch (err) {
    console.error('[db] Startup migration failed:', err.message);
    process.exit(1);
  }

  const server = app.listen(PORT, () => {
    console.log(`API running on http://localhost:${PORT}`);
    console.log(`Health: http://localhost:${PORT}/api/health`);
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`\nPort ${PORT} is already in use.`);
      console.error('Stop the other app or change PORT in api/.env (COVER uses 5647, PRINTING uses 5646).\n');
      process.exit(1);
    }
    console.error('Server error:', err);
    process.exit(1);
  });
}

start();
