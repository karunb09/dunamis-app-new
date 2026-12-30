import React from "react";
import { FaArrowLeft, FaArrowRight } from "react-icons/fa";

const Pagination = ({ currentPage, totalPages, onPageChange }) => {
    const generatePages = () => {
        const pages = [];

        if (totalPages <= 6) {
            for (let i = 1; i <= totalPages; i++) pages.push(i);
        } else {
            if (currentPage <= 3) {
                pages.push(1, 2, 3, "...", totalPages - 1, totalPages);
            } else if (currentPage >= totalPages - 2) {
                pages.push(1, 2, "...", totalPages - 2, totalPages - 1, totalPages);
            } else {
                pages.push(
                    1,
                    "...",
                    currentPage - 1,
                    currentPage,
                    currentPage + 1,
                    "...",
                    totalPages
                );
            }
        }
        return pages;
    };

    const goToPage = (page) => {
        if (page < 1 || page > totalPages || page === currentPage) return;
        onPageChange(page);
    };

    return (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2 sm:flex-nowrap sm:gap-3">
            <button
                onClick={() => goToPage(currentPage - 1)}
                disabled={currentPage === 1}
                className="inline-flex h-11 w-9 items-center justify-center gap-2 rounded-full border border-slate-200 bg-white text-sm sm:h-auto sm:w-auto sm:px-4 sm:py-2 font-medium text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
            >
                <FaArrowLeft />
                <span className="sr-only sm:not-sr-only">Previous</span>
            </button>

            <div className="flex items-center gap-1 rounded-full border border-slate-200 bg-white p-1 shadow-xs sm:gap-2 sm:p-2">
                {generatePages().map((page, idx) =>
                    page === "..." ? (
                        <span
                            key={idx}
                            className="text-sm font-medium text-slate-400 sm:px-2"
                        >
                            ...
                        </span>
                    ) : (
                        <button
                            key={idx}
                            onClick={() => goToPage(page)}
                            className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold transition duration-300 active:scale-90 sm:h-9 sm:w-9 ${
                                page === currentPage
                                    ? "bg-[#FF6B35] text-white shadow-md shadow-orange-500/30"
                                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                            }`}
                        >
                            {page}
                        </button>
                    )
                )}
            </div>

            <button
                onClick={() => goToPage(currentPage + 1)}
                disabled={currentPage === totalPages}
                className="inline-flex h-11 w-9 items-center justify-center gap-2 rounded-full border border-slate-200 bg-white text-sm sm:h-auto sm:w-auto sm:px-4 sm:py-2 font-medium text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
            >
                <span className="sr-only sm:not-sr-only">Next</span>
                <FaArrowRight />
            </button>

            <span className="w-full text-center text-xs font-medium uppercase tracking-[0.18em] text-slate-400 sm:w-auto">
                Page {currentPage} of {totalPages}
            </span>
        </div>
    );
};

export default Pagination;
