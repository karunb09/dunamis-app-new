import React, { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { toast } from "react-hot-toast";
import dayjs from "dayjs";
import Swal from "sweetalert2";
import { FiCheck, FiCheckCircle, FiClock, FiInbox, FiX } from "react-icons/fi";
import {
  fetchAllRequests,
  invalidateAllRequests,
  updateCourseItemStatus,
} from "../../../redux/courseRequests/courseRequestSlice";
import IconTabBar from "../../../components/IconTabBar";
import PageHero from "../../../components/PageHero";
import PageTabBar from "../../../components/PageTabBar";
import Pagination from "../../../components/Pagination";
import RefreshButton from "../../../components/RefreshButton";
import SlideOver from "../../../components/SlideOver";
import PersonCard from "../../../components/cards/PersonCard";
import PhoneRow from "../../../components/cards/PhoneRow";
import ListToolbar from "../../../components/filters/ListToolbar";
import { resolveImageUrl, DEFAULT_AVATAR } from "../../../utils/resolveImageUrl";
import { getStoredToken, sessionStateKey } from "../../../utils/authSession";
import { formatShortDate } from "../../../utils/shortDate";
import usePersistedState from "../../../hooks/usePersistedState";

const BASE_URL = import.meta.env.VITE_BASE_URL;

const STATUS = {
  pending: { label: "Pending", className: "bg-amber-50 text-amber-700 ring-1 ring-amber-200" },
  approved: { label: "Approved", className: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200" },
  rejected: { label: "Rejected", className: "bg-rose-50 text-rose-700 ring-1 ring-rose-200" },
  mixed: { label: "Partly approved", className: "bg-sky-50 text-sky-700 ring-1 ring-sky-200" },
};
const TYPE_LABELS = { single: "Single", multiple: "Multiple" };
const SORT_OPTIONS = [
  { value: "date-desc", label: "Newest first" },
  { value: "date-asc", label: "Oldest first" },
  { value: "name-asc", label: "Name A-Z" },
  { value: "name-desc", label: "Name Z-A" },
];
const NO_FILTERS = { decision: "", category: "", type: "", dateFrom: "", dateTo: "" };
const PAGE_SIZE = 12;

const formatDate = (date) => dayjs(date).format("D MMM YYYY");
const courseCount = (req) => `${req.courses.length} ${req.courses.length === 1 ? "course" : "courses"}`;
const categoriesOf = (req) => [...new Set(req.courses.map((c) => c.category?.name).filter(Boolean))];
const avatarOf = (req) =>
  resolveImageUrl(req.instructor?.teacherDetail?.profilePicture || req.instructor?.userId?.image, DEFAULT_AVATAR);

const StatusBadge = ({ status }) => (
  <span className={`inline-flex shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${STATUS[status]?.className || ""}`}>
    {STATUS[status]?.label || status}
  </span>
);

const getInstructorName = (req) => {
  const detail = req.instructor?.teacherDetail?.name;
  if (detail) return `${detail.firstName || ""} ${detail.lastName || ""}`.trim();
  const user = req.instructor?.userId?.name;
  if (user) return `${user.firstName || ""} ${user.lastName || ""}`.trim();
  return "Instructor";
};

const CourseRequestsPage = () => {
  const dispatch = useDispatch();
  const { allRequests, allRequestsLoading, allRequestsStatus, error } = useSelector((state) => state.courseRequests);

  const [activeTab, setActiveTab] = usePersistedState(sessionStateKey("courseRequestsView"), "pending");
  const [searchTerm, setSearchTerm] = usePersistedState(sessionStateKey("courseRequestsSearch"), "");
  const [sortOption, setSortOption] = usePersistedState(sessionStateKey("courseRequestsSort"), "date-desc");
  const [filters, setFilters] = usePersistedState(sessionStateKey("courseRequestsFilters"), NO_FILTERS);
  const [page, setPage] = useState(1);
  const [slideOver, setSlideOver] = useState({ open: false, request: null });
  const [itemActioning, setItemActioning] = useState(null);

  const fetchCoursesForCategory = async (categoryId) => {
    try {
      const res = await fetch(`${BASE_URL}/course/manage`, {
        headers: { Authorization: `Bearer ${getStoredToken()}` },
        credentials: "include",
      });
      const data = await res.json();
      const list = data.data || data.courses || [];
      return list.filter((c) => {
        const catId = c.category?._id || c.category;
        return catId?.toString() === categoryId?.toString();
      });
    } catch {
      return [];
    }
  };

  const handleApproveItem = async (requestId, itemIndex, categoryId) => {
    const options = await fetchCoursesForCategory(categoryId);
    if (options.length === 0) {
      toast.error("No courses found for this category. Create one first.");
      return;
    }
    const result = await Swal.fire({
      title: "Approve request",
      text: "Pick the course to assign this instructor to.",
      width: "min(440px, 92vw)",
      input: "select",
      inputOptions: new Map(options.map((c) => [c._id, c.name])),
      inputPlaceholder: "Choose a course",
      inputValidator: (value) => (value ? undefined : "Please choose a course"),
      showCancelButton: true,
      confirmButtonColor: "#10b981",
      cancelButtonColor: "#94a3b8",
      confirmButtonText: "Approve and assign",
    });
    if (!result.isConfirmed) return;
    setItemActioning(`${requestId}-${itemIndex}`);
    try {
      await dispatch(updateCourseItemStatus({ id: requestId, itemIndex, status: "approved", courseId: result.value })).unwrap();
      toast.success("Course approved and instructor assigned!");
    } catch (err) {
      toast.error(err || "Failed to approve");
    } finally {
      setItemActioning(null);
    }
  };

  const handleRejectItem = async (requestId, itemIndex) => {
    const result = await Swal.fire({
      title: "Reject this course?",
      width: "min(440px, 92vw)",
      input: "textarea",
      inputPlaceholder: "Optional notes for the instructor…",
      showCancelButton: true,
      confirmButtonColor: "#f43f5e",
      cancelButtonColor: "#94a3b8",
      confirmButtonText: "Yes, Reject",
    });
    if (!result.isConfirmed) return;
    setItemActioning(`${requestId}-${itemIndex}`);
    try {
      await dispatch(updateCourseItemStatus({ id: requestId, itemIndex, status: "rejected", adminNotes: result.value || "" })).unwrap();
      toast.success("Course rejected");
    } catch (err) {
      toast.error(err || "Failed to reject");
    } finally {
      setItemActioning(null);
    }
  };

  useEffect(() => {
    dispatch(fetchAllRequests());
  }, [dispatch]);

  const handleRefresh = () => {
    dispatch(invalidateAllRequests());
    dispatch(fetchAllRequests());
  };

  const onPageReset = (setter) => (value) => {
    setter(value);
    setPage(1);
  };

  const counts = { pending: 0, approved: 0, rejected: 0, mixed: 0 };
  allRequests.forEach((req) => { counts[req.status] += 1; });
  const total = allRequests.length;

  const tabs = [
    { id: "pending", label: `Pending (${counts.pending})`, icon: FiClock },
    { id: "reviewed", label: `Reviewed (${total - counts.pending})`, icon: FiCheckCircle },
    { id: "all", label: `All (${total})`, icon: FiInbox },
  ];

  const showsReviewed = activeTab !== "pending";
  const filterFields = [
    ...(showsReviewed
      ? [{
          key: "decision",
          label: "Decision",
          options: ["approved", "rejected", "mixed"].map((value) => ({ value, label: STATUS[value].label })),
        }]
      : []),
    { key: "category", label: "Category", options: [...new Set(allRequests.flatMap(categoriesOf))].sort() },
    {
      key: "type",
      label: "Request type",
      options: [{ value: "single", label: "Single course" }, { value: "multiple", label: "Multiple courses" }],
    },
    { keys: ["dateFrom", "dateTo"], label: "Submitted", type: "dates" },
  ];

  const query = searchTerm.trim().toLowerCase();
  const filtered = allRequests
    .filter((req) => {
      if (activeTab === "pending" && req.status !== "pending") return false;
      if (activeTab === "reviewed" && req.status === "pending") return false;
      if (showsReviewed && filters.decision && req.status !== filters.decision) return false;
      if (filters.category && !categoriesOf(req).includes(filters.category)) return false;
      if (filters.type && req.requestType !== filters.type) return false;
      const submitted = dayjs(req.createdAt).format("YYYY-MM-DD");
      if (filters.dateFrom && submitted < filters.dateFrom) return false;
      if (filters.dateTo && submitted > filters.dateTo) return false;
      return [getInstructorName(req), req.instructor?.userId?.email || ""].some((text) => text.toLowerCase().includes(query));
    })
    .sort((a, b) => {
      switch (sortOption) {
        case "date-asc": return new Date(a.createdAt) - new Date(b.createdAt);
        case "name-asc": return getInstructorName(a).localeCompare(getInstructorName(b));
        case "name-desc": return getInstructorName(b).localeCompare(getInstructorName(a));
        default: return new Date(b.createdAt) - new Date(a.createdAt);
      }
    });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  // Reviewing the last request on the last page leaves `page` one too high.
  const currentPage = Math.min(page, totalPages);
  const visible = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const openRequest = (request) => setSlideOver({ open: true, request });
  const closeRequest = () => setSlideOver((prev) => ({ ...prev, open: false }));
  const liveReq = allRequests.find((r) => r._id === slideOver.request?._id) || slideOver.request;

  return (
    <div className="min-h-screen sm:bg-[#f7f4ef] sm:p-4 md:p-6">
      <PageHero
        eyebrow="Learning Management"
        title="Course Requests"
        summary={`${counts.pending} to review · ${total} total`}
        description="Instructors asking to teach a course. Approve to assign them to one, or reject with a note."
        gradient="from-[#111827] via-[#213547] to-[#b45309]"
        stats={[
          { label: "To review", value: counts.pending },
          { label: "Approved", value: counts.approved },
          { label: "Partly approved", value: counts.mixed },
          { label: "Rejected", value: counts.rejected },
        ]}
      />

      <div className="mb-4 hidden sm:block">
        <IconTabBar tabs={tabs} activeTab={activeTab} onChange={onPageReset(setActiveTab)} />
      </div>
      <div className="mb-3 sm:hidden">
        <PageTabBar tabs={tabs} activeTab={activeTab} onChange={onPageReset(setActiveTab)} stretch />
      </div>

      <ListToolbar
        nouns={["request", "requests"]}
        count={filtered.length}
        search={searchTerm}
        onSearchChange={onPageReset(setSearchTerm)}
        sortOptions={SORT_OPTIONS}
        sort={sortOption}
        onSortChange={onPageReset(setSortOption)}
        fields={filterFields}
        filters={filters}
        onFiltersChange={onPageReset((changed) => setFilters((prev) => ({ ...prev, ...changed })))}
      >
        <RefreshButton onRefresh={handleRefresh} busy={allRequestsLoading} />
      </ListToolbar>

      {allRequestsLoading && !total ? (
        <p className="py-10 text-center text-sm text-slate-500">Loading requests…</p>
      ) : allRequestsStatus === "failed" && !total ? (
        <p className="py-10 text-center text-sm text-rose-600">{error || "Could not load course requests."}</p>
      ) : visible.length === 0 ? (
        <p className="rounded-3xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500">
          {activeTab === "pending" && !counts.pending ? "Nothing to review right now." : "No requests found."}
        </p>
      ) : (
        <>
          <ul aria-label="Course requests" className="space-y-2.5 sm:hidden">
            {visible.map((req) => (
              <PhoneRow
                key={req._id}
                onClick={() => openRequest(req)}
                title={getInstructorName(req)}
                subtitle={categoriesOf(req).join(", ") || "No category"}
                media={
                  <img
                    src={avatarOf(req)}
                    alt=""
                    onError={(e) => { if (!e.target.src.endsWith(DEFAULT_AVATAR)) e.target.src = DEFAULT_AVATAR; }}
                    className="h-14 w-14 shrink-0 rounded-2xl bg-slate-100 object-cover object-top"
                  />
                }
              >
                <StatusBadge status={req.status} />
                <span className="whitespace-nowrap">{courseCount(req)}</span>
                <span className="ml-auto whitespace-nowrap">{formatShortDate(req.createdAt)}</span>
              </PhoneRow>
            ))}
          </ul>

          <div className="hidden grid-cols-cards gap-4 sm:grid">
            {visible.map((req) => (
              <PersonCard
                key={req._id}
                name={getInstructorName(req)}
                subtitle={req.instructor?.userId?.email || ""}
                avatarSrc={avatarOf(req)}
                statusBadge={STATUS[req.status]}
                meta={[
                  { label: "Submitted", value: formatDate(req.createdAt) },
                  { label: "Courses", value: req.courses.length },
                  { label: "Type", value: TYPE_LABELS[req.requestType] },
                  { label: "Categories", value: categoriesOf(req).join(", ") || "—" },
                ]}
                onView={() => openRequest(req)}
                primaryLabel={req.status === "pending" ? "Review" : "View"}
              />
            ))}
          </div>

          {totalPages > 1 && (
            <Pagination currentPage={currentPage} totalPages={totalPages} onPageChange={setPage} />
          )}
        </>
      )}

      <SlideOver
        open={slideOver.open}
        onClose={closeRequest}
        footer={
          <button
            type="button"
            onClick={closeRequest}
            className="h-11 w-full rounded-2xl border border-slate-200 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Close
          </button>
        }
      >
        {liveReq && (
          <>
            <div className="sticky top-0 z-[5] flex items-center gap-3 bg-linear-to-br from-[#FF6B35] to-[#fd5a1f] p-4 pr-14 text-white sm:p-5 sm:pr-14">
              <img
                src={avatarOf(liveReq)}
                alt=""
                className="h-12 w-12 shrink-0 rounded-2xl bg-white/20 object-cover object-top"
                onError={(e) => { if (!e.target.src.endsWith(DEFAULT_AVATAR)) e.target.src = DEFAULT_AVATAR; }}
              />
              <div className="min-w-0">
                <h2 className="truncate font-semibold">{getInstructorName(liveReq)}</h2>
                <p className="truncate text-sm text-white/85">{liveReq.instructor?.userId?.email || ""}</p>
              </div>
            </div>

            <div className="space-y-5 p-4 sm:p-5">
              <dl className="divide-y divide-slate-100 border-b border-slate-100 text-sm">
                {[
                  { label: "Status", value: <StatusBadge status={liveReq.status} /> },
                  { label: "Submitted", value: formatDate(liveReq.createdAt) },
                  ...(liveReq.reviewedAt ? [{ label: "Reviewed", value: formatDate(liveReq.reviewedAt) }] : []),
                  { label: "Request type", value: TYPE_LABELS[liveReq.requestType] },
                ].map((item) => (
                  <div key={item.label} className="flex items-center justify-between gap-4 py-2.5 first:pt-0">
                    <dt className="text-slate-500">{item.label}</dt>
                    <dd className="font-semibold text-slate-900">{item.value}</dd>
                  </div>
                ))}
              </dl>

              <div>
                <h3 className="mb-2 text-sm font-semibold text-slate-900">Requested courses ({liveReq.courses.length})</h3>
                <ul className="space-y-2.5">
                  {liveReq.courses.map((c, i) => {
                    const actioning = itemActioning === `${liveReq._id}-${i}`;
                    return (
                      <li key={i} className="rounded-2xl bg-[#fbf8f4] p-3.5">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900">
                              {c.subCategory?.name || c.category?.name || "Unknown category"}
                            </p>
                            {c.subCategory?.name && <p className="text-xs text-slate-500">{c.category?.name}</p>}
                          </div>
                          <StatusBadge status={c.status} />
                        </div>
                        {c.approvedCourseId && (
                          <p className="mt-2 text-xs text-emerald-700">Assigned to {c.approvedCourseId.name || "a course"}</p>
                        )}
                        {c.adminNotes && <p className="mt-2 text-xs text-slate-600">Note: {c.adminNotes}</p>}
                        {c.demoVideo && (
                          <video controls preload="metadata" src={resolveImageUrl(c.demoVideo)} className="mt-3 w-full rounded-xl" />
                        )}
                        {c.status === "pending" && (
                          <div className="mt-3 grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              disabled={actioning}
                              onClick={() => handleRejectItem(liveReq._id, i)}
                              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-white text-sm font-semibold text-rose-600 transition hover:bg-rose-50 disabled:opacity-50"
                            >
                              <FiX size={15} /> Reject
                            </button>
                            <button
                              type="button"
                              disabled={actioning}
                              onClick={() => handleApproveItem(liveReq._id, i, c.category?._id || c.category)}
                              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                            >
                              <FiCheck size={15} /> {actioning ? "Saving…" : "Approve"}
                            </button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          </>
        )}
      </SlideOver>
    </div>
  );
};

export default CourseRequestsPage;
