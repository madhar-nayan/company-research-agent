import asyncHandler from '../utils/asyncHandler.js';
import AppError from '../utils/AppError.js';
import { sendSuccess } from '../utils/apiResponse.js';
import {
  executeCompanyResearchPipeline,
  fetchResearchById,
} from '../services/researchService.js';
import {
  formatResearchSummaryMessage,
  getWhatsAppStatus,
  parseIncomingWebhookPayload,
  sendWhatsAppMessage,
  verifyWebhookSignature,
} from '../services/whatsappService.js';

/**
 * GET /api/whatsapp/status
 * Returns non-sensitive integration mode ('live' or 'simulator').
 */
export const getStatus = asyncHandler(async (req, res) => {
  const status = getWhatsAppStatus();
  return sendSuccess(res, {
    message: 'WhatsApp integration status fetched',
    data: status,
  });
});

/**
 * POST /api/whatsapp/send
 * Sends a company research summary + meeting prep questions to a WhatsApp number.
 * Supports passing reportId (existing DB report), companyName (runs live research),
 * or a direct message.
 */
export const sendWhatsAppSummary = asyncHandler(async (req, res) => {
  const {
    to,
    reportId,
    companyName,
    website,
    message,
    includeQuestions = true,
  } = req.body || {};

  if (!to || typeof to !== 'string' || !to.trim()) {
    throw new AppError('Recipient WhatsApp number (to) is required.', 400);
  }

  let formattedBody = typeof message === 'string' ? message.trim() : '';
  let report = null;

  if (reportId) {
    report = await fetchResearchById(reportId, req.user._id);
    formattedBody = formatResearchSummaryMessage(report, { includeQuestions });
  } else if (companyName && typeof companyName === 'string' && companyName.trim()) {
    const pipelineOutcome = await executeCompanyResearchPipeline({
      companyName: companyName.trim(),
      website: typeof website === 'string' ? website.trim() : '',
      source: 'whatsapp',
      userId: req.user._id,
    });
    report = pipelineOutcome.report;
    formattedBody = formatResearchSummaryMessage(report, { includeQuestions });
  }

  if (!formattedBody) {
    throw new AppError(
      'Provide reportId, companyName, or a message body to send.',
      400
    );
  }

  const deliveryResult = await sendWhatsAppMessage({
    to,
    message: formattedBody,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: deliveryResult.simulated
      ? 'WhatsApp summary simulated (Meta credentials not configured; no real message sent).'
      : 'WhatsApp research summary sent successfully.',
    data: {
      delivery: deliveryResult,
      report,
    },
  });
});

/**
 * GET /api/whatsapp/webhook
 * Handles Meta WhatsApp Cloud API webhook verification challenge.
 */
export const verifyWhatsAppWebhook = (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  const configuredToken = process.env.WHATSAPP_VERIFY_TOKEN?.trim();

  if (!configuredToken) {
    return res.status(503).json({
      success: false,
      message: 'WHATSAPP_VERIFY_TOKEN is not configured on the server.',
    });
  }

  if (mode === 'subscribe' && token === configuredToken) {
    return res.status(200).send(String(challenge || ''));
  }

  return res.status(403).json({
    success: false,
    message: 'Webhook verification failed.',
  });
};

/**
 * POST /api/whatsapp/webhook
 * Receives incoming Meta WhatsApp Cloud API messages (or simulator requests).
 * If a company name is received, triggers the actual research pipeline and
 * sends/simulates the summary back to the sender.
 */
export const handleWhatsAppWebhook = asyncHandler(async (req, res) => {
  const { configured } = getWhatsAppStatus();
  const parsed = parseIncomingWebhookPayload(req.body);

  // Verify Meta signature when running live webhook requests with WHATSAPP_APP_SECRET
  if (!parsed.isSimulatorRequest && process.env.WHATSAPP_APP_SECRET?.trim()) {
    const sig = req.headers['x-hub-signature-256'];
    if (!verifyWebhookSignature(req.rawBody, sig)) {
      throw new AppError('Invalid Meta webhook signature.', 401);
    }
  }

  // Acknowledge delivery status callbacks cleanly
  if (parsed.isStatusCallback) {
    return sendSuccess(res, {
      message: 'Webhook status callback acknowledged',
      data: { acknowledged: true },
    });
  }

  if (!parsed.from && !parsed.text) {
    throw new AppError('Invalid WhatsApp webhook payload.', 400);
  }

  if (!parsed.companyName) {
    const replyResult = await sendWhatsAppMessage({
      to: parsed.from,
      message:
        'Please send a valid company name (e.g., "Stripe" or "research Microsoft") to start AI research.',
    });

    return sendSuccess(res, {
      message: 'Webhook processed (no valid company name detected)',
      data: {
        mode: configured && !parsed.isSimulatorRequest ? 'live' : 'simulator',
        incoming: { from: parsed.from, text: parsed.text },
        outgoing: replyResult,
      },
    });
  }

  let report = null;
  let researchError = '';
  let outgoingMessageText = '';

  try {
    const pipelineOutcome = await executeCompanyResearchPipeline({
      companyName: parsed.companyName,
      source: 'whatsapp',
    });
    report = pipelineOutcome.report;
    outgoingMessageText = formatResearchSummaryMessage(report, {
      includeQuestions: true,
    });
  } catch (err) {
    researchError = err?.message || 'Unable to complete company research.';
    outgoingMessageText = `Could not complete research for "${parsed.companyName}": ${researchError}`;
  }

  const outgoing = await sendWhatsAppMessage({
    to: parsed.from,
    message: outgoingMessageText,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: outgoing.simulated
      ? 'WhatsApp webhook simulated (no real WhatsApp message was sent).'
      : 'WhatsApp webhook processed and reply sent.',
    data: {
      mode: outgoing.simulated ? 'simulator' : 'live',
      incoming: {
        from: parsed.from,
        text: parsed.text,
        extractedCompanyName: parsed.companyName,
        timestamp: new Date().toISOString(),
      },
      outgoing,
      report,
      researchError: researchError || null,
    },
  });
});

