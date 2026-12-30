import React from "react";

const Switch = ({ checked, onChange, label, disabled = false }) => (
    <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={onChange}
        className="group inline-flex h-11 shrink-0 items-center px-1 disabled:cursor-not-allowed disabled:opacity-50"
    >
        <span
            className={`flex h-6 w-11 items-center rounded-full p-0.5 transition-colors group-focus-visible:ring-2 group-focus-visible:ring-orange-300 ${
                checked ? "bg-[#FF6B35]" : "bg-slate-300"
            }`}
        >
            <span
                className={`h-5 w-5 rounded-full bg-white shadow-xs transition-transform duration-200 ${
                    checked ? "translate-x-5" : ""
                }`}
            />
        </span>
    </button>
);

export default Switch;
