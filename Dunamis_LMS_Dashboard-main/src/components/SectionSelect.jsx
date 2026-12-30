import React, { useCallback, useRef, useState } from "react";
import { FiChevronDown } from "react-icons/fi";
import MenuPanel, { MenuItem } from "./MenuPanel";

// One button naming the open section; tapping it lists them all: { id, label, icon, note }.
const SectionSelect = ({ sections, value, onChange }) => {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef(null);
  const close = useCallback(() => setOpen(false), []);
  const { icon: CurrentIcon, label, note } = sections.find((section) => section.id === value);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen(!open)}
        aria-label={`Section: ${label}`}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex h-14 w-full items-center gap-3 rounded-2xl bg-white px-3 text-left shadow-xs ring-1 ring-slate-200/70 outline-hidden transition active:bg-slate-50 focus-visible:ring-2 focus-visible:ring-orange-300 aria-expanded:ring-2 aria-expanded:ring-orange-300"
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
          <CurrentIcon size={17} />
        </span>
        <span className="min-w-0 flex-1 truncate font-semibold text-slate-900">{label}</span>
        <span className="shrink-0 text-sm text-slate-500">{note}</span>
        <FiChevronDown size={20} className={`shrink-0 text-slate-500 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <MenuPanel anchorRef={buttonRef} onClose={close} title="Go to section" titleOnPhoneOnly matchWidth>
          {sections.map(({ id, label: name, icon: Icon, note: itemNote }) => (
            <MenuItem
              key={id}
              icon={<Icon size={16} />}
              label={name}
              note={itemNote}
              selected={id === value}
              onClick={() => {
                buttonRef.current?.focus();
                close();
                onChange(id);
              }}
            />
          ))}
        </MenuPanel>
      )}
    </>
  );
};

export default SectionSelect;
