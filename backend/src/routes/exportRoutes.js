import { Router } from 'express';
import {
  exportReportCsv,
  exportReportJson,
  exportReportPdf,
} from '../controllers/exportController.js';
import { validateObjectId } from '../middleware/validateRequest.js';

const router = Router();

router.get('/:id/pdf', validateObjectId('id'), exportReportPdf);
router.get('/:id/csv', validateObjectId('id'), exportReportCsv);
router.get('/:id/json', validateObjectId('id'), exportReportJson);

export default router;

