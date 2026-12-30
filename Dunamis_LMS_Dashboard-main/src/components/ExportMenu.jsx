import React, { useCallback, useRef, useState } from "react";
import { FiCheckSquare, FiChevronDown, FiDownload, FiList } from "react-icons/fi";
import MenuPanel, { MenuItem } from "./MenuPanel";

const ExportMenu = ({
    onExportAll,
    onExportSelected,
    totalCount = 0,
    selectedCount = 0,
    exporting = false,
}) => {
    const [open, setOpen] = useState(false);
    const buttonRef = useRef(null);
    const close = useCallback(() => setOpen(false), []);

    const run = (fn) => {
        close();
        fn();
    };

    return (
        <>
            <button
                ref={buttonRef}
                type="button"
                onClick={() => setOpen(!open)}
                disabled={exporting || totalCount === 0}
                aria-haspopup="menu"
                aria-expanded={open}
                className="inline-flex h-11 items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
                <FiDownload size={15} />
                {exporting ? "Exporting…" : "Export"}
                <FiChevronDown
                    size={14}
                    className={`transition-transform ${open ? "rotate-180" : ""}`}
                />
            </button>
            {open && (
                <MenuPanel anchorRef={buttonRef} onClose={close} title="Export to Excel">
                    <MenuItem
                        icon={<FiList size={16} />}
                        label="All filtered"
                        note={totalCount}
                        onClick={() => run(onExportAll)}
                    />
                    <MenuItem
                        icon={<FiCheckSquare size={16} />}
                        label="Selected"
                        note={selectedCount}
                        disabled={selectedCount === 0}
                        onClick={() => run(onExportSelected)}
                    />
                </MenuPanel>
            )}
        </>
    );
};

export default ExportMenu;
