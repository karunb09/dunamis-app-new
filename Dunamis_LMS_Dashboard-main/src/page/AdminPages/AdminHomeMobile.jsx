import { Link } from "react-router-dom";
import { FiCheckCircle, FiChevronRight } from "react-icons/fi";
import AnimatedNumber from "../../components/AnimatedNumber";

const CARD = "rounded-3xl bg-white shadow-xs ring-1 ring-slate-200/70";
const FOCUS = "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-orange-400";

// Metrics the admin can see but not open have no `to`.
const MetricLink = ({ to, className, children, ...rest }) =>
  to ? (
    <Link to={to} className={`${className} ${FOCUS} transition active:bg-slate-50`} {...rest}>
      {children}
    </Link>
  ) : (
    <div className={className} {...rest}>
      {children}
    </div>
  );

const SectionTitle = ({ children }) => (
  <h3 className="mb-2 px-1 text-sm font-semibold text-slate-900">{children}</h3>
);

const Hero = ({ firstName, today, revenue, loading, countUp }) => (
  <section className="relative isolate overflow-hidden rounded-3xl bg-linear-to-br from-[#0f172a] via-[#1e1b3a] to-[#3b1d0f] text-white">
    <div className="pointer-events-none absolute -right-10 -top-14 h-44 w-44 rounded-full bg-[#FF6B35]/35 blur-3xl motion-safe:animate-drift" />
    <div
      className="pointer-events-none absolute -bottom-20 left-1/4 h-40 w-40 rounded-full bg-[#47c9c4]/20 blur-3xl motion-safe:animate-drift"
      style={{ animationDuration: "18s", animationDelay: "-6s" }}
    />
    <div className="relative p-5">
      <p className="text-xs text-white/70">{today}</p>
      <h2 className="mt-0.5 truncate text-xl font-bold">Welcome back, {firstName}!</h2>
    </div>
    {revenue && (
      <Link
        to={revenue.to}
        className={`relative flex items-center justify-between gap-3 border-t border-white/10 bg-white/5 px-5 py-4 transition active:bg-white/10 ${FOCUS}`}
      >
        <span className="min-w-0">
          <span className="block text-xs text-white/70">Total revenue</span>
          {loading ? (
            <span className="mt-1.5 block h-7 w-36 animate-pulse rounded-lg bg-white/15" />
          ) : (
            <span className="block truncate text-2xl font-bold tabular-nums">
              <AnimatedNumber value={revenue.value} format={revenue.format} countUp={countUp} />
            </span>
          )}
        </span>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/10 py-1.5 pl-3 pr-2 text-xs font-medium ring-1 ring-white/15">
          Financials <FiChevronRight size={14} />
        </span>
      </Link>
    )}
  </section>
);

const AttentionList = ({ items, loading, countUp }) => {
  if (loading) return <div className={`${CARD} h-32 animate-pulse`} />;

  const waiting = items.filter((item) => item.value > 0);
  if (waiting.length === 0) {
    return (
      <div className={`${CARD} flex items-center gap-3 p-4 text-sm text-slate-600`}>
        <FiCheckCircle size={20} className="shrink-0 text-emerald-500" />
        Nothing is waiting for you right now.
      </div>
    );
  }

  return (
    <div className={`${CARD} divide-y divide-slate-100 overflow-hidden`}>
      {waiting.map(({ key, to, label, hint, value, chip, icon: Icon }) => (
        <MetricLink key={key} to={to} className="flex min-h-16 items-center gap-3 px-4 py-3">
          <span
            className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-linear-to-br text-white ${chip}`}
          >
            <Icon size={18} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-slate-900">{label}</span>
            <span className="block text-xs text-slate-500">{hint}</span>
          </span>
          <span className="text-lg font-bold tabular-nums text-slate-900">
            <AnimatedNumber value={value} countUp={countUp} />
          </span>
          {to && <FiChevronRight size={18} className="shrink-0 text-slate-300" />}
        </MetricLink>
      ))}
    </div>
  );
};

const Totals = ({ items, loading, countUp }) => (
  <div className={`${CARD} flex divide-x divide-slate-100 overflow-hidden`}>
    {items.map(({ key, to, shortLabel, value }) => (
      <MetricLink key={key} to={to} className="min-w-0 flex-1 px-1 py-3.5 text-center">
        {loading ? (
          <span className="mx-auto block h-7 w-9 animate-pulse rounded-lg bg-slate-100" />
        ) : (
          <span className="block text-xl font-bold tabular-nums text-slate-900">
            <AnimatedNumber value={value} countUp={countUp} />
          </span>
        )}
        <span className="mt-0.5 block text-[11px] text-slate-500">{shortLabel}</span>
      </MetricLink>
    ))}
  </div>
);

const Launcher = ({ links }) => (
  <nav aria-label="Manage" className={`${CARD} grid grid-cols-4 gap-y-1 p-2`}>
    {links.map(({ to, title, chip, icon: Icon }) => (
      <Link
        key={to}
        to={to}
        className={`flex flex-col items-center gap-1.5 rounded-2xl px-0.5 py-2.5 text-center transition active:scale-95 active:bg-slate-50 ${FOCUS}`}
      >
        <span className={`inline-flex h-12 w-12 items-center justify-center rounded-2xl ${chip}`}>
          <Icon size={21} />
        </span>
        <span className="text-[11px] font-medium leading-tight text-slate-700">{title}</span>
      </Link>
    ))}
  </nav>
);

export default function AdminHomeMobile({ firstName, today, metrics, quickLinks, loading, failed, countUp }) {
  const revenue = metrics.find((metric) => metric.key === "revenue");
  const attention = metrics.filter((metric) => metric.hint);
  const totals = metrics.filter((metric) => metric.shortLabel);

  return (
    <div className="space-y-5 sm:hidden">
      <Hero
        firstName={firstName}
        today={today}
        revenue={failed ? null : revenue}
        loading={loading}
        countUp={countUp}
      />

      {!failed && (
        <>
          <section>
            <SectionTitle>Needs attention</SectionTitle>
            <AttentionList items={attention} loading={loading} countUp={countUp} />
          </section>
          <section>
            <SectionTitle>At a glance</SectionTitle>
            <Totals items={totals} loading={loading} countUp={countUp} />
          </section>
        </>
      )}

      {quickLinks.length > 0 && (
        <section>
          <SectionTitle>Manage</SectionTitle>
          <Launcher links={quickLinks} />
        </section>
      )}
    </div>
  );
}
