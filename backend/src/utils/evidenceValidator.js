const NOT_FOUND = 'Not found';
const ALLOWED_CONFIDENCE = new Set(['Verified', 'Inferred', 'Not found']);
const ALLOWED_BUSINESS_TYPES = new Set(['B2B', 'B2C', 'Both', 'Unknown']);

/**
 * Normalizes a URL for exact comparison against Tavily search results.
 */
export const normalizeEvidenceUrl = (rawUrl) => {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.toLowerCase() === 'not found') return '';

  try {
    const parsed = new URL(trimmed);
    if (!['http:', 'https:'].includes(parsed.protocol)) return '';
    parsed.hash = '';
    for (const key of [...parsed.searchParams.keys()]) {
      if (key.toLowerCase().startsWith('utm_') || key === 'ref') {
        parsed.searchParams.delete(key);
      }
    }
    let formatted = parsed.toString();
    if (formatted.endsWith('/') && parsed.pathname === '/') {
      formatted = formatted.slice(0, -1);
    }
    return formatted;
  } catch {
    return '';
  }
};

/**
 * Builds a lookup Map (normalizedUrl -> source item) and concatenated text corpus
 * from Tavily searchCompany() output or a raw evidence array.
 */
export const buildEvidenceIndex = (searchResults) => {
  const rawList = Array.isArray(searchResults)
    ? searchResults
    : Array.isArray(searchResults?.evidence)
    ? searchResults.evidence
    : [];

  const urlMap = new Map();
  const textParts = [];

  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const normalized = normalizeEvidenceUrl(item.url);
    if (!normalized) continue;

    const title = String(item.title || '').trim();
    const content = String(item.content || '').trim();

    if (!urlMap.has(normalized)) {
      urlMap.set(normalized, {
        url: normalized,
        title,
        content,
        sourceTier: item.sourceTier || 'web',
      });
    }

    if (title) textParts.push(title);
    if (content) textParts.push(content);
  }

  return {
    urlMap,
    allowedUrls: new Set(urlMap.keys()),
    corpusText: textParts.join('\n').toLowerCase(),
  };
};

/**
 * Normalizes text for token/number matching (lowercased, commas removed from numbers).
 */
const normalizeForMatch = (text) =>
  String(text || '')
    .toLowerCase()
    .replace(/(\d),(\d)/g, '$1$2');

/**
 * Extracts numeric tokens (counts, percentages, years, currency amounts) from text.
 */
const extractNumericTokens = (text) => {
  const cleaned = normalizeForMatch(text);
  const matches = cleaned.match(/\d+(?:\.\d+)?/g);
  return matches ? Array.from(new Set(matches)) : [];
};

/**
 * Extracts email addresses and phone-like sequences from contact text.
 */
const extractContactTokens = (text) => {
  const str = String(text || '');
  const emails = str.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || [];
  const phones = str.match(/\+?\d[\d\s\-().]{6,}\d/g) || [];
  return [...emails, ...phones].map((token) => token.trim().toLowerCase());
};

/**
 * Checks whether any revenue/financial figure appears in text and verifies against corpus.
 */
const hasUnsupportedRevenueFigure = (text, corpusNormalized) => {
  const revenuePattern =
    /(?:\$|usd|eur|gbp|₹)\s*\d+(?:\.\d+)?\s*(?:million|billion|thousand|m|b|k)?|\b\d+(?:\.\d+)?\s*(?:million|billion|m|b)\b[^.]*\b(?:revenue|arr|mrr|sales|valuation)\b|\b(?:revenue|arr|mrr|sales|valuation)\b[^.]*\b\d+(?:\.\d+)?\s*(?:million|billion|m|b|k)?\b/gi;
  const matches = normalizeForMatch(text).match(revenuePattern) || [];

  for (const match of matches) {
    const nums = extractNumericTokens(match);
    for (const num of nums) {
      if (!corpusNormalized.includes(num)) {
        return true;
      }
    }
  }
  return false;
};

/**
 * Checks if a claim contains a meaningful keyword/numeric overlap with its cited snippet.
 */
