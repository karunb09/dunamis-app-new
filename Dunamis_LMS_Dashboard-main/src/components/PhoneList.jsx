import React, { useState } from "react";
import Pagination from "./Pagination";

const ROWS_PER_PAGE = 12;

// The phone version of a list page: paged `PhoneRow`s, hidden from sm up, where the page
// shows its cards or table. Give it a `key` made of the filters so a new search starts on page 1.
const PhoneList = ({ label, items, renderRow, emptyMessage }) => {
  const [page, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(items.length / ROWS_PER_PAGE));
  const currentPage = Math.min(page, totalPages);

  return (
    <div className="sm:hidden">
      {items.length ? (
        <ul aria-label={label} className="space-y-2.5">
          {items.slice((currentPage - 1) * ROWS_PER_PAGE, currentPage * ROWS_PER_PAGE).map(renderRow)}
        </ul>
      ) : (
        <p className="rounded-3xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500">
          {emptyMessage}
        </p>
      )}
      {totalPages > 1 && <Pagination currentPage={currentPage} totalPages={totalPages} onPageChange={setPage} />}
    </div>
  );
};

export default PhoneList;
