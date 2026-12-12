import { useRef, useState } from 'react';
import {
  Building2,
  Globe,
  Sparkles,
  Upload,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Trash2,
  Download,
  ExternalLink,
} from 'lucide-react';
import {
  extractApiError,
  getReportExportUrl,
  researchBatchCompanies,
  researchSingleCompany,
} from '../api/researchApi';
import EvidenceList from './EvidenceList';

const MAX_CSV_COMPANIES = 5;

const PROGRESS_STEPS = [
  { id: 1, label: 'Validate Company Input' },
  { id: 2, label: 'Send Request to Research API' },
  { id: 3, label: 'Run AI Intelligence & Classification' },
  { id: 4, label: 'Store Report in MongoDB' },
];

const splitCsvLine = (line) => {
  const cells = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
};

/**
 * Parses CSV text into an array of { companyName, website } objects.
 * Supports expected format: company_name,website (max 5 companies).
 */
function parseCompaniesCsv(csvText) {
  const cleanText = csvText.replace(/^\uFEFF/, '');
  const lines = cleanText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return { error: 'The uploaded CSV file is empty.', companies: [] };
  }

  const parsedRows = lines.map(splitCsvLine);
  const firstCell = (parsedRows[0]?.[0] || '').toLowerCase();
  const hasHeader =
    firstCell === 'company_name' ||
    firstCell === 'companyname' ||
    firstCell === 'company name' ||
    firstCell === 'company' ||
    firstCell === 'name';

  const dataRows = hasHeader ? parsedRows.slice(1) : parsedRows;

  const companies = dataRows
    .filter((cols) => cols[0])
    .map((cols) => ({
      companyName: cols[0],
      website: cols[1] || '',
    }));

  if (companies.length === 0) {
    return {
      error: 'No valid company rows found. Expected format: company_name,website.',
      companies: [],
    };
  }

  if (companies.length > MAX_CSV_COMPANIES) {
    return {
      error: `CSV contains ${companies.length} companies. Maximum allowed per upload is ${MAX_CSV_COMPANIES}.`,
      companies: [],
    };
  }

  for (let i = 0; i < companies.length; i += 1) {
    const { companyName, website } = companies[i];
    if (companyName.length < 2 || companyName.length > 120) {
      return {
        error: `Row ${i + 1}: company_name "${companyName}" must be 2–120 characters.`,
        companies: [],
      };
    }
    if (website && !/^https?:\/\/.+/i.test(website)) {
      return {
        error: `Row ${i + 1}: website "${website}" must start with http:// or https://.`,
        companies: [],
      };
    }
  }

  return { error: '', companies };
}

