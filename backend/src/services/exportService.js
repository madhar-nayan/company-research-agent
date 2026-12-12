import PDFDocument from 'pdfkit';

const safeSlug = (name = 'company') =>
  String(name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'company';

const escapeCsvValue = (value) => {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

const formatList = (items) => {
  if (!Array.isArray(items) || items.length === 0) return 'Not found';
  return items.filter(Boolean).join(', ') || 'Not found';
};

/**
 * Generates a professionally formatted PDF buffer for a Research document.
 */
export const buildReportPdfBuffer = (report) =>
  new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 48,
      info: {
        Title: `${report.companyName} - Company Research Report`,
        Author: 'Company Research AI Agent',
      },
    });

    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const navy = '#0B1426';
    const blue = '#2563EB';
    const slate = '#475569';
    const lightBg = '#F8FAFC';
    const border = '#CBD5E1';

    const drawSectionTitle = (title) => {
      if (doc.y > 700) {
        doc.addPage();
      }
      doc.moveDown(0.8);
      doc
        .font('Helvetica-Bold')
        .fontSize(12)
        .fillColor(navy)
        .text(title);
      doc
        .moveTo(48, doc.y + 3)
        .lineTo(547, doc.y + 3)
        .lineWidth(1)
        .strokeColor(border)
        .stroke();
      doc.moveDown(0.5);
    };

    const drawKeyValue = (label, value) => {
      doc
        .font('Helvetica-Bold')
        .fontSize(9.5)
        .fillColor(navy)
        .text(`${label}: `, { continued: true });
      doc
        .font('Helvetica')
        .fontSize(9.5)
        .fillColor(slate)
        .text(value || 'Not found');
    };

    // Header Banner
    doc.rect(0, 0, doc.page.width, 96).fill(navy);
    doc
      .font('Helvetica-Bold')
      .fontSize(20)
      .fillColor('#FFFFFF')
      .text(report.companyName || 'Company Research Report', 48, 28, {
        width: 400,
      });

    doc
      .font('Helvetica')
      .fontSize(10)
      .fillColor('#94A3B8')
      .text(
        `Website: ${report.website || 'Not found'}   |   Classification: ${
          report.businessType || 'Pending'
        }   |   Date: ${
          report.researchDate
            ? new Date(report.researchDate).toLocaleDateString()
            : 'N/A'
        }`,
        48,
        60,
        { width: 499 }
      );

    doc.y = 116;

    // 1. Company Profile
    drawSectionTitle('1. Company Profile');
    drawKeyValue('Industry', report.industry || 'Not found');
    drawKeyValue('Employee Size', report.employeeSize || 'Not found');
    drawKeyValue('Headquarters', report.headquarters || 'Not found');
    drawKeyValue('Locations', formatList(report.locations));
    doc.moveDown(0.4);
    doc
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .fillColor(navy)
      .text('Description:');
    doc
      .font('Helvetica')
      .fontSize(9.5)
      .fillColor(slate)
      .text(report.companyDescription || 'Not found', { lineGap: 2 });

    // 2. B2B / B2C Classification
    drawSectionTitle('2. B2B / B2C Classification');
    doc
      .roundedRect(48, doc.y, 120, 22, 4)
      .fillAndStroke(lightBg, border);
    doc
      .font('Helvetica-Bold')
      .fontSize(10)
      .fillColor(blue)
      .text(report.businessType || 'Pending', 58, doc.y - 16);
    doc.moveDown(0.9);

    // 3. Competitors
    drawSectionTitle('3. Competitors');
    if (Array.isArray(report.competitors) && report.competitors.length > 0) {
      report.competitors.forEach((comp, idx) => {
        doc
          .font('Helvetica')
          .fontSize(9.5)
          .fillColor(slate)
          .text(`${idx + 1}. ${comp}`);
      });
    } else {
      doc.font('Helvetica').fontSize(9.5).fillColor(slate).text('Not found');
    }

    // 4. Decision-Makers
    drawSectionTitle('4. Decision-Makers');
    if (Array.isArray(report.decisionMakers) && report.decisionMakers.length > 0) {
      report.decisionMakers.forEach((dm, idx) => {
        doc
          .font('Helvetica-Bold')
          .fontSize(9.5)
          .fillColor(navy)
          .text(`${idx + 1}. ${dm.name || 'Not found'} — ${dm.role || 'Not found'}`);
        doc
          .font('Helvetica')
          .fontSize(8.5)
          .fillColor(slate)
          .text(
            `   Profile: ${dm.linkedIn || 'Not found'}  |  Contact: ${
              dm.publicContactInfo || 'Not found'
            }`
          );
        doc.moveDown(0.2);
      });
    } else {
      doc.font('Helvetica').fontSize(9.5).fillColor(slate).text('Not found');
    }

    // 5. Meeting Preparation (Questions & Objections)
    drawSectionTitle('5. Meeting Preparation (AI-Generated Suggestions)');
    doc
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .fillColor(navy)
      .text('Discovery Questions:');
    if (
      Array.isArray(report.discoveryQuestions) &&
      report.discoveryQuestions.length > 0
    ) {
      report.discoveryQuestions.forEach((q, idx) => {
        doc
          .font('Helvetica')
          .fontSize(9.5)
          .fillColor(slate)
          .text(`${idx + 1}. ${q}`, { indent: 10, lineGap: 1.5 });
      });
    } else {
      doc.font('Helvetica').fontSize(9.5).fillColor(slate).text('None available', { indent: 10 });
    }

    doc.moveDown(0.4);
    doc
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .fillColor(navy)
      .text('Likely Objections & Suggested Responses:');
    if (Array.isArray(report.objections) && report.objections.length > 0) {
      report.objections.forEach((obj, idx) => {
        doc
          .font('Helvetica')
          .fontSize(9.5)
          .fillColor(slate)
          .text(`${idx + 1}. ${obj}`, { indent: 10, lineGap: 1.5 });
      });
    } else {
      doc.font('Helvetica').fontSize(9.5).fillColor(slate).text('None available', { indent: 10 });
    }

    // 6. Sources & Confidence
    drawSectionTitle('6. Sources & Confidence');
    if (Array.isArray(report.evidence) && report.evidence.length > 0) {
      report.evidence.forEach((ev, idx) => {
        const confidence = ev.confidence || 'Not found';
        const badgeColor =
          confidence === 'Verified'
            ? '#059669'
            : confidence === 'Inferred'
            ? '#D97706'
            : '#64748B';

        if (doc.y > 720) {
          doc.addPage();
        }

        doc
          .font('Helvetica-Bold')
          .fontSize(9)
          .fillColor(badgeColor)
          .text(`[${confidence}] `, { continued: true });
        doc
          .font('Helvetica')
          .fontSize(9)
          .fillColor(navy)
          .text(`${idx + 1}. ${ev.claim || ev.snippet || ev.title || 'Not found'}`);

        const sourceLink = ev.sourceUrl || ev.url || 'Not found';
        doc
          .font('Helvetica')
          .fontSize(8)
          .fillColor(blue)
          .text(`   Source: ${sourceLink}`);
        doc.moveDown(0.25);
      });
    } else {
      doc
        .font('Helvetica')
        .fontSize(9.5)
        .fillColor(slate)
        .text('No verified sources attached.');
    }

    doc.end();
  });

