import { Router } from 'express';
import multer from 'multer';
import AppError from '../utils/AppError.js';
import { processBatchResearch } from '../controllers/batchResearchController.js';

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 1024 * 1024, // 1 MB max CSV size
  },
  fileFilter: (req, file, cb) => {
    const isCsvName = file.originalname?.toLowerCase().endsWith('.csv');
    const isCsvMime =
      file.mimetype === 'text/csv' ||
      file.mimetype === 'application/vnd.ms-excel' ||
      file.mimetype === 'text/plain';

    if (!isCsvName && !isCsvMime) {
      return cb(new AppError('Only .csv files are allowed for batch upload.', 400));
    }
    return cb(null, true);
  },
});

/**
 * Handles multipart/form-data CSV uploads when Content-Type is multipart,
 * while also allowing JSON payloads ({ csvText } or { companies }) seamlessly.
 */
const optionalCsvUpload = (req, res, next) => {
  if (!req.is('multipart/form-data')) {
    return next();
  }

  return upload.single('file')(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      return next(new AppError(`CSV upload error: ${err.message}`, 400));
    }
    if (err) {
      return next(err);
    }
    return next();
  });
};

router.post('/', optionalCsvUpload, processBatchResearch);

export default router;

