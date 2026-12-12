import { Router } from 'express';
import {
  createResearch,
  deleteResearchById,
  getResearchById,
  getResearchHistory,
} from '../controllers/researchController.js';
import {
  validateCreateResearch,
  validateHistoryQuery,
  validateObjectId,
} from '../middleware/validateRequest.js';

const router = Router();

// Static routes must be registered before parameterized :id routes
router.post('/', validateCreateResearch, createResearch);
router.get('/history', validateHistoryQuery, getResearchHistory);

// Parameterized routes
router.get('/:id', validateObjectId('id'), getResearchById);
router.delete('/:id', validateObjectId('id'), deleteResearchById);

export default router;

