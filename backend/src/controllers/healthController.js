import mongoose from 'mongoose';

/**
 * GET /api/health
 * Returns API health, MongoDB connection state, and available endpoint groups.
 */
export const getHealthStatus = (req, res) => {
  const dbStates = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };

  const database = dbStates[mongoose.connection.readyState] || 'unknown';
  const timestamp = new Date().toISOString();
  const endpoints = {
    research: true,
    batch: true,
    export: true,
    whatsapp: true,
  };

  return res.status(200).json({
    success: true,
    status: 'ok',
    message: 'Company Research AI Agent backend is running',
    database,
    timestamp,
    endpoints,
    data: {
      status: 'ok',
      database,
      uptime: Number(process.uptime().toFixed(2)),
      environment: process.env.NODE_ENV || 'development',
      timestamp,
      endpoints,
    },
  });
};
