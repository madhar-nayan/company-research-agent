import { Server, Database, RefreshCw, Sliders } from 'lucide-react';

function Settings({ health, healthLoading, onRefreshHealth }) {
  const apiBaseUrl =
    import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Backend Connectivity Card */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0B1426] text-white">
                <Server className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-[#0B1426]">
                  Backend API Connection
                </h2>
                <p className="text-xs text-slate-500">
                  Live diagnostics from <code className="font-mono">/api/health</code>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onRefreshHealth}
              disabled={healthLoading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${healthLoading ? 'animate-spin' : ''}`}
              />
              Test
            </button>
          </div>

          <dl className="mt-5 space-y-3 text-xs">
            <div className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3">
              <dt className="font-medium text-slate-600">API Base URL</dt>
              <dd className="font-mono font-semibold text-[#0B1426]">
                {apiBaseUrl}
              </dd>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3">
              <dt className="font-medium text-slate-600">Express Server</dt>
              <dd
                className={`font-semibold ${
                  health?.status === 'ok'
                    ? 'text-emerald-600'
                    : 'text-amber-600'
                }`}
              >
                {health?.status === 'ok' ? 'Connected' : 'Unreachable'}
              </dd>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3">
              <dt className="flex items-center gap-1.5 font-medium text-slate-600">
                <Database className="h-3.5 w-3.5 text-slate-400" />
                MongoDB State
              </dt>
              <dd className="font-mono font-semibold text-[#0B1426]">
                {health?.database || 'unknown'}
              </dd>
            </div>
          </dl>
        </section>

        {/* Agent Preferences Card */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <Sliders className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#0B1426]">
                Research Agent Configuration
              </h2>
              <p className="text-xs text-slate-500">
                Default batch limits and output parameters
              </p>
            </div>
          </div>

          <div className="mt-5 space-y-3 text-xs">
            <div className="flex items-center justify-between rounded-xl border border-slate-100 px-4 py-3">
              <span className="font-medium text-slate-600">
                CSV Batch Limit
              </span>
              <span className="font-semibold text-[#0B1426]">
                5 companies / upload
              </span>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-slate-100 px-4 py-3">
              <span className="font-medium text-slate-600">
                Business Model Classification
              </span>
              <span className="font-semibold text-[#0B1426]">
                B2B, B2C, Both
              </span>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-slate-100 px-4 py-3">
              <span className="font-medium text-slate-600">
                Frontend Runtime
              </span>
              <span className="font-semibold text-[#0B1426]">
                React + Vite + Tailwind CSS
              </span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

export default Settings;

