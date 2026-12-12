import mongoose from 'mongoose';
import AppError from '../utils/AppError.js';

const ALLOWED_SOURCES = ['manual', 'csv', 'whatsapp'];
const ALLOWED_BUSINESS_TYPES = ['All', 'B2B', 'B2C', 'Both', 'Unknown', 'Pending'];
const ALLOWED_STATUSES = ['pending', 'completed', 'failed'];

const isValidHttpUrl = (value) => {
  try {
    const parsed = new URL(value);
    return ['http:', 'https:'].includes(parsed.protocol);
  } catch {
    return false;
  }
};

const validateStringArrayField = (value, fieldName, errors) => {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    errors.push({
      field: fieldName,
      message: `${fieldName} must be an array of strings.`,
    });
    return [];
  }
  return value.map((item) => item.trim()).filter(Boolean);
};

/**
 * Validates and normalizes request body for POST /api/research.
 */
export const validateCreateResearch = (req, res, next) => {
  const errors = [];
  const body = req.body || {};
  const {
    companyName,
    website,
    industry,
    companyDescription,
    businessType,
    employeeSize,
    headquarters,
    locations,
    competitors,
    decisionMakers,
    discoveryQuestions,
    objections,
    evidence,
    researchDate,
    status,
    source,
  } = body;

  if (typeof companyName !== 'string' || !companyName.trim()) {
    errors.push({
      field: 'companyName',
      message: 'companyName is required and must be a non-empty string.',
    });
  } else {
    const trimmedName = companyName.trim();
    if (trimmedName.length < 2 || trimmedName.length > 120) {
      errors.push({
        field: 'companyName',
        message: 'companyName must be between 2 and 120 characters.',
      });
    }
  }

  let normalizedWebsite = '';
  if (website !== undefined && website !== null && website !== '') {
    if (typeof website !== 'string' || !isValidHttpUrl(website.trim())) {
      errors.push({
        field: 'website',
        message: 'website must be a valid http:// or https:// URL.',
      });
    } else {
      normalizedWebsite = website.trim();
    }
  }

  if (
    businessType !== undefined &&
    !['B2B', 'B2C', 'Both', 'Unknown', 'Pending'].includes(businessType)
  ) {
    errors.push({
      field: 'businessType',
      message: 'businessType must be one of: B2B, B2C, Both, Unknown, Pending.',
    });
  }

  if (status !== undefined && !ALLOWED_STATUSES.includes(status)) {
    errors.push({
      field: 'status',
      message: `status must be one of: ${ALLOWED_STATUSES.join(', ')}.`,
    });
  }

  if (source !== undefined && !ALLOWED_SOURCES.includes(source)) {
    errors.push({
      field: 'source',
      message: `source must be one of: ${ALLOWED_SOURCES.join(', ')}.`,
    });
  }

  const normalizedLocations = validateStringArrayField(locations, 'locations', errors);
  const normalizedCompetitors = validateStringArrayField(competitors, 'competitors', errors);
  const normalizedQuestions = validateStringArrayField(
    discoveryQuestions,
    'discoveryQuestions',
    errors
  );
  const normalizedObjections = validateStringArrayField(objections, 'objections', errors);

  if (decisionMakers !== undefined) {
    if (
      !Array.isArray(decisionMakers) ||
      decisionMakers.some(
        (dm) => !dm || typeof dm !== 'object' || typeof dm.role !== 'string' || !dm.role.trim()
      )
    ) {
      errors.push({
        field: 'decisionMakers',
        message: 'decisionMakers must be an array of objects with a role string.',
      });
    }
  }

  if (evidence !== undefined) {
    if (
      !Array.isArray(evidence) ||
      evidence.some((ev) => !ev || typeof ev !== 'object')
    ) {
      errors.push({
        field: 'evidence',
        message: 'evidence must be an array of source objects.',
      });
    }
  }

  if (researchDate !== undefined && Number.isNaN(Date.parse(researchDate))) {
    errors.push({
      field: 'researchDate',
      message: 'researchDate must be a valid date string or timestamp.',
    });
  }

  if (errors.length > 0) {
    return next(new AppError('Request validation failed', 400, errors));
  }

  req.body = {
    companyName: companyName.trim(),
    website: normalizedWebsite,
    industry: typeof industry === 'string' ? industry.trim() : '',
    companyDescription:
      typeof companyDescription === 'string' ? companyDescription.trim() : '',
    businessType: businessType || 'Pending',
    employeeSize: typeof employeeSize === 'string' ? employeeSize.trim() : '',
    headquarters: typeof headquarters === 'string' ? headquarters.trim() : '',
    locations: normalizedLocations || [],
    competitors: normalizedCompetitors || [],
    decisionMakers: decisionMakers || [],
    discoveryQuestions: normalizedQuestions || [],
    objections: normalizedObjections || [],
    evidence: evidence || [],
    researchDate: researchDate ? new Date(researchDate) : new Date(),
    status,
    source: source || 'manual',
  };

  return next();
};

