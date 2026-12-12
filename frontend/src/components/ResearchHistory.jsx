import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  RefreshCw,
  ExternalLink,
  History,
  Sparkles,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Download,
  Trash2,
} from 'lucide-react';
import {
  deleteResearchReport,
  extractApiError,
  getReportExportUrl,
  getResearchReports,
} from '../api/researchApi';
import EvidenceList from './EvidenceList';

const MODEL_FILTERS = ['All', 'B2B', 'B2C', 'Both'];

function ResearchHistory({ health }) {
  const [reports, setReports] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [modelFilter, setModelFilter] = useState('All');
  const [expandedId, setExpandedId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [syncError, setSyncError] = useState('');

  const handleDelete = async (id) => {
    if (!id) return;
    setDeletingId(id);
    setSyncError('');
    try {
      await deleteResearchReport(id);
      setReports((prev) => prev.filter((item) => item._id !== id));
      if (expandedId === id) setExpandedId(null);
    } catch (error) {
      setSyncError(extractApiError(error));
    } finally {
      setDeletingId(null);
    }
  };

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setSyncError('');
    try {
      const data = await getResearchReports();
      setReports(Array.isArray(data?.reports) ? data.reports : []);
    } catch (error) {
      setSyncError(extractApiError(error));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (health?.endpoints?.research) {
      loadHistory();
    }
  }, [health?.endpoints?.research, loadHistory]);

  const filteredReports = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return reports.filter((item) => {
      const matchesQuery =
        !query ||
        item.companyName?.toLowerCase().includes(query) ||
        item.website?.toLowerCase().includes(query) ||
        item.industry?.toLowerCase().includes(query);

      const type = (item.businessType || item.businessModel || '').toLowerCase();
      const matchesFilter =
        modelFilter === 'All' ||
        (modelFilter === 'Both'
          ? type.includes('both')
          : type === modelFilter.toLowerCase());

      return matchesQuery && matchesFilter;
    });
  }, [reports, searchTerm, modelFilter]);

  return (
    <div className="space-y-6">
      {/* Filter & Search Bar */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by company name, domain, or industry..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50 p-1">
            {MODEL_FILTERS.map((filter) => (
              <button
                key={filter}
                type="button"
                onClick={() => setModelFilter(filter)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  modelFilter === filter
                    ? 'bg-[#0B1426] text-white shadow-xs'
                    : 'text-slate-600 hover:text-[#0B1426]'
                }`}
              >
                {filter === 'Both' ? 'Both B2B & B2C' : filter}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={loadHistory}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            {loading ? 'Syncing...' : 'Sync History'}
          </button>
        </div>
      </div>

      {syncError && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div>
            <p className="font-medium">History Sync Pending</p>
            <p className="text-xs text-amber-700">{syncError}</p>
          </div>
        </div>
      )}

      {/* Results Table / Empty State */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
        {filteredReports.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
              <History className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-sm font-semibold text-[#0B1426]">
              No research history available
            </h3>
            <p className="mt-1 max-w-md text-xs text-slate-500">
              Once companies are researched and saved through the backend{' '}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-700">
                /api/research
              </code>{' '}
              endpoint, click Sync History to view them and inspect verified evidence.
            </p>
            <Link
              to="/new-research"
              className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-[#0B1426] px-4 py-2 text-xs font-semibold text-white hover:bg-[#162442]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Run First Research
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-xs uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-6 py-3.5 font-semibold">Company</th>
                  <th className="px-6 py-3.5 font-semibold">Business Type</th>
                  <th className="px-6 py-3.5 font-semibold">Industry</th>
                  <th className="px-6 py-3.5 font-semibold">Evidence</th>
                  <th className="px-6 py-3.5 font-semibold">Date</th>
                  <th className="px-6 py-3.5 font-semibold text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredReports.map((report) => {
                  const rowId = report._id || report.companyName;
                  const isExpanded = expandedId === rowId;
                  const evidenceCount = Array.isArray(report.evidence)
                    ? report.evidence.length
                    : 0;

                  return (
                    <Fragment key={rowId}>
                      <tr className="hover:bg-slate-50/70">
                        <td className="px-6 py-4">
                          <p className="font-semibold text-[#0B1426]">
                            {report.companyName}
                          </p>
                          {report.website && (
                            <a
                              href={report.website}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-0.5 inline-flex items-center gap-1 text-xs text-blue-600 hover:underline"
                            >
                              {report.website}
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </td>
                        <td className="px-6 py-4">
                          <span className="inline-flex rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
                            {report.businessType || report.businessModel || 'Pending'}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-xs text-slate-600">
                          {report.industry || 'Not found'}
                        </td>
                        <td className="px-6 py-4 text-xs text-slate-600">
                          {evidenceCount} source{evidenceCount === 1 ? '' : 's'}
                        </td>
                        <td className="px-6 py-4 text-xs text-slate-500">
                          {report.researchDate || report.createdAt
                            ? new Date(
                                report.researchDate || report.createdAt
                              ).toLocaleDateString()
                            : '—'}
                        </td>
                        <td className="px-6 py-4 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedId(isExpanded ? null : rowId)
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                          >
                            <span>{isExpanded ? 'Hide' : 'Evidence'}</span>
                            {isExpanded ? (
                              <ChevronUp className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr>
                          <td colSpan={6} className="bg-slate-50/70 px-6 py-4">
                            <div className="space-y-4">
                              <div className="flex flex-wrap items-center justify-between gap-3">
                                {report.companyDescription ? (
                                  <p className="text-xs text-slate-700 max-w-3xl">
                                    <span className="font-semibold text-[#0B1426]">
                                      Description:{' '}
                                    </span>
                                    {report.companyDescription}
                                  </p>
                                ) : (
                                  <span />
                                )}

                                {report._id && (
                                  <div className="flex flex-wrap items-center gap-2">
                                    <a
                                      href={getReportExportUrl(report._id, 'pdf')}
                                      download
                                      className="inline-flex items-center gap-1 rounded-lg bg-[#0B1426] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#162442]"
                                    >
                                      <Download className="h-3 w-3" />
                                      PDF
                                    </a>
                                    <a
                                      href={getReportExportUrl(report._id, 'csv')}
                                      download
                                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                                    >
                                      <Download className="h-3 w-3" />
                                      CSV
                                    </a>
                                    <a
                                      href={getReportExportUrl(report._id, 'json')}
                                      download
                                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                                    >
                                      <Download className="h-3 w-3" />
                                      JSON
                                    </a>
                                    <button
                                      type="button"
                                      onClick={() => handleDelete(report._id)}
                                      disabled={deletingId === report._id}
                                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                                    >
                                      <Trash2 className="h-3 w-3" />
                                      {deletingId === report._id ? 'Deleting...' : 'Delete'}
                                    </button>
                                  </div>
                                )}
                              </div>

                              <EvidenceList
                                evidence={report.evidence || []}
                                title={`Evidence for ${report.companyName}`}
                              />
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default ResearchHistory;
