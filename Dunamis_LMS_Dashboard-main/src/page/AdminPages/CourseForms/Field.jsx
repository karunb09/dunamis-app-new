import React from "react";

const Field = ({ id, label, required = false, hint, className = "", children }) => (
    <div className={`min-w-0 ${className}`}>
        <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-700">
            {label}
            {required && <span className="text-rose-500"> *</span>}
        </label>
        {children}
        {hint && <p className="mt-1.5 text-xs text-slate-500">{hint}</p>}
    </div>
);

export default Field;
