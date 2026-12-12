import AppError from '../utils/AppError.js';

/**
 * Handles requests to undefined routes and forwards a 404 AppError.
 */
const notFound = (req, res, next) => {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404));
};

export default notFound;

