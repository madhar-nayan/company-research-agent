import { tavily, TavilyRequestError } from '@tavily/core';
import AppError from '../utils/AppError.js';

const TRUSTED_DOMAINS = new Set([
  'linkedin.com',
  'crunchbase.com',
  'bloomberg.com',
  'reuters.com',
  'forbes.com',
  'techcrunch.com',
  'sec.gov',
  'wikipedia.org',
  'g2.com',
  'pitchbook.com',
  'wsj.com',
  'ft.com',
  'businesswire.com',
  'prnewswire.com',
]);

/**
 * Extracts a clean root hostname (without leading "www.") from a website URL.
 */
const extractHostname = (website) => {
  if (!website || typeof website !== 'string') return '';
  const trimmed = website.trim();
  if (!trimmed) return '';

  try {
    const withProtocol = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
    const parsed = new URL(withProtocol);
    return parsed.hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
};

/**
 * Normalizes a URL for reliable deduplication (strips hash, tracking params, trailing slash).
 */
const normalizeUrl = (rawUrl) => {
  if (!rawUrl || typeof rawUrl !== 'string') return '';

  try {
    const parsed = new URL(rawUrl.trim());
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
    return rawUrl.trim();
  }
};

/**
 * Checks whether a URL belongs to a given domain or any of its subdomains.
 */
const matchesDomain = (url, targetDomain) => {
  if (!targetDomain) return false;
  try {
    const host = new URL(url).hostname.toLowerCase().replace(/^www\./, '');
    return host === targetDomain || host.endsWith(`.${targetDomain}`);
  } catch {
    return false;
  }
};

/**
 * Checks whether a URL belongs to a known trustworthy business/news domain.
 */
const isTrustedDomain = (url) => {
  try {
    const host = new URL(url).hostname.toLowerCase().replace(/^www\./, '');
    for (const trusted of TRUSTED_DOMAINS) {
      if (host === trusted || host.endsWith(`.${trusted}`)) {
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
};

/**
 * Lazily initializes the Tavily client using TAVILY_API_KEY from environment variables.
 */
const getTavilyClient = () => {
  const apiKey = process.env.TAVILY_API_KEY?.trim();

  if (!apiKey) {
    throw new AppError(
      'TAVILY_API_KEY is not configured in environment variables.',
      500
    );
  }

  return tavily({ apiKey });
};

/**
 * Builds the 8 targeted company intelligence queries for Tavily Search.
 */
const buildSearchQueries = (companyName, officialDomain) => {
  const scopeLabel = officialDomain ? `${companyName} (${officialDomain})` : companyName;

  return [
    {
      category: 'overview',
      query: `"${companyName}" company overview business model`,
      options: { searchDepth: 'advanced', topic: 'general', maxResults: 5 },
    },
    {
      category: 'officialWebsite',
      query: officialDomain
        ? `${companyName} about company mission solutions`
        : `"${companyName}" official website about us`,
      options: {
        searchDepth: 'advanced',
        topic: 'general',
        maxResults: 5,
        ...(officialDomain ? { includeDomains: [officialDomain] } : {}),
      },
    },
    {
      category: 'productsAndServices',
      query: `"${scopeLabel}" products services platform features`,
      options: { searchDepth: 'basic', topic: 'general', maxResults: 5 },
    },
    {
      category: 'pricingAndCustomers',
      query: `"${scopeLabel}" pricing plans enterprise customers B2B B2C`,
      options: { searchDepth: 'basic', topic: 'general', maxResults: 5 },
    },
    {
      category: 'sizeAndLocations',
      query: `"${companyName}" headquarters office locations employee count size`,
      options: { searchDepth: 'basic', topic: 'general', maxResults: 5 },
    },
    {
      category: 'recentNews',
      query: `"${companyName}" recent news funding product launch`,
      options: { searchDepth: 'basic', topic: 'news', days: 90, maxResults: 5 },
    },
    {
      category: 'leadership',
      query: `"${companyName}" CEO founder leadership team executives`,
      options: { searchDepth: 'basic', topic: 'general', maxResults: 5 },
    },
    {
      category: 'competitors',
      query: `"${companyName}" top competitors alternatives market landscape`,
      options: { searchDepth: 'basic', topic: 'general', maxResults: 5 },
    },
  ];
};

/**
 * Normalizes a Tavily search result item and tags source priority.
 */
const formatSearchResult = (item, category, officialDomain) => {
  const url = normalizeUrl(item?.url || '');
  const official = matchesDomain(url, officialDomain);
  const trusted = isTrustedDomain(url);

  return {
    title: item?.title || '',
    url,
    content: item?.content || '',
    score: typeof item?.score === 'number' ? Number(item.score.toFixed(4)) : null,
    publishedDate: item?.publishedDate || null,
    category,
    categories: [category],
    isOfficial: official,
    isTrusted: trusted,
    sourceTier: official ? 'official' : trusted ? 'trusted' : 'web',
  };
};

/**
 * Sorts results so official website > trusted business/news > general web, then by Tavily score.
 */
const sortByPriorityAndScore = (a, b) => {
  const tierRank = { official: 3, trusted: 2, web: 1 };
  const tierDiff = (tierRank[b.sourceTier] || 0) - (tierRank[a.sourceTier] || 0);
  if (tierDiff !== 0) return tierDiff;

  return (b.score ?? 0) - (a.score ?? 0);
};

/**
 * Searches live web sources using the Tavily API across 8 company intelligence dimensions.
 * Returns deduplicated, source-prioritized, structured research evidence.
 */
export const searchCompany = async (companyName, website = '') => {
  if (typeof companyName !== 'string' || !companyName.trim()) {
    throw new AppError('companyName is required for live company search.', 400);
  }

  const trimmedName = companyName.trim();
  const officialDomain = extractHostname(website);
  const client = getTavilyClient();
  const searchSpecs = buildSearchQueries(trimmedName, officialDomain);

  const settled = await Promise.allSettled(
    searchSpecs.map((spec) => client.search(spec.query, spec.options))
  );

  const evidenceByCategory = {};
  const dedupedMap = new Map();
  const failures = [];
  let successfulQueries = 0;

  settled.forEach((outcome, index) => {
    const { category, query } = searchSpecs[index];

    if (outcome.status === 'fulfilled') {
      successfulQueries += 1;
      const rawResults = Array.isArray(outcome.value?.results)
        ? outcome.value.results
        : [];

      const formattedCategoryResults = rawResults
        .filter((item) => item?.url)
        .map((item) => formatSearchResult(item, category, officialDomain))
        .sort(sortByPriorityAndScore);

      evidenceByCategory[category] = formattedCategoryResults;

      for (const result of formattedCategoryResults) {
        const key = result.url.toLowerCase();
        const existing = dedupedMap.get(key);

        if (!existing) {
          dedupedMap.set(key, result);
        } else {
          // Merge category tags and retain the higher-scoring snippet
          const mergedCategories = Array.from(
            new Set([...existing.categories, ...result.categories])
          );
          const preferNew = (result.score ?? 0) > (existing.score ?? 0);
          dedupedMap.set(key, {
            ...(preferNew ? result : existing),
            categories: mergedCategories,
          });
        }
      }
    } else {
      evidenceByCategory[category] = [];
      const err = outcome.reason;
      const status =
        err instanceof TavilyRequestError ? err.status : err?.status || 502;
      failures.push({
        category,
        query,
        status,
        message: err?.message || 'Tavily search request failed',
      });
    }
  });

  if (successfulQueries === 0) {
    const firstFailure = failures[0];
    const statusCode =
      firstFailure?.status === 401 || firstFailure?.status === 403
        ? 502
        : firstFailure?.status === 429
        ? 429
        : 502;

    throw new AppError(
      `Tavily search failed for all queries: ${firstFailure?.message || 'Unknown error'}`,
      statusCode
    );
  }

  const evidence = Array.from(dedupedMap.values()).sort(sortByPriorityAndScore);
  const officialSourceCount = evidence.filter((item) => item.isOfficial).length;

  return {
    companyName: trimmedName,
    website: website?.trim() || '',
    officialDomain: officialDomain || null,
    searchedAt: new Date().toISOString(),
    summary: {
      totalQueries: searchSpecs.length,
      successfulQueries,
      failedQueries: failures.length,
      uniqueResults: evidence.length,
      officialSourceCount,
    },
    evidenceByCategory,
    evidence,
    failures,
  };
};

export default { searchCompany };

