import { sanitizeMongoMessage } from '../config/db.js';

/**
 * Centralized Express error-handling middleware.
 * Normalizes operational, JSON syntax, and Mongoose/MongoDB errors
 * while ensuring database credentials are never exposed.
 */
const errorHandler = (err, req, res, next) => {
  let statusCode = err.statusCode || 500;
  let message = sanitizeMongoMessage(err.message || 'Internal server error');
  let errors = err.errors || null;

  // Handle malformed JSON request body
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    statusCode = 400;
    message = 'Invalid JSON payload in request body';
  }

  // Handle Mongoose invalid ObjectId cast error
  if (err.name === 'CastError') {
    statusCode = 400;
    message = `Invalid value for ${err.path}`;
  }

  // Handle Mongoose schema validation error
  if (err.name === 'ValidationError') {
    statusCode = 400;
    message = 'Database validation failed';
    errors = Object.values(err.errors).map((e) => ({
      field: e.path,
      message: e.message,
    }));
  }

  // Handle MongoDB duplicate key error
  if (err.code === 11000) {
    statusCode = 409;
    const fields = Object.keys(err.keyValue || {});
    message = `Duplicate value for field: ${fields.join(', ')}`;
  }

  // Handle MongoDB connection/network errors safely
  if (
    err.name === 'MongooseServerSelectionError' ||
    err.name === 'MongoServerSelectionError' ||
    err.name === 'MongoNetworkError'
  ) {
    statusCode = 503;
    message = 'Database service is temporarily unavailable';
    errors = null;
  }

  if (statusCode >= 500) {
    console.error('[Server Error]', sanitizeMongoMessage(err.stack || err.message));
  }

  const response = {
    success: false,
    message,
  };

  if (errors) {
    response.errors = errors;
  }

  if (process.env.NODE_ENV === 'development' && err.stack) {
    response.stack = sanitizeMongoMessage(err.stack);
  }

  return res.status(statusCode).json(response);
};

export default errorHandler;
