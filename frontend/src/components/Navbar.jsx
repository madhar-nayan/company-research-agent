import { Link, useLocation } from 'react-router-dom';
import { Menu, Plus, RefreshCw, CheckCircle2, AlertCircle } from 'lucide-react';

const PAGE_META = {
  '/': {
    title: 'Intelligence Dashboard',
    subtitle: 'Overview of researched companies, market models, and recent reports',
  },
  '/new-research': {
    title: 'New Company Research',
    subtitle: 'Analyze a single company or upload a CSV batch (up to 5 companies)',
  },
  '/history': {
    title: 'Research History',
    subtitle: 'Browse, filter, and inspect completed AI company intelligence reports',
  },
  '/whatsapp': {
    title: 'WhatsApp Integration',
    subtitle: 'Configure automated WhatsApp research triggers and report delivery',
  },
  '/settings': {
    title: 'Workspace Settings',
    subtitle: 'Manage backend API connectivity and AI research preferences',
  },
};

function Navbar({ onMenuClick, health, healthLoading, onRefreshHealth }) {
  const location = useLocation();
  const currentMeta = PAGE_META[location.pathname] || PAGE_META['/'];
  const isOnline = health?.status === 'ok';

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xs sm:px-6 lg:px-8">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onMenuClick}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 lg:hidden"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="min-w-0">
          <h1 className="truncate text-base font-semibold text-[#0B1426] sm:text-lg">
            {currentMeta.title}
          </h1>
          <p className="hidden truncate text-xs text-slate-500 sm:block">
            {currentMeta.subtitle}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2.5 sm:gap-3">
        {/* Live Backend Health Pill */}
        <button
          type="button"
          onClick={onRefreshHealth}
          disabled={healthLoading}
          title="Refresh backend API status"
          className={`hidden sm:inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
            isOnline
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
              : 'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100'
          }`}
        >
          {healthLoading ? (
            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
          ) : isOnline ? (
            <CheckCircle2 className="h-3.5 w-3.5" />
          ) : (
            <AlertCircle className="h-3.5 w-3.5" />
          )}
          <span>{isOnline ? 'API Connected' : 'API Disconnected'}</span>
        </button>

        {/* Primary CTA */}
        <Link
          to="/new-research"
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1426] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#162442] sm:text-sm"
        >
          <Plus className="h-4 w-4" />
          <span className="hidden sm:inline">New Research</span>
          <span className="sm:hidden">Research</span>
        </Link>
      </div>
    </header>
  );
}

export default Navbar;