/**
 * Validates optional query parameters for GET /api/research/history.
 */
export const validateHistoryQuery = (req, res, next) => {
  const errors = [];
  const { businessType, page, limit } = req.query;

  if (businessType && !ALLOWED_BUSINESS_TYPES.includes(businessType)) {
    errors.push({
      field: 'businessType',
      message: `businessType must be one of: ${ALLOWED_BUSINESS_TYPES.join(', ')}.`,
    });
  }

  if (page !== undefined && (!Number.isInteger(Number(page)) || Number(page) < 1)) {
    errors.push({
      field: 'page',
      message: 'page must be a positive integer.',
    });
  }

  if (
    limit !== undefined &&
    (!Number.isInteger(Number(limit)) || Number(limit) < 1 || Number(limit) > 100)
  ) {
    errors.push({
      field: 'limit',
      message: 'limit must be an integer between 1 and 100.',
    });
  }

  if (errors.length > 0) {
    return next(new AppError('Invalid query parameters', 400, errors));
  }

  return next();
};

/**
 * Validates that a route parameter is a valid MongoDB ObjectId.
 */
export const validateObjectId = (paramName = 'id') => (req, res, next) => {
  const value = req.params[paramName];

  if (!mongoose.Types.ObjectId.isValid(value)) {
    return next(
      new AppError(`Invalid ${paramName} format`, 400, [
        { field: paramName, message: 'Must be a valid MongoDB ObjectId.' },
      ])
    );
  }

  return next();
};

/**
 * Validates POST /api/auth/register request body.
 */
export const validateRegister = (req, res, next) => {
  const errors = [];
  const { name, email, password } = req.body || {};

  if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 80) {
    errors.push({
      field: 'name',
      message: 'Name must be between 2 and 80 characters.',
    });
  }

  if (typeof email !== 'string' || !/^\S+@\S+\.\S+$/.test(email.trim())) {
    errors.push({
      field: 'email',
      message: 'Please provide a valid email address.',
    });
  }

  if (typeof password !== 'string' || password.length < 6) {
    errors.push({
      field: 'password',
      message: 'Password must be at least 6 characters.',
    });
  }

  if (errors.length > 0) {
    return next(new AppError('Registration validation failed', 400, errors));
  }

  req.body = {
    name: name.trim(),
    email: email.trim().toLowerCase(),
    password,
  };

  return next();
};

/**
 * Validates POST /api/auth/login request body.
 */
export const validateLogin = (req, res, next) => {
  const errors = [];
  const { email, password } = req.body || {};

  if (typeof email !== 'string' || !/^\S+@\S+\.\S+$/.test(email.trim())) {
    errors.push({
      field: 'email',
      message: 'Please provide a valid email address.',
    });
  }

  if (typeof password !== 'string' || !password) {
    errors.push({
      field: 'password',
      message: 'Password is required.',
    });
  }

  if (errors.length > 0) {
    return next(new AppError('Login validation failed', 400, errors));
  }

  req.body = {
    email: email.trim().toLowerCase(),
    password,
  };

  return next();
};
