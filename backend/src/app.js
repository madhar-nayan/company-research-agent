import express from 'express';
import cors from 'cors';
import authRoutes from './routes/authRoutes.js';
import healthRoutes from './routes/healthRoutes.js';
import researchRoutes from './routes/researchRoutes.js';
import batchResearchRoutes from './routes/batchResearchRoutes.js';
import exportRoutes from './routes/exportRoutes.js';
import whatsappRoutes from './routes/whatsappRoutes.js';
import { protect } from './middleware/authMiddleware.js';
import notFound from './middleware/notFound.js';
import errorHandler from './middleware/errorHandler.js';
import { sendSuccess } from './utils/apiResponse.js';

const app = express();

// CORS configuration
app.use(
  cors({
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
  })
);

// Body parsers (preserve rawBody for Meta WhatsApp webhook HMAC validation)
app.use(
  express.json({
    limit: '1mb',
    verify: (req, res, buf) => {
      req.rawBody = buf;
    },
  })
);
app.use(express.urlencoded({ extended: true }));

// Root endpoint
app.get('/', (req, res) => {
  return sendSuccess(res, {
    message: 'Company Research AI Agent API',
    data: {
      healthCheck: '/api/health',
      authBase: '/api/auth',
      researchBase: '/api/research',
      batchResearch: '/api/research/batch',
      exportBase: '/api/export',
      whatsappBase: '/api/whatsapp',
    },
  });
});

// Public routes
app.use('/api/health', healthRoutes);
app.use('/api/auth', authRoutes);

// Protected API routes (batch route mounted before /api/research/:id)
app.use('/api/research/batch', protect, batchResearchRoutes);
app.use('/api/research', protect, researchRoutes);
app.use('/api/export', protect, exportRoutes);
app.use('/api/whatsapp', whatsappRoutes);

// 404 and centralized error handling (must be registered last)
app.use(notFound);
app.use(errorHandler);

export default app;
