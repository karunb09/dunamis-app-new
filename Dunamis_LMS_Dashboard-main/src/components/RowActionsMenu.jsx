import React, { useCallback, useRef, useState } from "react";
import { FiMoreVertical } from "react-icons/fi";
import MenuPanel, { MenuItem } from "./MenuPanel";

const RowActionsMenu = ({
  items = [],
  title,
  buttonClassName = "h-10 w-10 rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-900 aria-expanded:bg-slate-100 aria-expanded:text-slate-900",
}) => {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef(null);
  const close = useCallback(() => setOpen(false), []);

  if (!items.length) return null;

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen(!open);
        }}
        aria-label={title ? `Actions for ${title}` : "Row actions"}
        aria-haspopup="menu"
        aria-expanded={open}
        className={`inline-flex shrink-0 items-center justify-center transition active:scale-95 ${buttonClassName}`}
      >
        <FiMoreVertical size={18} />
      </button>
      {open && (
        <MenuPanel anchorRef={buttonRef} onClose={close} label="Actions" title={title || "Actions"} titleOnPhoneOnly>
          {items.map((item, i) => (
            <React.Fragment key={i}>
              {item.danger && i > 0 && !items[i - 1].danger && (
                <div role="separator" className="mx-3 my-1.5 h-px bg-slate-100" />
              )}
              <MenuItem
                icon={item.icon}
                label={item.label}
                danger={item.danger}
                disabled={item.disabled}
                onClick={(e) => {
                  buttonRef.current?.focus();
                  close();
                  item.onClick(e);
                }}
              />
            </React.Fragment>
          ))}
        </MenuPanel>
      )}
    </>
  );
};

export default RowActionsMenu;
