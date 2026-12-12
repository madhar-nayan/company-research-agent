import {
  CheckCircle2,
  AlertTriangle,
  HelpCircle,
  ExternalLink,
  ShieldCheck,
} from 'lucide-react';

const BADGE_STYLES = {
  Verified: {
    wrapper: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    dot: 'bg-emerald-500',
    icon: CheckCircle2,
  },
  Inferred: {
    wrapper: 'border-orange-200 bg-orange-50 text-orange-700',
    dot: 'bg-orange-500',
    icon: AlertTriangle,
  },
  'Not found': {
    wrapper: 'border-slate-200 bg-slate-100 text-slate-600',
    dot: 'bg-slate-400',
    icon: HelpCircle,
  },
};

const isValidHttpUrl = (url) => {
  if (!url || typeof url !== 'string') return false;
  return /^https?:\/\/.+/i.test(url.trim());
};

export function ConfidenceBadge({ confidence = 'Not found' }) {
  const style = BADGE_STYLES[confidence] || BADGE_STYLES['Not found'];
  const Icon = style.icon;

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${style.wrapper}`}
    >
      <Icon className="h-3 w-3" />
      <span>{confidence}</span>
    </span>
  );
}

function EvidenceList({ evidence = [], verificationSummary = null, title = 'Verified Sources & Evidence' }) {
  const normalizedItems = Array.isArray(evidence)
    ? evidence.map((item) => ({
        claim: item.claim || item.snippet || item.title || 'Not found',
        sourceUrl: item.sourceUrl || item.url || 'Not found',
        sourceTitle: item.sourceTitle || item.title || '',
        confidence: item.confidence || (isValidHttpUrl(item.sourceUrl || item.url) ? 'Inferred' : 'Not found'),
      }))
    : [];

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0B1426] text-white">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <div>
            <h4 className="text-sm font-semibold text-[#0B1426]">{title}</h4>
            <p className="text-xs text-slate-500">
              Every factual claim is checked against retrieved web sources
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium">
          <ConfidenceBadge confidence="Verified" />
          <ConfidenceBadge confidence="Inferred" />
          <ConfidenceBadge confidence="Not found" />
        </div>
      </div>

      {verificationSummary && (
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 px-3 py-2">
            <p className="text-[11px] text-emerald-700">Verified</p>
            <p className="text-base font-bold text-emerald-800">
              {verificationSummary.verifiedCount ?? 0}
            </p>
          </div>
          <div className="rounded-xl border border-orange-100 bg-orange-50/60 px-3 py-2">
            <p className="text-[11px] text-orange-700">Inferred</p>
            <p className="text-base font-bold text-orange-800">
              {verificationSummary.inferredCount ?? 0}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
            <p className="text-[11px] text-slate-600">Not found</p>
            <p className="text-base font-bold text-slate-700">
              {verificationSummary.notFoundCount ?? 0}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
            <p className="text-[11px] text-slate-600">Blocked Hallucinations</p>
            <p className="text-base font-bold text-[#0B1426]">
              {verificationSummary.blockedHallucinations ?? 0}
            </p>
          </div>
        </div>
      )}

      {normalizedItems.length === 0 ? (
        <p className="py-6 text-center text-xs text-slate-500">
          No source evidence attached to this report yet.
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-slate-100">
          {normalizedItems.map((item, idx) => {
            const hasLink = isValidHttpUrl(item.sourceUrl);
            return (
              <li
                key={`${item.sourceUrl}-${idx}`}
                className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="space-y-1 min-w-0">
                  <p className="text-xs font-medium text-[#0B1426]">
                    {item.claim}
                  </p>
                  {hasLink ? (
                    <a
                      href={item.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex max-w-full items-center gap-1 text-[11px] font-medium text-blue-600 hover:text-blue-700 hover:underline"
                    >
                      <span className="truncate">
                        {item.sourceTitle || item.sourceUrl}
                      </span>
                      <ExternalLink className="h-3 w-3 shrink-0" />
                    </a>
                  ) : (
                    <span className="inline-block text-[11px] text-slate-400">
                      Source: Not found
                    </span>
                  )}
                </div>

                <ConfidenceBadge confidence={item.confidence} />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default EvidenceList;