const isClaimSupportedBySnippet = (claim, snippetText) => {
  const normalizedClaim = normalizeForMatch(claim);
  const normalizedSnippet = normalizeForMatch(snippetText);

  if (!normalizedClaim || !normalizedSnippet) return false;

  // Every numeric figure stated in a factual claim must exist in the cited snippet
  const claimNumbers = extractNumericTokens(normalizedClaim);
  for (const num of claimNumbers) {
    if (!normalizedSnippet.includes(num)) {
      return false;
    }
  }

  // Check meaningful content-word overlap (>= 4 chars)
  const words = normalizedClaim
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4);

  if (words.length === 0) return false;

  const matchedWords = words.filter((w) => normalizedSnippet.includes(w));
  const overlapRatio = matchedWords.length / words.length;

  return overlapRatio >= 0.25 || matchedWords.length >= 2;
};

const sanitizeText = (value) => {
  if (typeof value !== 'string') return NOT_FOUND;
  const trimmed = value.trim();
  return trimmed || NOT_FOUND;
};

const sanitizeStringArray = (value) => {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item) => typeof item === 'string')
    .map((item) => item.trim())
    .filter((item) => item && item.toLowerCase() !== 'not found');
};

/**
 * Validates and guards an AI-generated report against Tavily evidence.
 * - Rejects invented URLs
 * - Blocks invented contacts, employee counts, and revenue figures
 * - Enforces Verified / Inferred / Not found confidence rules
 * - Marks unsupported/contradictory claims as Not found or removes them
 */
