import { Router } from 'express';
import {
  getStatus,
  handleWhatsAppWebhook,
  sendWhatsAppSummary,
  verifyWhatsAppWebhook,
} from '../controllers/whatsappController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = Router();

router.get('/status', getStatus);
router.post('/send', protect, sendWhatsAppSummary);
router.get('/webhook', verifyWhatsAppWebhook);
router.post('/webhook', handleWhatsAppWebhook);

export default router;
