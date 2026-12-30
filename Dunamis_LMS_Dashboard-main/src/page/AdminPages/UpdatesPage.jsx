import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { FiPlus } from "react-icons/fi";
import dayjs from "dayjs";
import { getAllNotices, invalidateNotices } from "../../redux/AdminNotice/AdminNoticeSlice";
import PageHeader, { HeaderButton } from "../../components/PageHeader";
import RefreshButton from "../../components/RefreshButton";
import ListToolbar from "../../components/filters/ListToolbar";
import { resolveImageUrl } from "../../utils/resolveImageUrl";
import usePersistedState from "../../hooks/usePersistedState";
import { sessionStateKey } from "../../utils/authSession";

const SORT_OPTIONS = [
  { value: "date-desc", label: "Newest first" },
  { value: "date-asc", label: "Oldest first" },
  { value: "subject-asc", label: "Subject A–Z" },
  { value: "subject-desc", label: "Subject Z–A" },
  { value: "creator-asc", label: "Creator A–Z" },
  { value: "creator-desc", label: "Creator Z–A" },
];

const ITEMS_PER_PAGE = 12;

export default function UpdatesPage() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { notices, listLoading: loading, error } = useSelector((state) => state.notice);

  const [search, setSearch] = usePersistedState(sessionStateKey("updatesSearch"), "");
  const [sortOption, setSortOption] = usePersistedState(sessionStateKey("updatesSort"), "date-desc");
  const [filters, setFilters] = usePersistedState(sessionStateKey("updatesFilters"), { status: "", sentTo: "", dateFrom: "", dateTo: "" });
  const [page, setPage] = useState(1);

  useEffect(() => { dispatch(getAllNotices()); }, [dispatch]);

  const handleRefresh = () => {
    dispatch(invalidateNotices());
    dispatch(getAllNotices());
  };

  const activeFilterCount = Object.values(filters).filter(Boolean).length;

  const formatted = (notices || []).map((n) => ({
    id: n._id,
    date: dayjs(n.createdAt).format("DD MMM YYYY, hh:mm A"),
    dateRaw: n.createdAt,
    creator: `${n.creator?.name?.firstName || ""} ${n.creator?.name?.lastName || ""}`.trim() || "Admin",
    avatar: resolveImageUrl(n.creator?.image, "/profile-photo.png"),
    subject: n.title || "—",
    message: n.message || "",
    sentTo: n.targetUsers || "",
    status: n.status || "draft",
    sentAt: n.sentAt ? dayjs(n.sentAt).format("DD MMM YYYY") : null,
  }));

  let filtered = formatted.filter((u) =>
    [u.subject, u.creator, u.message, u.sentTo].join(" ").toLowerCase().includes(search.toLowerCase())
  );
  if (filters.status) filtered = filtered.filter((u) => u.status?.toLowerCase() === filters.status.toLowerCase());
  if (filters.sentTo) filtered = filtered.filter((u) => u.sentTo?.toLowerCase() === filters.sentTo.toLowerCase());
  if (filters.dateFrom) filtered = filtered.filter((u) => new Date(u.dateRaw) >= new Date(filters.dateFrom));
  if (filters.dateTo) filtered = filtered.filter((u) => new Date(u.dateRaw) <= new Date(`${filters.dateTo}T23:59:59`));

  const sorted = [...filtered].sort((a, b) => {
    switch (sortOption) {
      case "date-asc": return new Date(a.dateRaw) - new Date(b.dateRaw);
      case "date-desc": return new Date(b.dateRaw) - new Date(a.dateRaw);
      case "subject-asc": return a.subject.localeCompare(b.subject);
      case "subject-desc": return b.subject.localeCompare(a.subject);
      case "creator-asc": return a.creator.localeCompare(b.creator);
      case "creator-desc": return b.creator.localeCompare(a.creator);
      default: return 0;
    }
  });

  const totalPages = Math.max(1, Math.ceil(sorted.length / ITEMS_PER_PAGE));
  const paginated = sorted.slice((page - 1) * ITEMS_PER_PAGE, page * ITEMS_PER_PAGE);

  const uniqueStatuses = [...new Set((notices || []).map((n) => n.status).filter(Boolean))];
  const uniqueSentTo = [...new Set((notices || []).map((n) => n.targetUsers).filter(Boolean))];

  return (
    <div className="min-h-screen sm:bg-white sm:p-6">
      <PageHeader
        eyebrow="Announcements"
        title="Updates"
        description="Broadcast notices and updates to students, instructors, or all users."
      >
        <HeaderButton icon={<FiPlus />} onClick={() => navigate("/admin/updates/create-updates")}>
          Create Update
        </HeaderButton>
      </PageHeader>

      <ListToolbar
        nouns={["update", "updates"]}
        count={sorted.length}
        search={search}
        onSearchChange={(value) => { setSearch(value); setPage(1); }}
        sortOptions={SORT_OPTIONS}
        sort={sortOption}
        onSortChange={(value) => { setSortOption(value); setPage(1); }}
        fields={[
          { key: "status", label: "Status", options: uniqueStatuses },
          { key: "sentTo", label: "Sent to", options: uniqueSentTo },
          { keys: ["dateFrom", "dateTo"], label: "Created", type: "dates" },
        ]}
        filters={filters}
        onFiltersChange={(changed) => { setFilters((prev) => ({ ...prev, ...changed })); setPage(1); }}
      >
        <RefreshButton onRefresh={handleRefresh} busy={loading} />
      </ListToolbar>

      {loading && !formatted.length ? (
        <div className="rounded-[24px] border border-dashed border-slate-200 bg-slate-50 py-20 text-center text-sm text-slate-500">
          Loading updates…
        </div>
      ) : error ? (
        <div className="rounded-[24px] border border-rose-200 bg-rose-50 py-20 text-center text-sm text-rose-600">
          Failed to load updates. Please refresh.
        </div>
      ) : paginated.length === 0 ? (
        <div className="rounded-[24px] border border-dashed border-slate-200 bg-slate-50 py-20 text-center">
          <p className="text-sm font-medium text-slate-700">No updates found</p>
          <p className="mt-1 text-sm text-slate-400">
            {search || activeFilterCount > 0 ? "Try clearing your search or filters." : "Create your first update."}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {paginated.map((u) => (
            <article
              key={u.id}
              className="rounded-[24px] border border-slate-200 bg-white p-4 transition hover:shadow-xs"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex min-w-0 gap-3">
                  <img
                    src={u.avatar}
                    alt={u.creator}
                    className="h-10 w-10 shrink-0 rounded-full border border-slate-200 object-cover object-top"
                    onError={(e) => { e.target.src = "/profile-photo.png"; }}
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-900">{u.subject}</span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium capitalize ring-1 ${
                          u.status?.toLowerCase() === "sent"
                            ? "bg-emerald-50 text-emerald-700 ring-emerald-100"
                            : "bg-slate-100 text-slate-600 ring-slate-200"
                        }`}
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-current" />
                        {u.status}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-sm text-slate-500">{u.creator}</p>
                    {u.message && (
                      <p className="mt-2 line-clamp-2 text-sm leading-6 text-slate-600">{u.message}</p>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 flex-col items-start gap-1.5 text-xs text-slate-500 sm:items-end">
                  <span>{u.date}</span>
                  {u.sentTo && (
                    <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-medium text-slate-600">
                      {u.sentTo}
                    </span>
                  )}
                  {u.sentAt && <span className="text-slate-400">Sent {u.sentAt}</span>}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="mt-6 flex items-center justify-center gap-2">
          <button
            disabled={page === 1}
            onClick={() => setPage((p) => p - 1)}
            className="rounded-full border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
          >
            Previous
          </button>
          <span className="text-sm text-slate-500">{page} / {totalPages}</span>
          <button
            disabled={page === totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="rounded-full border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}

    </div>
  );
}
