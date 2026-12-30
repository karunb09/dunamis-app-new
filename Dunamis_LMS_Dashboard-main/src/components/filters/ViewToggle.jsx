import React from "react";
import { FaList, FaTh } from "react-icons/fa";

const VIEWS = [
  { id: "cards", label: "Card view", icon: FaTh },
  { id: "list", label: "List view", icon: FaList },
];

const ViewToggle = ({ view, onChange }) => (
  <div className="flex h-11 items-center gap-1 rounded-2xl border border-slate-200 bg-white p-1">
    {VIEWS.map(({ id, label, icon: Icon }) => (
      <button
        key={id}
        type="button"
        onClick={() => onChange(id)}
        title={label}
        aria-label={label}
        aria-pressed={view === id}
        className={`inline-flex h-full w-9 items-center justify-center rounded-xl transition ${
          view === id ? "bg-slate-900 text-white" : "text-slate-500 hover:bg-slate-50 hover:text-slate-900"
        }`}
      >
        <Icon size={14} />
      </button>
    ))}
  </div>
);

export default ViewToggle;
