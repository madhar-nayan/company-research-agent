import AppError from './AppError.js';

export const MAX_BATCH_COMPANIES = 5;

const isValidHttpUrl = (value) => {
  try {
    const parsed = new URL(value);
    return ['http:', 'https:'].includes(parsed.protocol);
  } catch {
    return false;
  }
};

/**
 * Splits a single CSV line while respecting quoted values and escaped quotes ("").
 */
const splitCsvLine = (line) => {
  const cells = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];

    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }

  cells.push(current.trim());
  return cells;
};

/**
 * Validates and normalizes an array of { companyName, website } objects.
 */
export const validateCompanyItems = (items, maxCompanies = MAX_BATCH_COMPANIES) => {
  if (!Array.isArray(items) || items.length === 0) {
    throw new AppError('At least 1 company is required for batch research.', 400);
  }

  if (items.length > maxCompanies) {
    throw new AppError(
      `Batch contains ${items.length} companies. Maximum allowed is ${maxCompanies}.`,
      400
    );
  }

  const errors = [];
  const normalized = items.map((item, idx) => {
    const rowNumber = idx + 1;
    const rawName = item?.companyName ?? item?.company_name ?? item?.name ?? '';
    const rawWebsite = item?.website ?? item?.url ?? '';

    const companyName = typeof rawName === 'string' ? rawName.trim() : '';
    const website = typeof rawWebsite === 'string' ? rawWebsite.trim() : '';

    if (!companyName || companyName.length < 2 || companyName.length > 120) {
      errors.push({
        field: `companies[${idx}].companyName`,
        message: `Row ${rowNumber}: company_name must be between 2 and 120 characters.`,
      });
    }

    if (website && !isValidHttpUrl(website)) {
      errors.push({
        field: `companies[${idx}].website`,
        message: `Row ${rowNumber}: website "${website}" must start with http:// or https://.`,
      });
    }

    return { companyName, website };
  });

  if (errors.length > 0) {
    throw new AppError('CSV validation failed', 400, errors);
  }

  return normalized;
};

/**
 * Parses CSV text (expected format: company_name,website) into validated company items.
 */
export const parseBatchCsv = (csvText, maxCompanies = MAX_BATCH_COMPANIES) => {
  if (typeof csvText !== 'string' || !csvText.trim()) {
    throw new AppError('Uploaded CSV file is empty.', 400);
  }

  // Strip UTF-8 BOM if present
  const cleanText = csvText.replace(/^\uFEFF/, '');
  const lines = cleanText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    throw new AppError('Uploaded CSV file contains no data.', 400);
  }

  const rows = lines.map(splitCsvLine);
  const firstRowCols = rows[0].map((col) => col.toLowerCase());

  const nameAliases = new Set([
    'company_name',
    'companyname',
    'company name',
    'company',
    'name',
  ]);
  const websiteAliases = new Set(['website', 'url', 'domain', 'site']);

  const firstColIsHeader = nameAliases.has(firstRowCols[0]);
  const secondColLooksLikeHeader =
    firstRowCols.length > 1 && websiteAliases.has(firstRowCols[1]);

  if (firstRowCols.length > 1 && secondColLooksLikeHeader && !firstColIsHeader) {
    throw new AppError(
      'Invalid CSV header. Expected first column to be "company_name".',
      400
    );
  }

  const nameIndex = firstColIsHeader ? 0 : 0;
  const websiteIndex = firstColIsHeader
    ? Math.max(
        1,
        firstRowCols.findIndex((col) => websiteAliases.has(col))
      )
    : 1;

  const dataRows = firstColIsHeader ? rows.slice(1) : rows;

  if (dataRows.length === 0) {
    throw new AppError(
      'CSV contains only a header row. Add 1 to 5 company rows.',
      400
    );
  }

  const extracted = dataRows.map((cols) => ({
    companyName: cols[nameIndex] || '',
    website: websiteIndex >= 0 ? cols[websiteIndex] || '' : '',
  }));

  return validateCompanyItems(extracted, maxCompanies);
};

export default {
  MAX_BATCH_COMPANIES,
  parseBatchCsv,
  validateCompanyItems,
};

