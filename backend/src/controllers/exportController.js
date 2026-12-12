import asyncHandler from '../utils/asyncHandler.js';
import { fetchResearchById } from '../services/researchService.js';
import {
  buildReportCsv,
  buildReportJson,
  buildReportPdfBuffer,
  getExportFilename,
} from '../services/exportService.js';

/**
 * GET /api/export/:id/pdf
 */
export const exportReportPdf = asyncHandler(async (req, res) => {
  const report = await fetchResearchById(req.params.id, req.user._id);
  const pdfBuffer = await buildReportPdfBuffer(report);
  const filename = getExportFilename(report.companyName, 'pdf');

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  return res.status(200).send(pdfBuffer);
});

/**
 * GET /api/export/:id/csv
 */
export const exportReportCsv = asyncHandler(async (req, res) => {
  const report = await fetchResearchById(req.params.id, req.user._id);
  const csvContent = buildReportCsv(report);
  const filename = getExportFilename(report.companyName, 'csv');

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  return res.status(200).send(csvContent);
});

/**
 * GET /api/export/:id/json
 */
export const exportReportJson = asyncHandler(async (req, res) => {
  const report = await fetchResearchById(req.params.id, req.user._id);
  const jsonContent = buildReportJson(report);
  const filename = getExportFilename(report.companyName, 'json');

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  return res.status(200).send(jsonContent);
});
