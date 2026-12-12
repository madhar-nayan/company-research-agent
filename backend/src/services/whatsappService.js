import crypto from 'crypto';
import axios from 'axios';
import AppError from '../utils/AppError.js';

/**
 * Returns non-sensitive WhatsApp integration status (never exposes tokens).
 */
export const getWhatsAppStatus = () => {
  const token = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  const configured = Boolean(token && phoneNumberId);

  return {
    configured,
    mode: configured ? 'live' : 'simulator',
    apiVersion: process.env.WHATSAPP_API_VERSION || 'v21.0',
  };
};

/**
 * Formats a Research report into a readable WhatsApp summary message,
 * optionally including AI-generated meeting preparation questions.
 */
export const formatResearchSummaryMessage = (
  report,
  { includeQuestions = true } = {}
) => {
  const lines = [
    `*${report.companyName || 'Company Research Report'}*`,
    `Website: ${report.website || 'Not found'}`,
    `Business Type: ${report.businessType || 'Pending'}`,
    `Industry: ${report.industry || 'Not found'}`,
    `Employee Size: ${report.employeeSize || 'Not found'}`,
    `Headquarters: ${report.headquarters || 'Not found'}`,
    '',
    `*Summary:*`,
    report.companyDescription || 'Not found',
  ];

  if (Array.isArray(report.competitors) && report.competitors.length > 0) {
    lines.push('', `*Competitors:* ${report.competitors.join(', ')}`);
  }

  if (
    includeQuestions &&
    Array.isArray(report.discoveryQuestions) &&
    report.discoveryQuestions.length > 0
  ) {
    lines.push('', `*Meeting Prep Questions:*`);
    report.discoveryQuestions.forEach((q, idx) => {
      lines.push(`${idx + 1}. ${q}`);
    });
  }

  return lines.join('\n');
};

/**
 * Sends a text message via Meta WhatsApp Cloud API when credentials exist,
 * or returns a clearly labeled simulator payload when credentials are missing.
 */
export const sendWhatsAppMessage = async ({ to, message }) => {
  if (!to || typeof to !== 'string' || !to.trim()) {
    throw new AppError('Recipient WhatsApp number (to) is required.', 400);
  }
  if (!message || typeof message !== 'string' || !message.trim()) {
    throw new AppError('Message body is required.', 400);
  }

  const cleanTo = to.trim().replace(/[^\d+]/g, '');
  const { configured, apiVersion } = getWhatsAppStatus();

  if (!configured) {
    return {
      simulated: true,
      delivered: false,
      provider: 'whatsapp-simulator',
      notice:
        'Meta WhatsApp credentials are not configured. Simulated message only — no real WhatsApp message was sent.',
      to: cleanTo,
      message: message.trim(),
      timestamp: new Date().toISOString(),
    };
  }

  const token = process.env.WHATSAPP_ACCESS_TOKEN.trim();
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID.trim();
  const url = `https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`;

  try {
    const response = await axios.post(
      url,
      {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: cleanTo,
        type: 'text',
        text: {
          preview_url: false,
          body: message.trim().slice(0, 4096),
        },
      },
      {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        timeout: 15000,
      }
    );

    return {
      simulated: false,
      delivered: true,
      provider: 'meta-whatsapp-cloud-api',
      messageId: response.data?.messages?.[0]?.id || null,
      to: cleanTo,
      message: message.trim(),
      timestamp: new Date().toISOString(),
    };
  } catch (error) {
    const metaMessage =
      error?.response?.data?.error?.message ||
      error?.message ||
      'Meta WhatsApp API request failed';
    throw new AppError(`WhatsApp send failed: ${metaMessage}`, 502);
  }
};

/**
 * Validates Meta X-Hub-Signature-256 header when WHATSAPP_APP_SECRET is set.
 */
export const verifyWebhookSignature = (rawBody, signatureHeader) => {
  const appSecret = process.env.WHATSAPP_APP_SECRET?.trim();
  if (!appSecret) return true;
  if (!signatureHeader || !rawBody) return false;

  const expectedSig = `sha256=${crypto
    .createHmac('sha256', appSecret)
    .update(rawBody)
    .digest('hex')}`;

  const a = Buffer.from(expectedSig);
  const b = Buffer.from(String(signatureHeader));
  if (a.length !== b.length) return false;

  return crypto.timingSafeEqual(a, b);
};

/**
 * Extracts sender and message text from either a Meta Cloud API webhook payload
 * or a simulator request body.
 */
export const parseIncomingWebhookPayload = (body = {}) => {
  // Simulator mode payload
  if (body.simulator === true || typeof body.companyName === 'string' || typeof body.message === 'string') {
    const rawText = (body.companyName || body.message || '').trim();
    const from = String(body.from || '+15550000000').trim();
    return {
      isSimulatorRequest: true,
      from,
      text: rawText,
      companyName: extractCompanyNameFromText(rawText),
    };
  }

  // Meta WhatsApp Cloud API payload
  const entry = body?.entry?.[0];
  const change = entry?.changes?.[0];
  const value = change?.value;
  const incomingMsg = value?.messages?.[0];

  if (!incomingMsg) {
    return {
      isSimulatorRequest: false,
      isStatusCallback: Boolean(value?.statuses?.length),
      from: '',
      text: '',
      companyName: '',
    };
  }

  const from = incomingMsg.from || '';
  const text = incomingMsg.text?.body?.trim() || '';

  return {
    isSimulatorRequest: false,
    isStatusCallback: false,
    from,
    text,
    companyName: extractCompanyNameFromText(text),
  };
};

/**
 * Extracts a company name from incoming text (e.g., "research Stripe" -> "Stripe").
 */
export const extractCompanyNameFromText = (text = '') => {
  const cleaned = String(text)
    .trim()
    .replace(/^(?:research|lookup|analyze|company|find)\s+/i, '')
    .trim();

  if (cleaned.length < 2 || cleaned.length > 120) return '';
  return cleaned;
};

export default {
  getWhatsAppStatus,
  formatResearchSummaryMessage,
  sendWhatsAppMessage,
  verifyWebhookSignature,
  parseIncomingWebhookPayload,
};

