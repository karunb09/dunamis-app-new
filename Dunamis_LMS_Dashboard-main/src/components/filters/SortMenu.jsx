import React, { useCallback, useRef, useState } from "react";
import { FaSortAmountDown } from "react-icons/fa";
import MenuPanel, { MenuItem } from "../MenuPanel";

// The first option is the default order; any other one lights the button up.
const SortMenu = ({ options, value, onChange }) => {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef(null);
  const close = useCallback(() => setOpen(false), []);
  const current = options.find((option) => option.value === value) || options[0];
  const changed = current !== options[0];

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen(!open)}
        aria-label={`Sort: ${current.label}`}
        aria-haspopup="menu"
        aria-expanded={open}
        className={`inline-flex h-11 w-11 items-center justify-center gap-2 rounded-2xl border text-sm font-medium transition sm:w-auto sm:px-4 ${
          changed
            ? "border-orange-300 bg-orange-50 text-orange-700"
            : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"
        }`}
      >
        <FaSortAmountDown size={14} />
        <span className="hidden sm:inline">{current.label}</span>
      </button>

      {open && (
        <MenuPanel anchorRef={buttonRef} onClose={close} title="Sort by">
          {options.map((option) => (
            <MenuItem
              key={option.value}
              label={option.label}
              selected={option === current}
              onClick={() => {
                buttonRef.current?.focus();
                close();
                onChange(option.value);
              }}
            />
          ))}
        </MenuPanel>
      )}
    </>
  );
};

export default SortMenu;
