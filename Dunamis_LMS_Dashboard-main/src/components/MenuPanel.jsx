import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FiCheck } from "react-icons/fi";

const GAP = 6;
const EDGE = 8;

export const MenuItem = ({ icon, label, note, danger = false, selected, disabled = false, onClick }) => (
  <button
    type="button"
    role={selected === undefined ? "menuitem" : "menuitemradio"}
    aria-checked={selected}
    disabled={disabled}
    onClick={onClick}
    className={`flex min-h-13 w-full items-center gap-3 rounded-2xl px-3 text-left text-base font-medium outline-hidden transition disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-10 sm:gap-2.5 sm:rounded-xl sm:text-sm ${
      danger
        ? "text-rose-600 hover:bg-rose-50 focus-visible:bg-rose-50"
        : selected
          ? "bg-orange-50 text-orange-700"
          : "text-slate-700 hover:bg-slate-50 focus-visible:bg-slate-100"
    }`}
  >
    {icon && (
      <span
        className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl sm:h-5 sm:w-5 sm:bg-transparent ${
          danger ? "bg-rose-50" : "bg-slate-100 text-slate-500"
        }`}
      >
        {icon}
      </span>
    )}
    <span className="min-w-0 flex-1">{label}</span>
    {note !== undefined && <span className="shrink-0 text-xs font-medium text-slate-400">{note}</span>}
    {selected && <FiCheck size={18} className="shrink-0" />}
  </button>
);

// A sheet from the bottom on phones, a popover beside its button from sm up. It renders in
// <body>, so the overflow of the card or table holding the button can't cut it off.
const MenuPanel = ({ anchorRef, onClose, label, title, titleOnPhoneOnly = false, matchWidth = false, children }) => {
  const panelRef = useRef(null);
  const [position, setPosition] = useState({});

  useLayoutEffect(() => {
    const place = () => {
      const button = anchorRef.current?.getBoundingClientRect();
      if (!button) return;
      const { clientWidth, clientHeight } = document.documentElement;
      const { offsetWidth, scrollHeight } = panelRef.current;
      const below = clientHeight - button.bottom - GAP - EDGE;
      const above = button.top - GAP - EDGE;
      const openUp = scrollHeight > below && above > below;
      setPosition({
        "--menu-right": `${Math.max(EDGE, Math.min(clientWidth - button.right, clientWidth - offsetWidth - EDGE))}px`,
        "--menu-top": openUp ? "auto" : `${button.bottom + GAP}px`,
        "--menu-bottom": openUp ? `${clientHeight - button.top + GAP}px` : "auto",
        "--menu-height": `${openUp ? above : below}px`,
        ...(matchWidth && { "--menu-width": `${button.width}px` }),
      });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [anchorRef, matchWidth]);

  useEffect(() => {
    const panel = panelRef.current;
    const first = panel.querySelector('[aria-checked="true"]') || panel.querySelector('[role^="menuitem"]:enabled');
    first?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape" || e.key === "Tab") {
        e.preventDefault();
        anchorRef.current?.focus();
        onClose();
        return;
      }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      const items = [...panelRef.current.querySelectorAll('[role^="menuitem"]:enabled')];
      const step = e.key === "ArrowDown" ? 1 : -1;
      items[(items.indexOf(document.activeElement) + step + items.length) % items.length]?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [anchorRef, onClose]);

  return createPortal(
    // React events bubble through portals: without this a click here would also open the card behind.
    <div onClick={(e) => e.stopPropagation()}>
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 z-[60] touch-none max-sm:bg-black/40 max-sm:backdrop-blur-xs motion-safe:max-sm:animate-fade-in"
      />
      <div
        ref={panelRef}
        style={position}
        className="fixed z-[60] overflow-y-auto overscroll-contain bg-white p-2 shadow-2xl max-sm:inset-x-0 max-sm:bottom-0 max-sm:max-h-[80dvh] max-sm:rounded-t-3xl max-sm:pb-[max(1.25rem,env(safe-area-inset-bottom))] motion-safe:max-sm:animate-sheet-up sm:bottom-(--menu-bottom) sm:right-(--menu-right) sm:top-(--menu-top) sm:max-h-(--menu-height) sm:w-[var(--menu-width,14rem)] sm:rounded-2xl sm:p-1.5 sm:shadow-xl sm:ring-1 sm:ring-slate-200/70 motion-safe:sm:animate-pop-in"
      >
        <span aria-hidden="true" className="mx-auto mb-1 mt-0.5 block h-1 w-10 rounded-full bg-slate-200 sm:hidden" />
        {title && (
          <p
            className={`truncate px-3 py-2 text-lg font-bold text-slate-900 sm:text-xs sm:font-semibold sm:uppercase sm:tracking-widest sm:text-slate-400 ${
              titleOnPhoneOnly ? "sm:hidden" : ""
            }`}
          >
            {title}
          </p>
        )}
        <div role="menu" aria-label={label || title}>
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
};

export default MenuPanel;
