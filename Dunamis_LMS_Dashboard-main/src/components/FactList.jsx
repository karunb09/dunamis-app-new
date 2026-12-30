import React from "react";

// Label on the left, value on the right; facts without a value are left out.
const FactList = ({ facts, className = "" }) => (
  <dl className={`divide-y divide-slate-100 text-sm ${className}`}>
    {facts
      .filter((fact) => fact.value)
      .map((fact) => (
        <div key={fact.label} className="flex items-start justify-between gap-4 py-2.5 first:pt-0">
          <dt className="shrink-0 text-slate-500">{fact.label}</dt>
          <dd className={`min-w-0 text-right font-semibold text-slate-900 wrap-anywhere ${fact.className || ""}`}>{fact.value}</dd>
        </div>
      ))}
  </dl>
);

export default FactList;
