import dotenv from 'dotenv';
import pool from '../config/db.js';
import { runMigrations } from '../db/migrate.js';

dotenv.config();

runMigrations()
  .then(() => {
    console.log('Database initialized successfully.');
    return pool.end();
  })
  .catch((err) => {
    console.error('DB init failed:', err.message);
    process.exit(1);
  });
