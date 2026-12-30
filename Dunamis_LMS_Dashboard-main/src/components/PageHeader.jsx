import React from "react";

// The phone top bar already says where you are, so phones get only the title and the page's button.
const PageHeader = ({ eyebrow, title, description, children }) => (
  <div className="mb-4 flex items-center justify-between gap-3 sm:mb-6 sm:items-start">
    <div className="min-w-0">
      <p className="hidden text-xs font-semibold uppercase tracking-widest text-orange-500 sm:block">{eyebrow}</p>
      <h1 className="text-xl font-bold text-slate-900 sm:mt-1 sm:text-2xl">{title}</h1>
      <p className="mt-0.5 hidden text-sm text-slate-500 sm:block">{description}</p>
    </div>
    {children}
  </div>
);

export const HeaderButton = ({ icon, children, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="inline-flex h-11 shrink-0 items-center gap-2 rounded-2xl bg-[#FF6B35] px-4 text-sm font-semibold text-white transition hover:bg-[#fd5a1f] focus-visible:ring-2 focus-visible:ring-orange-300 active:scale-[0.97]"
  >
    {icon}
    {children}
  </button>
);

export default PageHeader;
