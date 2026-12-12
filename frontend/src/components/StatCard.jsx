const VARIANT_STYLES = {
  navy: {
    iconBg: 'bg-[#0B1426] text-white',
    badge: 'bg-slate-100 text-slate-700',
  },
  blue: {
    iconBg: 'bg-blue-50 text-blue-600',
    badge: 'bg-blue-50 text-blue-700',
  },
  emerald: {
    iconBg: 'bg-emerald-50 text-emerald-600',
    badge: 'bg-emerald-50 text-emerald-700',
  },
  indigo: {
    iconBg: 'bg-indigo-50 text-indigo-600',
    badge: 'bg-indigo-50 text-indigo-700',
  },
};

function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  variant = 'blue',
  badgeText,
  loading = false,
}) {
  const styles = VARIANT_STYLES[variant] || VARIANT_STYLES.blue;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-slate-300 hover:shadow-sm">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            {title}
          </p>
          {loading ? (
            <div className="h-8 w-20 animate-pulse rounded-lg bg-slate-200" />
          ) : (
            <p className="text-3xl font-bold tracking-tight text-[#0B1426]">
              {value}
            </p>
          )}
        </div>

        {Icon && (
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${styles.iconBg}`}
          >
            <Icon className="h-5 w-5" />
          </div>
        )}
      </div>

      <div className="mt-4 flex items-center justify-between gap-2">
        <p className="text-xs text-slate-500">{subtitle}</p>
        {badgeText && (
          <span
            className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${styles.badge}`}
          >
            {badgeText}
          </span>
        )}
      </div>
    </div>
  );
}

export default StatCard;