export const validateReportEvidence = (parsedReport, searchResults) => {
  const { urlMap, corpusText } = buildEvidenceIndex(searchResults);
  const normalizedCorpus = normalizeForMatch(corpusText);
  const auditTrail = [];

  const cp = parsedReport?.companyProfile || {};
  const bc = parsedReport?.businessClassification || {};
  const mp = parsedReport?.meetingPreparation || {};

  // 1. Guard employeeSize against invented numbers
  let employeeSize = sanitizeText(cp.employeeSize);
  if (employeeSize !== NOT_FOUND) {
    const empNumbers = extractNumericTokens(employeeSize);
    const allNumbersPresent =
      empNumbers.length > 0 &&
      empNumbers.every((num) => normalizedCorpus.includes(num));

    if (!allNumbersPresent) {
      auditTrail.push({
        field: 'companyProfile.employeeSize',
        reason: 'Employee figure not supported by Tavily search evidence',
        originalValue: employeeSize,
        action: 'Set to Not found',
      });
      employeeSize = NOT_FOUND;
    }
  }

  // 2. Guard companyDescription against invented revenue figures
  let companyDescription = sanitizeText(cp.companyDescription);
  if (
    companyDescription !== NOT_FOUND &&
    hasUnsupportedRevenueFigure(companyDescription, normalizedCorpus)
  ) {
    auditTrail.push({
      field: 'companyProfile.companyDescription',
      reason: 'Contained revenue/financial figure absent from Tavily search evidence',
      originalValue: companyDescription,
      action: 'Set to Not found',
    });
    companyDescription = NOT_FOUND;
  }

  // 3. Validate recentNews URLs against Tavily results
  const recentNews = Array.isArray(cp.recentNews)
    ? cp.recentNews
        .filter((item) => item && typeof item === 'object')
        .map((item) => {
          const normalizedUrl = normalizeEvidenceUrl(item.sourceUrl);
          const hasValidUrl = normalizedUrl && urlMap.has(normalizedUrl);
          if (!hasValidUrl && item.sourceUrl && item.sourceUrl !== NOT_FOUND) {
            auditTrail.push({
              field: 'companyProfile.recentNews.sourceUrl',
              reason: 'URL not found in Tavily results',
              originalValue: item.sourceUrl,
              action: 'Removed unverified URL',
            });
          }
          return {
            headline: sanitizeText(item.headline),
            summary: sanitizeText(item.summary),
            sourceUrl: hasValidUrl ? normalizedUrl : NOT_FOUND,
          };
        })
        .filter((item) => item.sourceUrl !== NOT_FOUND)
    : [];

  const companyProfile = {
    companyDescription,
    industry: sanitizeText(cp.industry),
    productsAndServices: sanitizeStringArray(cp.productsAndServices),
    employeeSize,
    headquarters: sanitizeText(cp.headquarters),
    locations: sanitizeStringArray(cp.locations),
    recentNews,
  };

  // 4. Validate businessClassification
  const businessType = ALLOWED_BUSINESS_TYPES.has(bc.type) ? bc.type : 'Unknown';
  const businessClassification = {
    type: businessType,
    evidence: sanitizeStringArray(bc.evidence),
    reasoning: sanitizeText(bc.reasoning),
  };

  // 5. Validate competitors (reject invented URLs & unsupported claims)
  const competitors = Array.isArray(parsedReport?.competitors)
    ? parsedReport.competitors
        .filter((item) => item && typeof item === 'object')
        .slice(0, 3)
        .map((item) => {
          const normalizedUrl = normalizeEvidenceUrl(item.sourceUrl);
          const hasValidUrl = normalizedUrl && urlMap.has(normalizedUrl);
          if (!hasValidUrl) {
            auditTrail.push({
              field: 'competitors',
              reason: 'Competitor sourceUrl missing from Tavily results',
              originalValue: item.name,
              action: 'Removed unsupported competitor',
            });
          }
          return {
            name: sanitizeText(item.name),
            evidence: sanitizeText(item.evidence),
            sourceUrl: hasValidUrl ? normalizedUrl : NOT_FOUND,
          };
        })
        .filter((item) => item.name !== NOT_FOUND && item.sourceUrl !== NOT_FOUND)
    : [];

  // 6. Validate decisionMakers (no invented contacts or profile URLs)
  const decisionMakers = Array.isArray(parsedReport?.decisionMakers)
    ? parsedReport.decisionMakers
        .filter((item) => item && typeof item === 'object')
        .map((item) => {
          const name = sanitizeText(item.name);
          const designation = sanitizeText(item.designation);
          const normalizedProfile = normalizeEvidenceUrl(item.publicProfileUrl);
          const hasValidProfileUrl = normalizedProfile && urlMap.has(normalizedProfile);

          if (!hasValidProfileUrl && item.publicProfileUrl && item.publicProfileUrl !== NOT_FOUND) {
            auditTrail.push({
              field: 'decisionMakers.publicProfileUrl',
              reason: 'Profile URL not found in Tavily results',
              originalValue: item.publicProfileUrl,
              action: 'Set to Not found',
            });
          }

          let publicContactInfo = sanitizeText(item.publicContactInfo);
          if (publicContactInfo !== NOT_FOUND) {
            const contactTokens = extractContactTokens(publicContactInfo);
            const verifiedContact =
              contactTokens.length > 0 &&
              contactTokens.every((tok) => normalizedCorpus.includes(tok));

            if (!verifiedContact) {
              auditTrail.push({
                field: 'decisionMakers.publicContactInfo',
                reason: 'Contact info not present in Tavily search evidence',
                originalValue: publicContactInfo,
                action: 'Set to Not found',
              });
              publicContactInfo = NOT_FOUND;
            }
          }

          const nameSupported =
            name !== NOT_FOUND && normalizedCorpus.includes(name.toLowerCase());

          return {
            name: nameSupported ? name : NOT_FOUND,
            designation,
            publicProfileUrl: hasValidProfileUrl ? normalizedProfile : NOT_FOUND,
            publicContactInfo,
          };
        })
        .filter(
          (dm) =>
            dm.name !== NOT_FOUND ||
            dm.publicProfileUrl !== NOT_FOUND
        )
    : [];

  // 7. Validate & verify every factual claim in sources
  const rawSources = Array.isArray(parsedReport?.sources) ? parsedReport.sources : [];
  const sources = rawSources
    .filter((item) => item && typeof item === 'object')
    .map((item) => {
      const claim = sanitizeText(item.claim);
      const normalizedUrl = normalizeEvidenceUrl(item.sourceUrl);
      const sourceRecord = normalizedUrl ? urlMap.get(normalizedUrl) : null;
      const requestedConfidence = ALLOWED_CONFIDENCE.has(item.confidence)
        ? item.confidence
        : NOT_FOUND;

      // Missing/unavailable claim or URL not in Tavily -> Not found
      if (claim === NOT_FOUND || !sourceRecord) {
        if (!sourceRecord && item.sourceUrl && item.sourceUrl !== NOT_FOUND) {
          auditTrail.push({
            field: 'sources.sourceUrl',
            reason: 'Invented or unindexed URL not present in Tavily results',
            originalValue: item.sourceUrl,
            action: 'Marked claim as Not found',
          });
        }
        return {
          claim,
          sourceUrl: NOT_FOUND,
          sourceTitle: NOT_FOUND,
          confidence: NOT_FOUND,
        };
      }

      // Guard against invented revenue/financial figures inside claims
      if (hasUnsupportedRevenueFigure(claim, normalizedCorpus)) {
        auditTrail.push({
          field: 'sources.claim',
          reason: 'Claim contained revenue figure not supported by Tavily evidence',
          originalValue: claim,
          action: 'Marked claim as Not found',
        });
        return {
          claim: NOT_FOUND,
          sourceUrl: NOT_FOUND,
          sourceTitle: NOT_FOUND,
          confidence: NOT_FOUND,
        };
      }

      // Check numeric consistency & snippet support to prevent contradictory Verified claims
      const snippetSupport = isClaimSupportedBySnippet(
        claim,
        `${sourceRecord.title} ${sourceRecord.content}`
      );

      let finalConfidence = requestedConfidence;
      if (requestedConfidence === 'Verified' && !snippetSupport) {
        // Check if claim numbers conflict completely with the entire corpus
        const claimNumbers = extractNumericTokens(claim);
        const hasMissingNumber = claimNumbers.some(
          (num) => !normalizedCorpus.includes(num)
        );

        finalConfidence = hasMissingNumber ? NOT_FOUND : 'Inferred';
        auditTrail.push({
          field: 'sources.confidence',
          reason: hasMissingNumber
            ? 'Claim contained numbers contradicting or absent from evidence'
            : 'Claim not directly verbatim in cited snippet; downgraded to Inferred',
          originalValue: claim,
          action: `Set confidence to ${finalConfidence}`,
        });
      }

      if (finalConfidence === NOT_FOUND) {
        return {
          claim: NOT_FOUND,
          sourceUrl: NOT_FOUND,
          sourceTitle: NOT_FOUND,
          confidence: NOT_FOUND,
        };
      }

      return {
        claim,
        sourceUrl: sourceRecord.url,
        sourceTitle: sourceRecord.title || sourceRecord.url,
        confidence: finalConfidence,
      };
    })
    .filter((item) => item.claim !== NOT_FOUND || item.confidence === NOT_FOUND);

  // Compute verification metrics
  const verificationSummary = {
    totalClaims: sources.length,
    verifiedCount: sources.filter((s) => s.confidence === 'Verified').length,
    inferredCount: sources.filter((s) => s.confidence === 'Inferred').length,
    notFoundCount: sources.filter((s) => s.confidence === NOT_FOUND).length,
    blockedHallucinations: auditTrail.length,
    auditTrail,
  };

  // Separate AI-generated meeting prep suggestions
  const discoveryQuestions = sanitizeStringArray(mp.discoveryQuestions).slice(0, 3);
  const objections = Array.isArray(mp.objections)
    ? mp.objections
        .filter((item) => item && typeof item === 'object')
        .slice(0, 2)
        .map((item) => ({
          objection: sanitizeText(item.objection),
          suggestedResponse: sanitizeText(item.suggestedResponse),
        }))
    : [];

  return {
    verifiedFacts: {
      companyProfile,
      businessClassification,
      competitors,
      decisionMakers,
      sources,
    },
    verificationSummary,
    aiSuggestions: {
      isAiGenerated: true,
      disclaimer:
        'AI-generated meeting preparation tailored from the verified research facts above.',
      meetingPreparation: {
        discoveryQuestions,
        objections,
      },
    },
  };
};

export default {
  normalizeEvidenceUrl,
  buildEvidenceIndex,
  validateReportEvidence,
};