const escapeCsvCell = (value) => {
  const str = String(value ?? '');
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

function CompanySearch() {
  // Single company form state
  const [companyName, setCompanyName] = useState('');
  const [website, setWebsite] = useState('');

  // CSV batch upload state
  const [csvFile, setCsvFile] = useState(null);
  const [csvFileName, setCsvFileName] = useState('');
  const [csvCompanies, setCsvCompanies] = useState([]);
  const [csvError, setCsvError] = useState('');
  const fileInputRef = useRef(null);

  // Batch per-company progress & results
  const [batchItems, setBatchItems] = useState([]);
  const [batchSummary, setBatchSummary] = useState(null);

  // Research execution & progress state
  const [status, setStatus] = useState('idle'); // idle | running | success | error
  const [activeStep, setActiveStep] = useState(0);
  const [progressMessage, setProgressMessage] = useState('');
  const [apiResponse, setApiResponse] = useState(null);
  const [apiError, setApiError] = useState('');

  const isRunning = status === 'running';

  const resetProgress = () => {
    setStatus('idle');
    setActiveStep(0);
    setProgressMessage('');
    setApiResponse(null);
    setApiError('');
    setBatchSummary(null);
  };

  const handleSingleSubmit = async (e) => {
    e.preventDefault();
    const trimmedName = companyName.trim();
    const trimmedWebsite = website.trim();

    if (!trimmedName) {
      setStatus('error');
      setActiveStep(1);
      setApiError('Please enter a company name.');
      return;
    }

    if (trimmedWebsite && !/^https?:\/\/.+/i.test(trimmedWebsite)) {
      setStatus('error');
      setActiveStep(1);
      setApiError('Website URL must start with http:// or https://');
      return;
    }

    setStatus('running');
    setActiveStep(2);
    setApiError('');
    setApiResponse(null);
    setBatchItems([]);
    setBatchSummary(null);
    setProgressMessage(`Dispatching research request for "${trimmedName}"...`);

    try {
      const data = await researchSingleCompany({
        companyName: trimmedName,
        website: trimmedWebsite,
      });

      setActiveStep(4);
      setStatus('success');
      setProgressMessage(`Completed research for "${trimmedName}".`);
      setApiResponse(data);
    } catch (error) {
      setStatus('error');
      setActiveStep(2);
      setApiError(extractApiError(error));
      setProgressMessage('Research request could not be completed.');
    }
  };

  const handleCsvFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    resetProgress();
    setCsvError('');
    setCsvFileName(file.name);
    setBatchItems([]);

    if (!file.name.toLowerCase().endsWith('.csv')) {
      setCsvFile(null);
      setCsvCompanies([]);
      setCsvError('Please upload a valid .csv file.');
      return;
    }

    try {
      const text = await file.text();
      const result = parseCompaniesCsv(text);
      if (result.error) {
        setCsvFile(null);
        setCsvCompanies([]);
        setCsvError(result.error);
      } else {
        setCsvFile(file);
        setCsvCompanies(result.companies);
      }
    } catch {
      setCsvFile(null);
      setCsvCompanies([]);
      setCsvError('Failed to read the selected CSV file.');
    }
  };

  const handleRemoveCsvCompany = (indexToRemove) => {
    // Switching to modified in-memory array when user removes a parsed row
    setCsvFile(null);
    setCsvCompanies((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const handleClearCsv = () => {
    setCsvFile(null);
    setCsvFileName('');
    setCsvCompanies([]);
    setCsvError('');
    setBatchItems([]);
    setBatchSummary(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleBatchSubmit = async () => {
    if (csvCompanies.length === 0) {
      setCsvError('Upload a CSV with 1 to 5 companies first.');
      return;
    }

    setStatus('running');
    setActiveStep(2);
    setApiError('');
    setApiResponse(null);
    setBatchSummary(null);
    setProgressMessage(
      `Processing ${csvCompanies.length} companies independently...`
    );

    setBatchItems(
      csvCompanies.map((item, idx) => ({
        index: idx,
        companyName: item.companyName,
        website: item.website,
        status: 'queued',
        stageMessage: 'Queued for research',
        report: null,
        verifiedFacts: null,
        verificationSummary: null,
        aiSuggestions: null,
        error: '',
      }))
    );

    try {
      const donePayload = await researchBatchCompanies({
        file: csvFile,
        companies: csvCompanies,
        onEvent: (event) => {
          if (event.type === 'progress') {
            setActiveStep(3);
            setProgressMessage(event.message || `Processing ${event.companyName}...`);
            setBatchItems((prev) =>
              prev.map((row) =>
                row.index === event.index
                  ? {
                      ...row,
                      status: event.stage || 'processing',
                      stageMessage: event.message,
                    }
                  : row
              )
            );
          } else if (event.type === 'item_complete') {
            setBatchItems((prev) =>
              prev.map((row) =>
                row.index === event.index
                  ? {
                      ...row,
                      status: 'completed',
                      stageMessage: 'Saved to MongoDB',
                      report: event.report,
                      verifiedFacts: event.verifiedFacts,
                      verificationSummary: event.verificationSummary,
                      aiSuggestions: event.aiSuggestions,
                    }
                  : row
              )
            );
          } else if (event.type === 'item_error') {
            setBatchItems((prev) =>
              prev.map((row) =>
                row.index === event.index
                  ? {
                      ...row,
                      status: 'failed',
                      stageMessage: 'Failed',
                      error: event.error,
                    }
                  : row
              )
            );
          } else if (event.type === 'done') {
            setBatchSummary(event.summary);
          }
        },
      });

      const completed = donePayload?.summary?.completedCount ?? 0;
      const failed = donePayload?.summary?.failedCount ?? 0;

      setActiveStep(4);
      setStatus(completed > 0 ? 'success' : 'error');
      setProgressMessage(
        `Batch complete: ${completed} succeeded, ${failed} failed.`
      );
      if (completed === 0 && failed > 0) {
        setApiError(
          'All companies in this batch failed. Check individual error details below (for example, missing Tavily/Gemini API keys in backend/.env).'
        );
      }
    } catch (error) {
      setStatus('error');
      setActiveStep(2);
      setApiError(extractApiError(error));
      setProgressMessage('Batch research request could not be completed.');
    }
  };

  const handleDownloadSampleCsv = () => {
    const sampleContent = [
      'company_name,website',
      'Google,https://google.com',
      'Microsoft,https://microsoft.com',
    ].join('\n');

    const blob = new Blob([sampleContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'sample-companies.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const completedBatchItems = batchItems.filter(
    (item) => item.status === 'completed' && item.report
  );

  const handleExportJson = () => {
    const exportPayload = {
      exportedAt: new Date().toISOString(),
      summary: batchSummary,
      results: batchItems,
    };
    const blob = new Blob([JSON.stringify(exportPayload, null, 2)], {
      type: 'application/json;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'company-research-batch-results.json';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = () => {
    const headers = [
      'company_name',
      'website',
      'status',
      'business_type',
      'industry',
      'employee_size',
      'headquarters',
      'company_description',
      'competitors',
      'error',
    ];

    const rows = batchItems.map((item) => {
      const r = item.report || {};
      return [
        item.companyName,
        item.website,
        item.status,
        r.businessType || '',
        r.industry || '',
        r.employeeSize || '',
        r.headquarters || '',
        r.companyDescription || '',
        Array.isArray(r.competitors) ? r.competitors.join('; ') : '',
        item.error || '',
      ]
        .map(escapeCsvCell)
        .join(',');
    });

    const csvString = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'company-research-batch-results.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const progressPercentage =
    status === 'idle'
      ? 0
      : status === 'success'
      ? 100
      : Math.max(25, Math.min(90, activeStep * 25));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Single Company Research Card */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="mb-5 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0B1426] text-white">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#0B1426]">
                Single Company Research
              </h2>
              <p className="text-xs text-slate-500">
                Enter a company name and optional website to run AI analysis
              </p>
            </div>
          </div>

          <form onSubmit={handleSingleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="companyName"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Company Name <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <Building2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="companyName"
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="e.g., Google, Microsoft, Stripe"
                  disabled={isRunning}
                  className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="companyWebsite"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Company Website{' '}
                <span className="font-normal text-slate-400">(Optional)</span>
              </label>
              <div className="relative">
                <Globe className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="companyWebsite"
                  type="url"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  placeholder="https://example.com"
                  disabled={isRunning}
                  className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isRunning}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0B1426] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#162442] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isRunning ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              {isRunning ? 'Researching...' : 'Research Company'}
            </button>
          </form>
        </section>

        {/* CSV Batch Upload Card */}
        <section className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div>
            <div className="mb-5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                  <FileSpreadsheet className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-[#0B1426]">
                    Batch CSV Upload
                  </h2>
                  <p className="text-xs text-slate-500">
                    Upload a CSV file with up to {MAX_CSV_COMPANIES} companies
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleDownloadSampleCsv}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                Sample CSV
              </button>
            </div>

            <label
              htmlFor="csvUpload"
              className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/70 px-4 py-6 text-center transition hover:border-blue-400 hover:bg-blue-50/30"
            >
              <Upload className="h-6 w-6 text-blue-600" />
              <p className="mt-2 text-xs font-semibold text-[#0B1426]">
                {csvFileName || 'Click to choose a .csv file'}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                Format: <code className="font-mono">company_name,website</code>{' '}
                (max {MAX_CSV_COMPANIES} rows, website optional)
              </p>
              <input
                ref={fileInputRef}
                id="csvUpload"
                type="file"
                accept=".csv,text/csv"
                onChange={handleCsvFileChange}
                disabled={isRunning}
                className="sr-only"
              />
            </label>

            {csvError && (
              <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{csvError}</span>
              </div>
            )}

            {csvCompanies.length > 0 && (
              <div className="mt-4 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700">
                    Parsed Companies ({csvCompanies.length}/{MAX_CSV_COMPANIES})
                  </span>
                  <button
                    type="button"
                    onClick={handleClearCsv}
                    disabled={isRunning}
                    className="font-medium text-slate-500 hover:text-rose-600 disabled:opacity-50"
                  >
                    Clear
                  </button>
                </div>

                <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/50">
                  {csvCompanies.map((item, idx) => (
                    <li
                      key={`${item.companyName}-${idx}`}
                      className="flex items-center justify-between px-3.5 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[#0B1426]">
                          {item.companyName}
                        </p>
                        <p className="truncate text-[11px] text-slate-500">
                          {item.website || 'No website provided'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveCsvCompany(idx)}
                        disabled={isRunning}
                        className="ml-2 rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                        aria-label={`Remove ${item.companyName}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleBatchSubmit}
            disabled={isRunning || csvCompanies.length === 0}
            className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isRunning ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            Run Batch Research ({csvCompanies.length})
          </button>
        </section>
      </div>

      {/* Research Progress Indicator */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-base font-semibold text-[#0B1426]">
              Research Progress Indicator
            </h3>
            <p className="text-xs text-slate-500">
              {progressMessage ||
                'Submit a company name or CSV batch above to track live research pipeline progress.'}
            </p>
          </div>

          <span
            className={`inline-flex w-fit items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
              status === 'running'
                ? 'bg-blue-50 text-blue-700'
                : status === 'success'
                ? 'bg-emerald-50 text-emerald-700'
                : status === 'error'
                ? 'bg-amber-50 text-amber-700'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            {status === 'running' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {status === 'success' && <CheckCircle2 className="h-3.5 w-3.5" />}
            {status === 'error' && <AlertCircle className="h-3.5 w-3.5" />}
            <span className="capitalize">{status}</span>
          </span>
        </div>

        {/* Progress Bar */}
        <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              status === 'error'
                ? 'bg-amber-500'
                : status === 'success'
                ? 'bg-emerald-500'
                : 'bg-blue-600'
            }`}
            style={{ width: `${progressPercentage}%` }}
          />
        </div>

        {/* Pipeline Steps */}
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {PROGRESS_STEPS.map((step) => {
            const isCompleted =
              status === 'success' || (status !== 'idle' && activeStep > step.id);
            const isCurrent = status === 'running' && activeStep === step.id;

            return (
              <div
                key={step.id}
                className={`rounded-xl border p-3.5 transition ${
                  isCompleted
                    ? 'border-emerald-200 bg-emerald-50/50'
                    : isCurrent
                    ? 'border-blue-200 bg-blue-50/60'
                    : 'border-slate-200 bg-slate-50/50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Step {step.id}
                  </span>
                  {isCompleted ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  ) : isCurrent ? (
                    <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
                  ) : (
                    <span className="h-2 w-2 rounded-full bg-slate-300" />
                  )}
                </div>
                <p className="mt-1.5 text-xs font-semibold text-[#0B1426]">
                  {step.label}
                </p>
              </div>
            );
          })}
        </div>

        {/* Individual Per-Company Batch Progress */}
        {batchItems.length > 0 && (
          <div className="mt-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Individual Company Progress ({batchItems.length})
              </h4>

              {batchSummary && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export CSV
                  </button>
                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1426] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#162442]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export JSON
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {batchItems.map((item) => (
                <div
                  key={`${item.companyName}-${item.index}`}
                  className={`rounded-xl border p-3.5 ${
                    item.status === 'completed'
                      ? 'border-emerald-200 bg-emerald-50/40'
                      : item.status === 'failed'
                      ? 'border-rose-200 bg-rose-50/40'
                      : 'border-slate-200 bg-slate-50/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[#0B1426]">
                        {item.companyName}
                      </p>
                      <p className="truncate text-[11px] text-slate-500">
                        {item.website || 'No website provided'}
                      </p>
                    </div>

                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                        item.status === 'completed'
                          ? 'bg-emerald-100 text-emerald-700'
                          : item.status === 'failed'
                          ? 'bg-rose-100 text-rose-700'
                          : item.status === 'queued'
                          ? 'bg-slate-200 text-slate-700'
                          : 'bg-blue-100 text-blue-700'
                      }`}
                    >
                      {item.status !== 'completed' &&
                        item.status !== 'failed' &&
                        item.status !== 'queued' && (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        )}
                      {item.status}
                    </span>
                  </div>

                  <p className="mt-2 text-[11px] text-slate-600">
                    {item.error || item.stageMessage}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Real API Feedback */}
        {apiError && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <p className="font-semibold">Backend Response Notice</p>
              <p className="mt-0.5 text-amber-700">{apiError}</p>
            </div>
          </div>
        )}

        {apiResponse && (
          <div className="mt-4 space-y-4">
            <div className="flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-semibold">
                  Research Saved Successfully:{' '}
                  {apiResponse?.report?.companyName || companyName}
                </p>
                <p className="mt-1 text-emerald-800">
                  Status:{' '}
                  <span className="font-mono font-semibold">
                    {apiResponse?.report?.status || 'saved'}
                  </span>
                  {' · '}
                  Business Type:{' '}
                  <span className="font-semibold">
                    {apiResponse?.report?.businessType ||
                      apiResponse?.verifiedFacts?.businessClassification?.type ||
                      'Pending'}
                  </span>
                  {' · '}
                  Industry:{' '}
                  <span className="font-semibold">
                    {apiResponse?.report?.industry || 'Not found'}
                  </span>
                </p>
              </div>

              {apiResponse?.report?._id && (
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={getReportExportUrl(apiResponse.report._id, 'pdf')}
                    download
                    className="inline-flex items-center gap-1 rounded-lg bg-[#0B1426] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#162442]"
                  >
                    <Download className="h-3 w-3" />
                    PDF
                  </a>
                  <a
                    href={getReportExportUrl(apiResponse.report._id, 'csv')}
                    download
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100"
                  >
                    <Download className="h-3 w-3" />
                    CSV
                  </a>
                  <a
                    href={getReportExportUrl(apiResponse.report._id, 'json')}
                    download
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100"
                  >
                    <Download className="h-3 w-3" />
                    JSON
                  </a>
                </div>
              )}
            </div>

            {apiResponse?.report?.companyDescription && (
              <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs lg:grid-cols-2">
                <div className="space-y-2">
                  <h4 className="font-semibold text-[#0B1426]">Company Profile</h4>
                  <p className="text-slate-700 leading-relaxed">
                    {apiResponse.report.companyDescription}
                  </p>
                  <p className="text-slate-600">
                    <span className="font-semibold">HQ:</span>{' '}
                    {apiResponse.report.headquarters || 'Not found'} ·{' '}
                    <span className="font-semibold">Size:</span>{' '}
                    {apiResponse.report.employeeSize || 'Not found'}
                  </p>
                  {Array.isArray(apiResponse.report.competitors) &&
                    apiResponse.report.competitors.length > 0 && (
                      <p className="text-slate-600">
                        <span className="font-semibold">Competitors:</span>{' '}
                        {apiResponse.report.competitors.join(', ')}
                      </p>
                    )}
                </div>

                <div className="space-y-2">
                  <h4 className="font-semibold text-[#0B1426]">
                    Meeting Preparation (AI Suggestions)
                  </h4>
                  {Array.isArray(apiResponse.report.discoveryQuestions) &&
                    apiResponse.report.discoveryQuestions.length > 0 && (
                      <ul className="list-disc pl-4 space-y-1 text-slate-700">
                        {apiResponse.report.discoveryQuestions.map((q, idx) => (
                          <li key={idx}>{q}</li>
                        ))}
                      </ul>
                    )}
                </div>
              </div>
            )}

            <EvidenceList
              evidence={
                apiResponse?.verifiedFacts?.sources ||
                apiResponse?.report?.evidence ||
                []
              }
              verificationSummary={apiResponse?.verificationSummary || null}
              title="Evidence & Source Verification"
            />
          </div>
        )}
      </section>

      {/* Completed Batch Reports */}
      {completedBatchItems.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-[#0B1426]">
              Completed Batch Reports ({completedBatchItems.length})
            </h3>
          </div>

          {completedBatchItems.map((item) => {
            const report = item.report;
            return (
              <div
                key={`completed-${item.index}-${report._id || item.companyName}`}
                className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
              >
                <div className="flex flex-col gap-2 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h4 className="text-base font-semibold text-[#0B1426]">
                        {report.companyName}
                      </h4>
                      <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
                        {report.businessType || 'Unknown'}
                      </span>
                    </div>
                    {report.website && (
                      <a
                        href={report.website}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1 inline-flex items-center gap-1 text-xs text-blue-600 hover:underline"
                      >
                        {report.website}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>

                  <div className="text-xs text-slate-500">
                    Industry:{' '}
                    <span className="font-semibold text-slate-700">
                      {report.industry || 'Not found'}
                    </span>
                    {' · '}
                    Size:{' '}
                    <span className="font-semibold text-slate-700">
                      {report.employeeSize || 'Not found'}
                    </span>
                  </div>
                </div>

                <p className="text-xs leading-relaxed text-slate-700">
                  {report.companyDescription || 'Not found'}
                </p>

                <EvidenceList
                  evidence={
                    item.verifiedFacts?.sources || report.evidence || []
                  }
                  verificationSummary={item.verificationSummary || null}
                  title={`Verified Evidence — ${report.companyName}`}
                />
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}

export default CompanySearch;
