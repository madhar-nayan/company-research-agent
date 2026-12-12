import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  Briefcase,
  ShoppingBag,
  Layers,
  RefreshCw,
  ArrowUpRight,
  FileText,
  Sparkles,
  AlertCircle,
} from 'lucide-react';
import StatCard from './StatCard';
import {
  extractApiError,
  getResearchReports,
  getResearchStats,
} from '../api/researchApi';

function BusinessModelDonut({ b2b, b2c, both, total }) {
  const radius = 54;
  const circumference = 2 * Math.PI * radius;

  const safeTotal = total > 0 ? total : 0;
  const segments = [
    { label: 'B2B', value: b2b, color: '#2563EB' },
    { label: 'B2C', value: b2c, color: '#10B981' },
    { label: 'Both B2B & B2C', value: both, color: '#6366F1' },
  ];

  let cumulativeOffset = 0;

  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row sm:justify-between">
      <div className="relative flex h-40 w-40 shrink-0 items-center justify-center">
        <svg className="h-40 w-40 -rotate-90" viewBox="0 0 140 140">
          <circle
            cx="70"
            cy="70"
            r={radius}
            fill="transparent"
            stroke="#E2E8F0"
            strokeWidth="16"
          />

          {safeTotal > 0 &&
            segments.map((segment) => {
              if (segment.value <= 0) return null;
              const segmentLength = (segment.value / safeTotal) * circumference;
              const dashArray = `${segmentLength} ${circumference - segmentLength}`;
              const dashOffset = -cumulativeOffset;
              cumulativeOffset += segmentLength;

              return (
                <circle
                  key={segment.label}
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="transparent"
                  stroke={segment.color}
                  strokeWidth="16"
                  strokeDasharray={dashArray}
                  strokeDashoffset={dashOffset}
                  strokeLinecap="butt"
                />
              );
            })}
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-2xl font-bold text-[#0B1426]">{safeTotal}</span>
          <span className="text-[11px] font-medium text-slate-500">
            Total Reports
          </span>
        </div>
      </div>

      <div className="w-full space-y-3">
        {segments.map((segment) => {
          const pct =
            safeTotal > 0 ? Math.round((segment.value / safeTotal) * 100) : 0;
          return (
            <div
              key={segment.label}
              className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5"
            >
              <div className="flex items-center gap-2.5">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: segment.color }}
                />
                <span className="text-xs font-medium text-slate-700">
                  {segment.label}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-[#0B1426]">
                  {segment.value}
                </span>
                <span className="text-[11px] text-slate-400">({pct}%)</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Dashboard({ health }) {
  const [stats, setStats] = useState({
    total: 0,
    b2b: 0,
    b2c: 0,
    both: 0,
  });
  const [recentReports, setRecentReports] = useState([]);
  const [loading, setLoading] = useState(false);
  const [syncError, setSyncError] = useState('');
  const [hasSynced, setHasSynced] = useState(false);

  const loadDashboardData = useCallback(async () => {
    setLoading(true);
    setSyncError('');
    try {
      const [statsRes, reportsRes] = await Promise.all([
        getResearchStats(),
        getResearchReports({ limit: 5 }),
      ]);

      setStats({
        total: statsRes?.total ?? 0,
        b2b: statsRes?.b2b ?? 0,
        b2c: statsRes?.b2c ?? 0,
        both: statsRes?.both ?? 0,
      });
      setRecentReports(Array.isArray(reportsRes?.reports) ? reportsRes.reports : []);
      setHasSynced(true);
    } catch (error) {
      setSyncError(extractApiError(error));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Only auto-fetch on mount once the backend advertises research routes
    // to prevent 404 console errors while backend research APIs are pending.
    if (health?.endpoints?.research) {
      loadDashboardData();
    }
  }, [health?.endpoints?.research, loadDashboardData]);

  const barItems = [
    { label: 'B2B Companies', count: stats.b2b, barColor: 'bg-blue-600' },
    { label: 'B2C Companies', count: stats.b2c, barColor: 'bg-emerald-500' },
    { label: 'Both B2B & B2C', count: stats.both, barColor: 'bg-indigo-500' },
  ];

  return (
    <div className="space-y-6">
      {/* Top Action Strip */}
      <div className="flex flex-col gap-3 rounded-2xl bg-[#0B1426] p-6 text-white shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-blue-400">
            AI Business Intelligence
          </p>
          <h2 className="mt-1 text-xl font-semibold tracking-tight">
            Company Research Overview
          </h2>
          <p className="mt-1 text-sm text-slate-300">
            Track researched companies, classify business models, and review recent AI reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={loadDashboardData}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 px-4 py-2.5 text-xs font-semibold text-slate-100 transition hover:bg-slate-700 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            {loading ? 'Syncing...' : 'Sync Data'}
          </button>

          <Link
            to="/new-research"
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-500"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Start New Research
          </Link>
        </div>
      </div>

      {/* API Sync Notice (shown only when manually synced before backend routes exist) */}
      {syncError && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div>
            <p className="font-medium">API Sync Pending</p>
            <p className="text-xs text-amber-700">{syncError}</p>
          </div>
        </div>
      )}

      {/* KPI Stat Cards */}
      <section
        aria-label="Company Research Metrics"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <StatCard
          title="Total Researched"
          value={stats.total}
          subtitle="All analyzed companies"
          icon={Building2}
          variant="navy"
          badgeText={hasSynced ? 'Synced' : 'Ready'}
          loading={loading}
        />
        <StatCard
          title="B2B Companies"
          value={stats.b2b}
          subtitle="Business-to-business focus"
          icon={Briefcase}
          variant="blue"
          badgeText="B2B"
          loading={loading}
        />
        <StatCard
          title="B2C Companies"
          value={stats.b2c}
          subtitle="Direct-to-consumer focus"
          icon={ShoppingBag}
          variant="emerald"
          badgeText="B2C"
          loading={loading}
        />
        <StatCard
          title="Both B2B & B2C"
          value={stats.both}
          subtitle="Hybrid business models"
          icon={Layers}
          variant="indigo"
          badgeText="Hybrid"
          loading={loading}
        />
      </section>

      {/* Analytics Charts */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Donut Chart Card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-[#0B1426]">
                Business Model Distribution
              </h3>
              <p className="text-xs text-slate-500">
                Breakdown across B2B, B2C, and hybrid classifications
              </p>
            </div>
          </div>

          <BusinessModelDonut
            b2b={stats.b2b}
            b2c={stats.b2c}
            both={stats.both}
            total={stats.total}
          />
        </div>

        {/* Bar Breakdown Card */}
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div>
            <h3 className="text-base font-semibold text-[#0B1426]">
              Segment Coverage
            </h3>
            <p className="text-xs text-slate-500">
              Volume comparison across researched market segments
            </p>

            <div className="mt-6 space-y-4">
              {barItems.map((item) => {
                const widthPct =
                  stats.total > 0
                    ? Math.round((item.count / stats.total) * 100)
                    : 0;
                return (
                  <div key={item.label} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">
                        {item.label}
                      </span>
                      <span className="font-semibold text-[#0B1426]">
                        {item.count} ({widthPct}%)
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${item.barColor}`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-6 flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-4 py-3">
            <span className="text-xs text-slate-600">
              Need to add companies to your intelligence base?
            </span>
            <Link
              to="/new-research"
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
            >
              Launch Research
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </section>

      {/* Recent Research Reports */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-col gap-2 border-b border-slate-100 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-base font-semibold text-[#0B1426]">
              Recent Research Reports
            </h3>
            <p className="text-xs text-slate-500">
              Latest AI-generated company intelligence records from MongoDB
            </p>
          </div>
          <Link
            to="/history"
            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
          >
            View All History
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {recentReports.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
              <FileText className="h-6 w-6" />
            </div>
            <h4 className="mt-4 text-sm font-semibold text-[#0B1426]">
              No research reports loaded yet
            </h4>
            <p className="mt-1 max-w-md text-xs text-slate-500">
              Start a new single or CSV company research, or click Sync Data once your backend{' '}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-700">
                /api/research
              </code>{' '}
              endpoint is connected.
            </p>
            <div className="mt-5 flex items-center gap-3">
              <Link
                to="/new-research"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1426] px-4 py-2 text-xs font-semibold text-white hover:bg-[#162442]"
              >
                <Sparkles className="h-3.5 w-3.5" />
                New Research
              </Link>
              <button
                type="button"
                onClick={loadDashboardData}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                Sync Reports
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-xs uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-6 py-3 font-semibold">Company</th>
                  <th className="px-6 py-3 font-semibold">Business Model</th>
                  <th className="px-6 py-3 font-semibold">Industry</th>
                  <th className="px-6 py-3 font-semibold">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentReports.map((report) => (
                  <tr key={report._id || report.companyName} className="hover:bg-slate-50/70">
                    <td className="px-6 py-4">
                      <p className="font-semibold text-[#0B1426]">
                        {report.companyName}
                      </p>
                      {report.website && (
                        <p className="text-xs text-slate-500">{report.website}</p>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <span className="inline-flex rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
                        {report.businessType || report.businessModel || 'Pending'}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-xs text-slate-600">
                      {report.industry || '—'}
                    </td>
                    <td className="px-6 py-4 text-xs text-slate-500">
                      {report.createdAt
                        ? new Date(report.createdAt).toLocaleDateString()
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export default Dashboard;

