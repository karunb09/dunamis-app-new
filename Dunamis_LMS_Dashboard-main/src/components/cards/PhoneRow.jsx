import React from "react";
import { Link } from "react-router-dom";
import RowActionsMenu from "../RowActionsMenu";

// One compact list row for phones: picture, title, a line under it, then `children` as the details.
// Pass `to` when the row opens a page, `onClick` when it opens a panel.
const PhoneRow = ({ to, state, onClick, media, title, subtitle, menuItems = [], children }) => {
  const besideMenu = menuItems.length > 0 ? "mr-9" : "";
  // The title's ::after covers the row, so the whole row is the tap target.
  const titleClass = `line-clamp-2 text-left text-sm font-semibold leading-5 text-slate-900 outline-hidden after:absolute after:inset-0 after:rounded-3xl focus-visible:after:ring-2 focus-visible:after:ring-orange-300 ${besideMenu}`;

  return (
    <li className="relative flex items-center gap-3 rounded-3xl bg-white p-3 shadow-xs ring-1 ring-slate-200/70 transition active:bg-slate-50">
      {media}
      <div className="min-w-0 flex-1">
        {to ? (
          <Link to={to} state={state} className={titleClass}>
            {title}
          </Link>
        ) : (
          <button type="button" onClick={onClick} className={titleClass}>
            {title}
          </button>
        )}
        <p className={`mt-0.5 truncate text-xs capitalize text-slate-500 ${besideMenu}`}>{subtitle}</p>
        <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">{children}</div>
      </div>
      <div className="absolute right-2 top-1.5">
        <RowActionsMenu items={menuItems} title={title} />
      </div>
    </li>
  );
};

export default PhoneRow;
