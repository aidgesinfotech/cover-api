/**
 * Hostinger FTP — same credentials as demo-api/config/config.js
 * Override via api/.env if needed.
 */
export const ftpConfig = {
  host: process.env.FTP_HOST || '145.79.213.97',
  user: process.env.FTP_USER || 'u541604210.asset.sunkarseekho.com',
  password: process.env.FTP_PASSWORD || 'Aidges@1011',
  secure: process.env.FTP_SECURE === 'true',
  baseURL: (process.env.FTP_BASE_URL || 'asset.sunkarseekho.com')
    .replace(/^https?:\/\//, '')
    .replace(/\/+$/, ''),
  uploadDir: process.env.FTP_UPLOAD_DIR || '/public_html/',
};
