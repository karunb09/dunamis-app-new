import React, { useCallback, useState } from "react";
import dayjs from "dayjs";
import { FaFilter, FaSearch } from "react-icons/fa";
import { FiDownload, FiRefreshCw, FiX } from "react-icons/fi";
import RowActionsMenu from "../RowActionsMenu";
import BottomSheet from "./BottomSheet";
import ChipGroup from "./ChipGroup";
import SortMenu from "./SortMenu";

const INPUT_CLASS =
  "h-12 w-full min-w-0 rounded-2xl border border-slate-200 bg-white text-base transition focus:border-orange-400 focus:outline-hidden focus:ring-2 focus:ring-orange-100 sm:text-sm";

const rupees = (value) => `₹${Number(value).toLocaleString("en-IN")}`;
const shortDate = (value) => dayjs(value).format("D MMM YYYY");

const RANGE = {
  dates: { from: "From", to: "To", format: shortDate },
  money: { from: "Lowest", to: "Highest", format: rupees },
};

const keysOf = (field) => field.keys || [field.key];
const capitalise = (text) => text.charAt(0).toUpperCase() + text.slice(1);

const tagLabel = (field, filters) => {
  if (field.type === "dates" || field.type === "money") {
    const { format } = RANGE[field.type];
    const [from, to] = field.keys.map((key) => filters[key]);
    const range = from && to ? `${format(from)} – ${format(to)}` : from ? `from ${format(from)}` : `up to ${format(to)}`;
    return `${field.label} ${range}`;
  }
  const value = filters[field.key];
  if (field.type === "number") return field.tag(value);
  const option = field.options.find((item) => (item.value ?? item) === value);
  return capitalise(option?.label ?? value);
};

