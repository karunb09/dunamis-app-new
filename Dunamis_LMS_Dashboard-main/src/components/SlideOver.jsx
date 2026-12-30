import React, { useEffect } from "react";
import { FiX } from "react-icons/fi";

const SlideOver = ({ open, onClose, children, footer }) => {
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    if (open) {
      document.addEventListener("keydown", onKey);
      document.body.style.overflow = "hidden";
    }
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  return (
    <div
      aria-hidden={!open}
      inert={!open}
      className={`fixed inset-0 z-50 flex justify-end transition-opacity duration-300 ${
        open ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
      }`}
    >
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-xs"
        onClick={onClose}
      />
      <div
        className={`relative flex h-full w-full max-w-[480px] flex-col bg-white shadow-2xl transition-transform duration-500 ease-drawer ${
          open ? "translate-x-0" : "translate-x-full"
        }`}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-3 top-3 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-slate-600 transition duration-300 hover:rotate-90 hover:bg-white hover:text-slate-900"
          aria-label="Close"
        >
          <FiX size={18} />
        </button>
        <div
          className={`flex-1 overflow-y-auto ${open ? "motion-safe:animate-fade-in-up" : ""}`}
          style={{ animationDelay: "120ms" }}
        >
          {children}
        </div>
        {footer && (
          <div className="shrink-0 border-t border-slate-100 px-6 py-4">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};

export default SlideOver;
