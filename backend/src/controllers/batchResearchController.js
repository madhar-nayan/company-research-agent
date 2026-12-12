import asyncHandler from '../utils/asyncHandler.js';
import AppError from '../utils/AppError.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { parseBatchCsv, validateCompanyItems } from '../utils/csvParser.js';
import { executeCompanyResearchPipeline } from '../services/researchService.js';

/**
 * Extracts and validates the batch of up to 5 companies from:
 * 1) uploaded CSV file (req.file.buffer),
 * 2) raw csvText string in req.body, or
 * 3) companies array in req.body.
 */
const extractCompaniesFromRequest = (req) => {
  if (req.file?.buffer) {
    const csvText = req.file.buffer.toString('utf-8');
    return parseBatchCsv(csvText);
  }

  if (typeof req.body?.csvText === 'string') {
    return parseBatchCsv(req.body.csvText);
  }

  if (Array.isArray(req.body?.companies)) {
    return validateCompanyItems(req.body.companies);
  }

  throw new AppError(
    'Provide a CSV file upload, csvText string, or companies array (max 5 companies).',
    400
  );
};

/**
 * POST /api/research/batch
 * Validates up to 5 companies and processes each company independently through
 * Tavily search, Gemini analysis, evidence verification, and MongoDB persistence.
 * Supports optional ?stream=true for real-time NDJSON per-company progress updates.
 */
export const processBatchResearch = asyncHandler(async (req, res) => {
  const companies = extractCompaniesFromRequest(req);
  const isStream = req.query.stream === 'true';

  if (isStream) {
    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
  }

  const writeEvent = (event) => {
    if (isStream && !res.writableEnded) {
      res.write(`${JSON.stringify(event)}\n`);
    }
  };

  writeEvent({
    type: 'init',
    total: companies.length,
    companies,
  });

  const results = [];

  for (let index = 0; index < companies.length; index += 1) {
    const { companyName, website } = companies[index];

    try {
      const outcome = await executeCompanyResearchPipeline({
        companyName,
        website,
        source: 'csv',
        userId: req.user._id,
        onProgress: ({ stage, message }) => {
          writeEvent({
            type: 'progress',
            index,
            companyName,
            website,
            stage,
            message,
          });
        },
      });

      const itemResult = {
        index,
        companyName,
        website,
        status: 'completed',
        report: outcome.report,
        verifiedFacts: outcome.verifiedFacts,
        verificationSummary: outcome.verificationSummary,
        aiSuggestions: outcome.aiSuggestions,
        searchSummary: outcome.searchSummary,
      };

      results.push(itemResult);
      writeEvent({
        type: 'item_complete',
        ...itemResult,
      });
    } catch (error) {
      const errorMessage = error?.message || 'Company research failed';
      const itemError = {
        index,
        companyName,
        website,
        status: 'failed',
        error: errorMessage,
        statusCode: error?.statusCode || 500,
      };

      results.push(itemError);
      writeEvent({
        type: 'item_error',
        ...itemError,
      });
    }
  }

  const completedCount = results.filter((r) => r.status === 'completed').length;
  const failedCount = results.filter((r) => r.status === 'failed').length;

  const summary = {
    total: companies.length,
    completedCount,
    failedCount,
  };

  if (isStream) {
    writeEvent({
      type: 'done',
      summary,
      results,
    });
    return res.end();
  }

  return sendSuccess(res, {
    statusCode: 200,
    message: `Batch research finished: ${completedCount} completed, ${failedCount} failed.`,
    data: {
      summary,
      results,
    },
  });
});

export default { processBatchResearch };

