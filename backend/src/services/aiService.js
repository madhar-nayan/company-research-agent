import { GoogleGenAI, Type } from '@google/genai';
import AppError from '../utils/AppError.js';
import {
  normalizeEvidenceUrl,
  validateReportEvidence,
} from '../utils/evidenceValidator.js';

/**
 * Extracts normalized evidence items from the Tavily searchCompany() output
 * or a raw evidence array.
 */
const extractEvidenceContext = (searchResults) => {
  const rawList = Array.isArray(searchResults)
    ? searchResults
    : Array.isArray(searchResults?.evidence)
    ? searchResults.evidence
    : [];

  return rawList
    .filter((item) => item && item.url && item.content)
    .slice(0, 25)
    .map((item, idx) => ({
      index: idx + 1,
      title: item.title || 'Untitled Source',
      url: normalizeEvidenceUrl(item.url) || item.url,
      tier: item.sourceTier || 'web',
      categories: Array.isArray(item.categories)
        ? item.categories
        : [item.category].filter(Boolean),
      content: String(item.content).slice(0, 1200),
    }));
};

/**
 * Lazily initializes the Gemini SDK client using GEMINI_API_KEY from .env.
 */
const getGeminiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new AppError(
      'GEMINI_API_KEY is not configured in environment variables.',
      500
    );
  }
  return new GoogleGenAI({ apiKey });
};

/**
 * OpenAPI-style JSON schema enforced by Gemini structured output.
 */
const REPORT_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  required: [
    'companyProfile',
    'businessClassification',
    'competitors',
    'decisionMakers',
    'meetingPreparation',
    'sources',
  ],
  properties: {
    companyProfile: {
      type: Type.OBJECT,
      required: [
        'companyDescription',
        'industry',
        'productsAndServices',
        'employeeSize',
        'headquarters',
        'locations',
        'recentNews',
      ],
      properties: {
        companyDescription: { type: Type.STRING },
        industry: { type: Type.STRING },
        productsAndServices: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        employeeSize: { type: Type.STRING },
        headquarters: { type: Type.STRING },
        locations: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        recentNews: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            required: ['headline', 'summary', 'sourceUrl'],
            properties: {
              headline: { type: Type.STRING },
              summary: { type: Type.STRING },
              sourceUrl: { type: Type.STRING },
            },
          },
        },
      },
    },
    businessClassification: {
      type: Type.OBJECT,
      required: ['type', 'evidence', 'reasoning'],
      properties: {
        type: {
          type: Type.STRING,
          enum: ['B2B', 'B2C', 'Both', 'Unknown'],
        },
        evidence: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        reasoning: { type: Type.STRING },
      },
    },
    competitors: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ['name', 'evidence', 'sourceUrl'],
        properties: {
          name: { type: Type.STRING },
          evidence: { type: Type.STRING },
          sourceUrl: { type: Type.STRING },
        },
      },
    },
    decisionMakers: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ['name', 'designation', 'publicProfileUrl', 'publicContactInfo'],
        properties: {
          name: { type: Type.STRING },
          designation: { type: Type.STRING },
          publicProfileUrl: { type: Type.STRING },
          publicContactInfo: { type: Type.STRING },
        },
      },
    },
    meetingPreparation: {
      type: Type.OBJECT,
      required: ['discoveryQuestions', 'objections'],
      properties: {
        discoveryQuestions: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        objections: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            required: ['objection', 'suggestedResponse'],
            properties: {
              objection: { type: Type.STRING },
              suggestedResponse: { type: Type.STRING },
            },
          },
        },
      },
    },
    sources: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ['claim', 'sourceUrl', 'confidence'],
        properties: {
          claim: { type: Type.STRING },
          sourceUrl: { type: Type.STRING },
          confidence: {
            type: Type.STRING,
            enum: ['Verified', 'Inferred', 'Not found'],
          },
        },
      },
    },
  },
};

