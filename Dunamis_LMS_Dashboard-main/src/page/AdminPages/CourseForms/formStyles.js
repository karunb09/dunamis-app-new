export const inputClass =
    "w-full rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-base text-slate-900 outline-hidden transition placeholder:text-slate-400 focus:border-orange-400 focus:ring-2 focus:ring-orange-100 disabled:bg-slate-50 disabled:text-slate-500 sm:text-sm";

export const selectStyles = {
    control: (base, { isFocused, isDisabled }) => ({
        ...base,
        minHeight: 46,
        borderRadius: 16,
        backgroundColor: isDisabled ? "#f8fafc" : "#ffffff",
        borderColor: isFocused ? "#fb923c" : "#e2e8f0",
        boxShadow: isFocused ? "0 0 0 2px #ffedd5" : "none",
        "&:hover": { borderColor: isFocused ? "#fb923c" : "#cbd5e1" },
    }),
    valueContainer: (base) => ({ ...base, padding: "4px 12px" }),
    placeholder: (base) => ({ ...base, color: "#94a3b8" }),
    indicatorSeparator: () => ({ display: "none" }),
    // Above the form's sticky footer.
    menu: (base) => ({ ...base, zIndex: 30, borderRadius: 16, overflow: "hidden" }),
    groupHeading: (base) => ({ ...base, color: "#0f172a", fontWeight: 600, textTransform: "none", fontSize: 13 }),
    option: (base, { data, isFocused, isSelected }) => ({
        ...base,
        padding: "10px 14px",
        backgroundColor: isSelected ? "#ffedd5" : isFocused ? "#fff7ed" : "#ffffff",
        color: "#0f172a",
        fontWeight: data.optionType && data.optionType !== "branch" ? 600 : 400,
        "&:active": { backgroundColor: "#ffedd5" },
    }),
    multiValue: (base) => ({ ...base, borderRadius: 999, backgroundColor: "#fff7ed", overflow: "hidden" }),
    multiValueLabel: (base) => ({ ...base, color: "#c2410c", fontWeight: 500, padding: "4px 4px 4px 10px" }),
    multiValueRemove: (base) => ({
        ...base,
        padding: "0 8px",
        color: "#fb923c",
        "&:hover": { backgroundColor: "#ffedd5", color: "#c2410c" },
    }),
};
