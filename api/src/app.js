import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { testConnection } from './config/db.js';
import authRoutes from './routes/auth.js';
import categoryRoutes from './routes/categories.js';
import coverRoutes from './routes/covers.js';
import statsRoutes from './routes/stats.js';
import generalSettingRoutes from './routes/generalSetting.js';
import uploadRoutes from './routes/upload.js';
import policyRoutes from './routes/policies.js';
import brandRoutes from './routes/brands.js';
import deviceModelRoutes from './routes/deviceModels.js';
import catalogRoutes from './routes/catalog.js';
import shortsRoutes from './routes/shorts.js';
import heroBannersRoutes from './routes/heroBanners.js';
import productTemplatesRoutes from './routes/productTemplates.js';
import aboutPageRoutes from './routes/aboutPage.js';
import contactRoutes from './routes/contact.js';
import ordersRoutes from './routes/orders.js';
import couponsRoutes from './routes/coupons.js';
import customerAuthRoutes from './routes/customerAuth.js';
import customersRoutes from './routes/customers.js';
import paymentMethodsRoutes from './routes/paymentMethods.js';

dotenv.config();

const app = express();
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const corsOrigins = (process.env.CORS_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(compression());
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || corsOrigins.includes('*') || corsOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error(`CORS blocked for origin: ${origin}`));
      }
    },
    credentials: true,
  }),
);
app.use(express.json({ limit: '5mb' }));
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

app.get('/api/health', async (_req, res) => {
  try {
    await testConnection();
    res.json({ success: true, message: 'API & database OK' });
  } catch (err) {
    res.status(503).json({ success: false, message: err.message });
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/customer-auth', customerAuthRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/covers', coverRoutes);
app.use('/api/stats', statsRoutes);
app.use('/api/general-setting', generalSettingRoutes);
app.use('/api/file', uploadRoutes);
app.use('/api/policies', policyRoutes);
app.use('/api/brands', brandRoutes);
app.use('/api/device-models', deviceModelRoutes);
app.use('/api/catalog', catalogRoutes);
app.use('/api/shorts', shortsRoutes);
app.use('/api/hero-banners', heroBannersRoutes);
app.use('/api/product-templates', productTemplatesRoutes);
app.use('/api/about-page', aboutPageRoutes);
app.use('/api/contact', contactRoutes);
app.use('/api/orders', ordersRoutes);
app.use('/api/coupons', couponsRoutes);
app.use('/api/customers', customersRoutes);
app.use('/api/payment-methods', paymentMethodsRoutes);

app.use((_req, res) => {
  res.status(404).json({ success: false, message: 'Route not found' });
});

app.use((err, _req, res, _next) => {
  const message = err.message || 'Server error';
  const status = message.includes('CORS') ? 403 : 500;
  res.status(status).json({ success: false, message });
});

export default app;

