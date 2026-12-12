import asyncHandler from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import {
  createResearchRecord,
  executeCompanyResearchPipeline,
  fetchResearchById,
  fetchResearchHistory,
  removeResearchById,
} from '../services/researchService.js';

/**
 * POST /api/research
 * Runs the full Tavily + Gemini + evidenceValidator pipeline scoped to req.user._id,
 * or saves a pre-populated completed report directly when status === 'completed'.
 */
export const createResearch = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const isDirectSave =
    req.body.status === 'completed' || Boolean(req.body.companyDescription);

  if (isDirectSave) {
    const report = await createResearchRecord(req.body, userId);
    return sendSuccess(res, {
      statusCode: 201,
      message: 'Company research report saved successfully',
      data: { report },
    });
  }

  const pipelineResult = await executeCompanyResearchPipeline({
    companyName: req.body.companyName,
    website: req.body.website,
    source: req.body.source || 'manual',
    userId,
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Company research completed and saved successfully',
    data: pipelineResult,
  });
});

/**
 * GET /api/research/history
 * Returns paginated research history and aggregate stats for req.user._id only.
 */
export const getResearchHistory = asyncHandler(async (req, res) => {
  const { businessType, search, page, limit } = req.query;

  const result = await fetchResearchHistory({
    userId: req.user._id,
    businessType,
    search,
    page,
    limit,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Research history fetched successfully',
    data: result,
  });
});

/**
 * GET /api/research/:id
 * Returns a single research report by ID owned by req.user._id.
 */
export const getResearchById = asyncHandler(async (req, res) => {
  const report = await fetchResearchById(req.params.id, req.user._id);

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Research report fetched successfully',
    data: { report },
  });
});

/**
 * DELETE /api/research/:id
 * Deletes a single research report by ID owned by req.user._id.
 */
export const deleteResearchById = asyncHandler(async (req, res) => {
  const deletedReport = await removeResearchById(req.params.id, req.user._id);

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Research report deleted successfully',
    data: { deletedId: deletedReport._id },
  });
});