/**
 * Generates structured CSV content for a single Research report.
 */
export const buildReportCsv = (report) => {
  const headers = [
    'id',
    'company_name',
    'website',
    'business_type',
    'industry',
    'employee_size',
    'headquarters',
    'locations',
    'company_description',
    'competitors',
    'decision_makers',
    'discovery_questions',
    'objections',
    'sources',
    'research_date',
    'status',
  ];

  const decisionMakersStr = Array.isArray(report.decisionMakers)
    ? report.decisionMakers
        .map(
          (dm) =>
            `${dm.name || 'Not found'} (${dm.role || 'Not found'}) [${
              dm.linkedIn || 'Not found'
            }]`
        )
        .join(' | ')
    : '';

  const sourcesStr = Array.isArray(report.evidence)
    ? report.evidence
        .map(
          (ev) =>
            `[${ev.confidence || 'Not found'}] ${ev.claim || ev.title || ''} (${
              ev.sourceUrl || ev.url || 'Not found'
            })`
        )
        .join(' | ')
    : '';

  const row = [
    report._id,
    report.companyName,
    report.website,
    report.businessType,
    report.industry,
    report.employeeSize,
    report.headquarters,
    Array.isArray(report.locations) ? report.locations.join('; ') : '',
    report.companyDescription,
    Array.isArray(report.competitors) ? report.competitors.join('; ') : '',
    decisionMakersStr,
    Array.isArray(report.discoveryQuestions)
      ? report.discoveryQuestions.join(' | ')
      : '',
    Array.isArray(report.objections) ? report.objections.join(' | ') : '',
    sourcesStr,
    report.researchDate ? new Date(report.researchDate).toISOString() : '',
    report.status,
  ];

  return `${headers.join(',')}\n${row.map(escapeCsvValue).join(',')}\n`;
};

/**
 * Generates formatted JSON export for a complete Research report.
 */
export const buildReportJson = (report) => JSON.stringify(report, null, 2);

export const getExportFilename = (companyName, ext) =>
  `${safeSlug(companyName)}-research-report.${ext}`;

