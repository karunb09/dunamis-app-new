import React from "react";

const CHIP_LIMIT = 10;

// `required` leaves out the "All" choice, for picking a value rather than filtering by one.
const ChipGroup = ({ label, options, value, onChange, required = false }) => {
  const choices = [
    ...(required ? [] : [{ value: "", label: "All" }]),
    ...options.map((option) => (typeof option === "string" ? { value: option, label: option } : option)),
  ];

  // A long list would be a wall of chips; the phone's own picker handles it better.
  if (options.length > CHIP_LIMIT) {
    return (
      <label className="block">
        <span className="mb-2 block text-sm font-semibold text-slate-900">{label}</span>
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`h-12 w-full rounded-2xl border px-4 text-base transition focus:border-orange-400 focus:outline-hidden focus:ring-2 focus:ring-orange-100 sm:text-sm ${
            value ? "border-orange-300 bg-orange-50 text-orange-700" : "border-slate-200 bg-white text-slate-600"
          }`}
        >
          {choices.map((choice) => (
            <option key={choice.value} value={choice.value}>{choice.label}</option>
          ))}
        </select>
      </label>
    );
  }

  return (
    <div role="group" aria-label={label}>
      <p className="mb-2 text-sm font-semibold text-slate-900">{label}</p>
      <div className="flex flex-wrap gap-2">
        {choices.map((choice) => {
          const selected = value === choice.value;
          return (
            <button
              key={choice.value}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(choice.value)}
              className={`min-h-10 rounded-full border px-4 py-2 text-left text-sm font-medium transition active:scale-[0.97] ${
                selected
                  ? "border-[#FF6B35] bg-[#FF6B35] text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"
              }`}
            >
              <span className="inline-block first-letter:uppercase">{choice.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default ChipGroup;
