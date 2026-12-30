import React from "react";
import { FaPlus } from "react-icons/fa";

// The dark header of the library pages: a slim bar on phones, with description and stat tiles from sm up.
const PageHero = ({ eyebrow, title, summary, description, stats, gradient, actionLabel, onAction }) => (
  <div className={`mb-4 overflow-hidden rounded-3xl bg-linear-to-br p-5 text-white shadow-lg sm:mb-6 sm:p-6 ${gradient}`}>
    <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-stretch sm:gap-5 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        <p className="hidden text-xs font-semibold uppercase tracking-[0.28em] text-white/60 sm:block">{eyebrow}</p>
        <h1 className="text-2xl font-semibold sm:mt-3 sm:text-3xl">{title}</h1>
        <p className="mt-0.5 text-xs text-white/75 sm:hidden">{summary}</p>
        <p className="mt-2 hidden max-w-2xl text-sm text-white/75 sm:block">{description}</p>
      </div>
      {actionLabel && (
        <button
          type="button"
          onClick={onAction}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-2xl bg-white px-4 py-3 text-sm font-semibold text-gray-950 transition hover:bg-orange-50 active:scale-[0.97] sm:px-5"
        >
          <FaPlus /> {actionLabel}
        </button>
      )}
    </div>
    <div className="mt-6 hidden grid-cols-2 gap-3 sm:grid lg:grid-cols-4">
      {stats.map((stat) => (
        <div key={stat.label} className="rounded-2xl bg-white/10 p-4 ring-1 ring-white/10">
          <div className="flex items-center justify-between text-white/70">
            <span className="text-xs uppercase tracking-[0.18em]">{stat.label}</span>
            {stat.icon}
          </div>
          <p className="mt-2 text-2xl font-semibold">{stat.value}</p>
        </div>
      ))}
    </div>
  </div>
);

export default PageHero;
