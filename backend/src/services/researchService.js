import mongoose from 'mongoose';
import Research from '../models/Research.js';
import AppError from '../utils/AppError.js';
import { searchCompany } from './searchService.js';
import { generateCompanyReport } from './aiService.js';

const ensureDatabaseConnected = () => {
  if (mongoose.connection.readyState !== 1) {
    throw new AppError(
      'Database connection is unavailable. Please try again shortly.',
      503
    );
  }
};

const toObjectId = (userId) => {
  if (!userId) {
    throw new AppError('Authentication required for user-scoped data.', 401);
  }
  return new mongoose.Types.ObjectId(userId);
};

/**
 * Saves a new company research record (pending or completed) scoped to the user.
 */
export const createResearchRecord = async (payload, userId = null) => {
  ensureDatabaseConnected();

  const hasCompletedDetails =
    Boolean(payload.companyDescription) ||
    (payload.businessType && payload.businessType !== 'Pending');

  const report = await Research.create({
    user: userId ? toObjectId(userId) : null,
    companyName: payload.companyName,
    website: payload.website || '',
    industry: payload.industry || '',
    companyDescription: payload.companyDescription || '',
    businessType: payload.businessType || 'Pending',
    employeeSize: payload.employeeSize || '',
    headquarters: payload.headquarters || '',
    locations: payload.locations || [],
    competitors: payload.competitors || [],
    decisionMakers: payload.decisionMakers || [],
    discoveryQuestions: payload.discoveryQuestions || [],
    objections: payload.objections || [],
    evidence: payload.evidence || [],
    researchDate: payload.researchDate || new Date(),
    status: payload.status || (hasCompletedDetails ? 'completed' : 'pending'),
    source: payload.source || 'manual',
  });

  return report;
};

/**
 * Runs the full live research pipeline for a single company and persists it for the user:
 * 1. Tavily web search
 * 2. Gemini structured synthesis + evidenceValidator hallucination guard
 * 3. Persist completed Research document in MongoDB
 */
export const executeCompanyResearchPipeline = async ({
  companyName,
  website = '',
  source = 'manual',
  userId = null,
  onProgress,
}) => {
  ensureDatabaseConnected();

  const emit = (stage, message) => {
    if (typeof onProgress === 'function') {
      onProgress({ stage, message });
    }
  };

  emit('searching', `Searching live web sources for ${companyName}...`);
  const searchResults = await searchCompany(companyName, website);

  emit('analyzing', `Synthesizing & verifying evidence for ${companyName}...`);
  const aiReport = await generateCompanyReport(companyName, searchResults);

  emit('saving', `Saving verified report for ${companyName} to MongoDB...`);

  const { verifiedFacts, verificationSummary, aiSuggestions } = aiReport;
  const profile = verifiedFacts.companyProfile;
  const meetingPrep = aiSuggestions.meetingPreparation;

  const savedDoc = await Research.create({
    user: userId ? toObjectId(userId) : null,
    companyName,
    website: website || '',
    industry: profile.industry || 'Not found',
    companyDescription: profile.companyDescription || 'Not found',
    businessType: verifiedFacts.businessClassification.type || 'Unknown',
    employeeSize: profile.employeeSize || 'Not found',
    headquarters: profile.headquarters || 'Not found',
    locations: profile.locations || [],
    competitors: (verifiedFacts.competitors || []).map((c) => c.name),
    decisionMakers: (verifiedFacts.decisionMakers || []).map((dm) => ({
      name: dm.name || 'Not found',
      role: dm.designation || 'Not found',
      linkedIn: dm.publicProfileUrl || 'Not found',
      publicContactInfo: dm.publicContactInfo || 'Not found',
    })),
    discoveryQuestions: meetingPrep.discoveryQuestions || [],
    objections: (meetingPrep.objections || []).map(
      (obj) => `${obj.objection} — Suggested response: ${obj.suggestedResponse}`
    ),
    evidence: verifiedFacts.sources || [],
    researchDate: new Date(),
    status: 'completed',
    source,
  });

  return {
    report: savedDoc.toObject(),
    verifiedFacts,
    verificationSummary,
    aiSuggestions,
    searchSummary: searchResults.summary,
  };
};

/**
 * Updates an existing user-owned research record with completed findings.
 */
export const saveCompletedResearch = async (id, reportData, userId) => {
  ensureDatabaseConnected();
  const userObjectId = toObjectId(userId);

  const updated = await Research.findOneAndUpdate(
    { _id: id, user: userObjectId },
    {
      ...reportData,
      status: reportData.status || 'completed',
      researchDate: reportData.researchDate || new Date(),
    },
    {
      new: true,
      runValidators: true,
    }
  ).lean();

  if (!updated) {
    throw new AppError('Research report not found', 404);
  }

  return updated;
};

/**
 * Retrieves paginated research history and aggregate stats strictly for the logged-in user.
 */
export const fetchResearchHistory = async ({
  userId,
  businessType,
  search,
  page = 1,
  limit = 20,
} = {}) => {
  ensureDatabaseConnected();
  const userObjectId = toObjectId(userId);

  const filter = { user: userObjectId };

  if (businessType && businessType !== 'All') {
    filter.businessType = businessType;
  }

  if (search && search.trim()) {
    const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');
    filter.$or = [
      { companyName: regex },
      { website: regex },
      { industry: regex },
      { headquarters: regex },
    ];
  }

  const parsedPage = Math.max(1, Number(page) || 1);
  const parsedLimit = Math.min(100, Math.max(1, Number(limit) || 20));
  const skip = (parsedPage - 1) * parsedLimit;

  const [reports, totalMatching, typeCounts] = await Promise.all([
    Research.find(filter)
      .sort({ researchDate: -1, createdAt: -1 })
      .skip(skip)
      .limit(parsedLimit)
      .lean(),
    Research.countDocuments(filter),
    Research.aggregate([
      { $match: { user: userObjectId } },
      {
        $group: {
          _id: '$businessType',
          count: { $sum: 1 },
        },
      },
    ]),
  ]);

  const countsMap = typeCounts.reduce((acc, item) => {
    acc[item._id] = item.count;
    return acc;
  }, {});

  const totalAll = Object.values(countsMap).reduce((sum, n) => sum + n, 0);

  return {
    reports,
    stats: {
      total: totalAll,
      b2b: countsMap.B2B || 0,
      b2c: countsMap.B2C || 0,
      both: countsMap.Both || 0,
      pending: countsMap.Pending || 0,
    },
    pagination: {
      page: parsedPage,
      limit: parsedLimit,
      total: totalMatching,
      totalPages: Math.ceil(totalMatching / parsedLimit) || 1,
    },
  };
};

/**
 * Retrieves a single research report by MongoDB ID, strictly owned by userId.
 */
export const fetchResearchById = async (id, userId) => {
  ensureDatabaseConnected();
  const userObjectId = toObjectId(userId);

  const report = await Research.findOne({ _id: id, user: userObjectId }).lean();

  if (!report) {
    throw new AppError('Research report not found', 404);
  }

  return report;
};

/**
 * Deletes a single research report by MongoDB ID, strictly owned by userId.
 */
export const removeResearchById = async (id, userId) => {
  ensureDatabaseConnected();
  const userObjectId = toObjectId(userId);

  const deletedReport = await Research.findOneAndDelete({
    _id: id,
    user: userObjectId,
  }).lean();

  if (!deletedReport) {
    throw new AppError('Research report not found', 404);
  }

  return deletedReport;
};