const FilterField = ({ field, filters, onChange }) => {
  if (field.type === "dates" || field.type === "money") {
    const range = RANGE[field.type];
    return (
      <div role="group" aria-label={field.label}>
        <p className="mb-2 text-sm font-semibold text-slate-900">{field.label}</p>
        <div className="grid grid-cols-2 gap-3">
          {field.keys.map((key, i) => {
            const edge = i === 0 ? range.from : range.to;
            return field.type === "dates" ? (
              <label key={key} className="min-w-0">
                <span className="mb-1 block text-xs text-slate-500">{edge}</span>
                <input
                  type="date"
                  value={filters[key] ?? ""}
                  onChange={(e) => onChange({ [key]: e.target.value })}
                  className={`${INPUT_CLASS} px-3`}
                />
              </label>
            ) : (
              <div key={key} className="relative min-w-0">
                <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm text-slate-400">₹</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min="0"
                  placeholder={edge}
                  aria-label={`${edge} ${field.label.toLowerCase()}`}
                  value={filters[key] ?? ""}
                  onChange={(e) => onChange({ [key]: e.target.value })}
                  className={`${INPUT_CLASS} pl-8 pr-3`}
                />
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (field.type === "number") {
    return (
      <label className="block">
        <span className="mb-2 block text-sm font-semibold text-slate-900">{field.label}</span>
        <input
          type="number"
          inputMode="numeric"
          min="0"
          placeholder="Any"
          value={filters[field.key] ?? ""}
          onChange={(e) => onChange({ [field.key]: e.target.value })}
          className={`${INPUT_CLASS} px-4`}
        />
      </label>
    );
  }

  return (
    <ChipGroup
      label={field.label}
      options={field.options}
      value={filters[field.key] ?? ""}
      onChange={(value) => onChange({ [field.key]: value })}
    />
  );
};

// A page's own buttons (`children`) from sm up. Phones get refresh and export behind one ⋮
// button instead, so the toolbar stays on one line.
export const ToolbarActions = ({ title, count, onRefresh, refreshing, onExport, exporting, children }) => (
  <>
    <div className="sm:hidden">
      <RowActionsMenu
        title={title}
        items={[
          { label: "Refresh", icon: <FiRefreshCw size={16} />, onClick: onRefresh, disabled: refreshing },
          {
            label: exporting ? "Exporting…" : `Export to Excel (${count})`,
            icon: <FiDownload size={16} />,
            onClick: onExport,
            disabled: exporting || !count,
          },
        ]}
        buttonClassName="h-11 w-11 rounded-2xl border border-slate-200 bg-white text-slate-600"
      />
    </div>
    <div className="hidden items-center gap-2 sm:flex">{children}</div>
  </>
);

/*
  Search, sort and filter for a list page. `fields` describes the filters:
  { key, label, options }, { key, label, type: "number", tag }, or
  { keys: [from, to], label, type: "dates" | "money" }.
  `onFiltersChange` gets only the changed keys. `children` are the page's own buttons
  (see `ToolbarActions`).
*/
const ListToolbar = ({
  nouns,
  count,
  search,
  onSearchChange,
  sortOptions,
  sort,
  onSortChange,
  fields,
  filters,
  onFiltersChange,
  children,
}) => {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const [one, many] = nouns;

  const clearField = (field) => onFiltersChange(Object.fromEntries(keysOf(field).map((key) => [key, ""])));
  const resetFilters = () => onFiltersChange(Object.fromEntries(fields.flatMap(keysOf).map((key) => [key, ""])));

  const active = fields.filter((field) => keysOf(field).some((key) => filters[key]));
  const tags = active.map((field) => ({
    key: keysOf(field)[0],
    label: tagLabel(field, filters),
    clear: () => clearField(field),
  }));
  if (search) tags.unshift({ key: "search", label: `“${search}”`, clear: () => onSearchChange("") });

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2 sm:justify-between sm:gap-3">
        <div className="relative min-w-0 flex-1 basis-32 sm:max-w-xs sm:basis-56">
          <FaSearch className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
          <input
            type="text"
            placeholder={`Search ${many}`}
            aria-label={`Search ${many}`}
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            className="h-11 w-full rounded-2xl border border-slate-200 bg-white pl-10 pr-4 text-base transition focus:border-orange-400 focus:outline-hidden focus:ring-2 focus:ring-orange-100 sm:text-sm"
          />
        </div>

        <div className="contents sm:flex sm:flex-wrap sm:items-center sm:gap-2">
          <div className="flex shrink-0 items-center gap-2">
            <SortMenu options={sortOptions} value={sort} onChange={onSortChange} />
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-label={active.length ? `Filter (${active.length} on)` : "Filter"}
              className={`relative inline-flex h-11 w-11 items-center justify-center gap-2 rounded-2xl border text-sm font-medium transition sm:w-auto sm:px-4 ${
                active.length
                  ? "border-orange-300 bg-orange-50 text-orange-700"
                  : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"
              }`}
            >
              <FaFilter size={13} />
              <span className="hidden sm:inline">Filter</span>
              {active.length > 0 && (
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#FF6B35] px-1 text-[10px] font-semibold text-white max-sm:absolute max-sm:-right-1 max-sm:-top-1">
                  {active.length}
                </span>
              )}
            </button>
          </div>
          {children}
        </div>
      </div>

      {tags.length > 0 && (
        <div className="-mt-1 mb-4 flex flex-wrap items-center gap-2">
          {tags.map(({ key, label, clear }) => (
            <button
              key={key}
              type="button"
              onClick={clear}
              aria-label={`Remove ${label}`}
              className="inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-full border border-orange-200 bg-orange-50 pl-3 pr-2.5 text-sm font-medium text-orange-700 transition hover:bg-orange-100"
            >
              <span className="truncate">{label}</span>
              <FiX size={14} className="shrink-0" />
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              resetFilters();
              onSearchChange("");
            }}
            className="min-h-9 px-2 text-sm font-medium text-slate-500 transition hover:text-slate-900"
          >
            Clear all
          </button>
        </div>
      )}

      <BottomSheet
        open={open}
        onClose={close}
        title={`Filter ${many}`}
        footer={
          <>
            <button
              type="button"
              onClick={resetFilters}
              disabled={active.length === 0}
              className="min-h-12 rounded-2xl border border-slate-200 px-5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-40"
            >
              Reset
            </button>
            <button
              type="button"
              onClick={close}
              className="min-h-12 flex-1 rounded-2xl bg-[#FF6B35] px-5 text-sm font-semibold text-white transition hover:bg-[#fd5a1f] active:scale-[0.97]"
            >
              Show {count} {count === 1 ? one : many}
            </button>
          </>
        }
      >
        <div className="space-y-6">
          {fields.map((field) => (
            <FilterField key={keysOf(field)[0]} field={field} filters={filters} onChange={onFiltersChange} />
          ))}
        </div>
      </BottomSheet>
    </>
  );
};

export default ListToolbar;
