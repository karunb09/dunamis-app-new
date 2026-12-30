import React from "react";
import { FaArrowRight } from "react-icons/fa";
import PersonAvatar from "./PersonAvatar";
import RowActionsMenu from "../RowActionsMenu";

const PersonCard = ({
    avatarSrc,
    avatarFallback = "/profile-photo.png",
    name,
    subtitle,
    statusBadge,
    meta = [],
    children,
    onView,
    primaryLabel = "View Details",
    menuItems = [],
    selected = false,
    onSelect,
}) => {
    const hasFooter = onView || menuItems.length > 0;

    return (
        <div
            onClick={onView || undefined}
            className={`group/card flex flex-col rounded-2xl border bg-white shadow-[0_4px_16px_-8px_rgba(15,23,42,0.10)] transition duration-300 ease-out-expo hover:-translate-y-0.5 hover:shadow-[0_18px_40px_-14px_rgba(15,23,42,0.22)] motion-reduce:hover:translate-y-0 sm:rounded-[24px] ${
                selected ? "border-orange-300 ring-1 ring-orange-200" : "border-slate-200"
            } ${onView ? "cursor-pointer" : ""}`}
        >
            {/* Header */}
            <div className="flex items-start gap-3 p-3.5 pb-2.5 sm:p-5 sm:pb-3">
                {onSelect && (
                    <input
                        type="checkbox"
                        checked={selected}
                        onChange={onSelect}
                        onClick={(e) => e.stopPropagation()}
                        className="mt-1 h-4 w-4 shrink-0 cursor-pointer rounded-sm border-slate-200 accent-orange-500 focus:ring-orange-300"
                    />
                )}
                <div className="shrink-0">
                    {avatarSrc ? (
                        <img
                            src={avatarSrc}
                            alt={name}
                            loading="lazy"
                            decoding="async"
                            className="h-11 w-11 rounded-2xl object-cover object-top transition-transform duration-500 ease-out-expo group-hover/card:scale-105"
                            onError={(e) => {
                                e.target.onerror = null;
                                e.target.src = avatarFallback;
                            }}
                        />
                    ) : (
                        <PersonAvatar
                            name={name}
                            className="h-11 w-11 rounded-2xl text-sm transition-transform duration-500 ease-out-expo group-hover/card:scale-105"
                        />
                    )}
                </div>
                <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-900">{name || "—"}</p>
                    {subtitle && (
                        <p className="mt-0.5 truncate text-xs text-slate-500" title={subtitle}>
                            {subtitle}
                        </p>
                    )}
                </div>
                {statusBadge && (
                    <span
                        className={`ml-1 shrink-0 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${
                            statusBadge.className || "bg-slate-100 text-slate-600"
                        }`}
                    >
                        {statusBadge.dot && (
                            <span className={`h-1.5 w-1.5 rounded-full ${statusBadge.dotClass || "bg-current"}`} />
                        )}
                        {statusBadge.label}
                    </span>
                )}
            </div>

            {/* Meta grid */}
            {meta.length > 0 && (
                <div className="mx-3.5 grid grid-cols-2 gap-x-4 gap-y-2 rounded-2xl bg-slate-50/70 px-3.5 py-2.5 sm:mx-5 sm:gap-y-2.5 sm:px-4 sm:py-3">
                    {meta.map((item, i) => (
                        <div key={i} className="min-w-0">
                            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                                {item.label}
                            </p>
                            <div
                                className="mt-0.5 truncate text-xs font-medium text-slate-700"
                                title={typeof item.value === "string" ? item.value : undefined}
                            >
                                {item.render ? item.render(item.value) : (item.value ?? "—")}
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Custom children */}
            {children && <div className="px-3.5 pt-2.5 sm:px-5 sm:pt-3">{children}</div>}

            {/* Footer */}
            {hasFooter && (
                <div className="mt-auto flex items-center gap-2 p-3.5 pt-3 sm:p-5 sm:pt-4">
                    {onView && (
                        <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); onView(); }}
                            className="group/btn inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[#FF6B35] px-4 py-2.5 text-sm font-semibold text-white shadow-xs shadow-orange-500/20 transition duration-300 hover:bg-[#fd5a1f] hover:shadow-md hover:shadow-orange-500/30 active:scale-[0.97]"
                        >
                            {primaryLabel}
                            <FaArrowRight className="text-[10px] transition-transform duration-300 ease-out-expo group-hover/btn:translate-x-1" />
                        </button>
                    )}
                    {menuItems.length > 0 && (
                        <RowActionsMenu
                            items={menuItems}
                            title={name}
                            buttonClassName="h-11 w-11 rounded-2xl border border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
                        />
                    )}
                </div>
            )}
        </div>
    );
};

export default PersonCard;