const SYSTEM_INSTRUCTION = `You are a strict enterprise business intelligence analyst.
Your job is to synthesize a structured company research report ONLY from the provided live web search snippets.

STRICT GROUNDING RULES:
1. Use ONLY information explicitly present in the provided search results. Do NOT use outside memory or guess missing details.
2. NEVER invent employee counts, revenue figures, headquarters, locations, contact emails/phones, executive names, or source URLs.
3. Every URL you output MUST exactly match one of the URLs in the provided search results. If no matching URL exists, write "Not found".
4. If any field (such as employeeSize, headquarters, publicContactInfo, etc.) is missing from the search results, set it to "Not found" (or an empty array [] for list fields).
5. Clearly separate factual extraction (companyProfile, businessClassification, competitors, decisionMakers, sources) from meetingPreparation (which contains AI-generated sales discovery questions and objection handling tailored to the verified facts).
6. For businessClassification.type choose strictly one of: "B2B", "B2C", "Both", or "Unknown".
7. Provide 2-3 competitors ONLY if supported by the search results, otherwise return fewer or an empty list with "Not found" citations.
8. Provide exactly 3 tailored discovery questions and 2 likely objections with suggested responses in meetingPreparation.
9. For each entry in sources, label confidence strictly as "Verified" (directly stated in the source), "Inferred" (reasonably deduced from source context), or "Not found".
10. Respond with valid JSON matching the requested schema only.`;

const buildUserPrompt = (companyName, formattedEvidence) => {
  return `Analyze the following live search results for the company "${companyName}" and produce the structured JSON report.

SEARCH EVIDENCE:
${JSON.stringify(formattedEvidence, null, 2)}`;
};

/**
 * Parses raw Gemini JSON text, validates required sections, and runs the
 * evidence verification & hallucination guard against Tavily search results.
 */
export const parseAndValidateGeminiResponse = (rawText, searchResults) => {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    throw new AppError('Gemini returned an empty response.', 502);
  }

  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  let parsed;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new AppError('Gemini returned invalid JSON that failed parsing.', 502);
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new AppError('Gemini response must be a JSON object.', 502);
  }

  const requiredKeys = [
    'companyProfile',
    'businessClassification',
    'competitors',
    'decisionMakers',
    'meetingPreparation',
    'sources',
  ];

  for (const key of requiredKeys) {
    if (!(key in parsed) || parsed[key] === null || parsed[key] === undefined) {
      throw new AppError(`Gemini JSON response is missing required field: ${key}`, 502);
    }
  }

  const normalizedSearchResults =
    searchResults instanceof Set
      ? Array.from(searchResults).map((url) => ({ url, title: url, content: '' }))
      : searchResults;

  return validateReportEvidence(parsed, normalizedSearchResults);
};

/**
 * Generates a grounded, verified company research report from Tavily search results
 * using the Google Gemini API and evidenceValidator.
 */
export const generateCompanyReport = async (companyName, searchResults) => {
  if (typeof companyName !== 'string' || !companyName.trim()) {
    throw new AppError('companyName is required to generate an AI report.', 400);
  }

  const formattedEvidence = extractEvidenceContext(searchResults);

  if (formattedEvidence.length === 0) {
    throw new AppError(
      'Cannot generate AI report without live search evidence.',
      400
    );
  }

  const client = getGeminiClient();
  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

  try {
    const response = await client.models.generateContent({
      model,
      contents: buildUserPrompt(companyName.trim(), formattedEvidence),
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        responseMimeType: 'application/json',
        responseSchema: REPORT_RESPONSE_SCHEMA,
        temperature: 0.1,
      },
    });

    const verified = parseAndValidateGeminiResponse(response.text, searchResults);

    return {
      companyName: companyName.trim(),
      model,
      generatedAt: new Date().toISOString(),
      ...verified,
    };
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    const status = error?.status || error?.code;
    const statusCode = status === 429 ? 429 : 502;
    throw new AppError(
      `Gemini report generation failed: ${error?.message || 'Unknown API error'}`,
      statusCode
    );
  }
};

export default {
  generateCompanyReport,
  parseAndValidateGeminiResponse,
};
