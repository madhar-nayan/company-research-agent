/**
 * Wraps async route handlers so rejected promises automatically
 * forward to Express centralized error-handling middleware.
 */
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

export default asyncHandler;

