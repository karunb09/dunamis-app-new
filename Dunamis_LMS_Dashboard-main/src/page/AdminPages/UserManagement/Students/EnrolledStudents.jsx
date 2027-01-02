import React, { useState } from "react";
import { FiClipboard, FiEye } from "react-icons/fi";
import { toast } from "react-hot-toast";
import { useNavigate } from "react-router-dom";
import dayjs from "dayjs";
import { useStudentsByType } from "../../../../hooks/useStudents";
import DataCards from "../../../../components/DataCards";
import DataTable from "../../../../components/Table";
import PhoneList from "../../../../components/PhoneList";
import PersonAvatar from "../../../../components/cards/PersonAvatar";
import PersonCard from "../../../../components/cards/PersonCard";
import PhoneRow from "../../../../components/cards/PhoneRow";
import RowActionsMenu from "../../../../components/RowActionsMenu";
import ExportMenu from "../../../../components/ExportMenu";
import ListToolbar, { ToolbarActions } from "../../../../components/filters/ListToolbar";
import ViewToggle from "../../../../components/filters/ViewToggle";
import usePersistedState from "../../../../hooks/usePersistedState";
import { exportToExcel } from "../../../../utils/exportToExcel";
import { getFeeStatus, getJoinDate } from "../../../../utils/feeStatus";
import { resolveImageUrl } from "../../../../utils/resolveImageUrl";
import { formatLastLogin, lastLoginTitle } from "../../../../utils/lastLogin";
import { sessionStateKey } from "../../../../utils/authSession";

const SORT_OPTIONS = [
    { value: "", label: "Default order" },
    { value: "name", label: "Name" },
    { value: "courseName", label: "Course Name" },
    { value: "progress", label: "Progress" },
    { value: "feeStatus", label: "Fee Status" },
];

const FEE_STATUS_ORDER = { Overdue: 0, Due: 1, OnTrack: 2, Paid: 3 };
// Green while the plan is simply running; amber once the date passes; rose only
// after the grace window in utils/feeStatus.js runs out.
const FEE_BADGES = {
    Paid: { label: "Paid", className: "bg-emerald-50 text-emerald-600", dot: true, dotClass: "bg-emerald-500" },
    OnTrack: { label: "On track", className: "bg-green-50 text-green-700", dot: true, dotClass: "bg-green-500" },
    Due: { label: "Due", className: "bg-amber-50 text-amber-600", dot: true, dotClass: "bg-amber-500" },
    Overdue: { label: "Overdue", className: "bg-rose-50 text-rose-600", dot: true, dotClass: "bg-rose-500" },
};
// Display text for the internal fee-status values, used outside the badge.
const FEE_LABELS = { Paid: "Paid", OnTrack: "On track", Due: "Due", Overdue: "Overdue" };

const LIFECYCLE_BADGES = {
    // Fee unpaid 30 days: off the class list, seat held 30 more.
    away: {
        label: "Away",
        className: "bg-orange-50 text-orange-700 ring-1 ring-orange-200",
        dotClass: "bg-orange-500",
    },
    paused: {
        label: "Paused",
        className: "bg-amber-50 text-amber-700 ring-1 ring-amber-200",
        dotClass: "bg-amber-500",
    },
    discontinued: {
        label: "Discontinued",
        className: "bg-slate-100 text-slate-600 ring-1 ring-slate-200",
        dotClass: "bg-slate-400",
    },
};

const badgeFor = (row) => LIFECYCLE_BADGES[row.lifecycle] || FEE_BADGES[row.feeStatus];

// Follows the badge, so a filtered row never shows a badge outside its filter:
// "On track" counts as paid (nothing owed yet), "Overdue" as due.
const FEE_FILTERS = {
    paid: (row) => !row.lifecycle && (row.feeStatus === "Paid" || row.feeStatus === "OnTrack"),
    due: (row) => !row.lifecycle && (row.feeStatus === "Due" || row.feeStatus === "Overdue"),
    away: (row) => row.lifecycle === "away",
    paused: (row) => row.lifecycle === "paused",
    discontinued: (row) => row.lifecycle === "discontinued",
};
const FEE_FILTER_OPTIONS = [
    { value: "paid", label: "Paid" },
    { value: "due", label: "Due" },
    { value: "away", label: "Away (fee unpaid 30+ days)" },
    { value: "paused", label: "Paused" },
    { value: "discontinued", label: "Discontinued" },
];
const PAGE_SIZE_OPTIONS = [12, 24, 48, 96];

const formatDate = (date) => (date ? dayjs(date).format("DD MMM YYYY") : "—");

const MODE_BADGE_CLASS = {
    online: "bg-emerald-50 text-emerald-600",
    offline: "bg-sky-50 text-sky-600",
    hybrid: "bg-purple-50 text-purple-600",
};

const modeBadge = (mode) =>
    mode ? (
        <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium capitalize ${
            MODE_BADGE_CLASS[mode] || "bg-slate-50 text-slate-600"
        }`}>
            {mode}
        </span>
    ) : (
        "N/A"
    );

const EnrolledStudents = () => {
    const navigate = useNavigate();
    const [searchTerm, setSearchTerm] = usePersistedState(sessionStateKey("enrolledStudentsSearch"), "");
    const [sortOption, setSortOption] = usePersistedState(sessionStateKey("enrolledStudentsSort"), "");
    const [filters, setFilters] = usePersistedState(sessionStateKey("enrolledStudentsFilters"), { category: "", feeStatus: "", mode: "", branch: "", joinFrom: "", joinTo: "" });
    const [view, setView] = usePersistedState("enrolledStudentsView", "cards");
    const [pageSize, setPageSize] = usePersistedState("enrolledStudentsPageSize", 12);
    const [selectedIds, setSelectedIds] = useState([]);
    const [exporting, setExporting] = useState(false);

    const { data: studentsByType, isLoading, isFetching, error, refetch } = useStudentsByType();

    const rows = (studentsByType?.enrolled || []).map((s, index) => {
        const courses = (s.enrolledCourses || [])
            .filter((c) => c.active !== false)
            .map((c) => ({
            name: c.courseId?.name || "Unknown Course",
            code: c.courseId?.code || "",
            category: c.courseId?.category?.name || "",
            mode: c.courseId?.mode || "",
            progress: c.progress ?? null,
        }));
        const progressValues = courses.map((c) => c.progress).filter((p) => p != null);
        return {
            _id: s._id,
            raw: s,
            mockId: `#ERD-${1000 + index}`,
            name: `${s.userId?.name?.firstName || ""} ${s.userId?.name?.lastName || ""}`.trim() || "Unknown",
            email: s.userId?.email || "",
            phone: s.userId?.mobileNo != null ? String(s.userId.mobileNo) : "",
            avatar: resolveImageUrl(s.userId?.image, "/profile-photo.png"),
            photo: resolveImageUrl(s.userId?.image, ""),
            courses,
            categories: [...new Set(courses.map((c) => c.category).filter(Boolean))],
            avgProgress: progressValues.length
                ? Math.round(progressValues.reduce((sum, p) => sum + p, 0) / progressValues.length)
                : null,
            mode: s.mode || courses[0]?.mode || "",
            branch: s.branch?.branchName || "",
            // Lifecycle beats fee status on the badge: a paused student owes
            // nothing right now, so "On track" would be misleading. Away comes
            // first because it is the one someone has to act on.
            lifecycle: (s.enrolledCourses || []).some(
                (e) => e.active !== false && e.status === "away"
            )
                ? "away"
                : (s.enrolledCourses || []).some(
                (e) => e.active !== false && e.status === "paused"
            )
                ? "paused"
                : (s.enrolledCourses || []).length &&
                  (s.enrolledCourses || [])
                      .filter((e) => e.active !== false)
                      .every((e) => e.status === "discontinued")
                ? "discontinued"
                : null,
            feeStatus: getFeeStatus(s),
            joinedAt: getJoinDate(s),
            lastLoginAt: s.userId?.lastLoginAt || null,
        };
    });

    const categoryOptions = [...new Set(rows.flatMap((r) => r.categories))].sort();
    const branchOptions = [...new Set(rows.map((r) => r.branch).filter(Boolean))].sort();

    let displayed = rows;
    if (filters.category) displayed = displayed.filter((r) => r.categories.includes(filters.category));
    if (filters.feeStatus) displayed = displayed.filter(FEE_FILTERS[filters.feeStatus]);
    if (filters.mode) displayed = displayed.filter((r) => r.mode === filters.mode);
    if (filters.branch) displayed = displayed.filter((r) => r.branch === filters.branch);
    if (filters.joinFrom) {
        const from = new Date(filters.joinFrom);
        displayed = displayed.filter((r) => r.joinedAt && r.joinedAt >= from);
    }
    if (filters.joinTo) {
        const to = new Date(`${filters.joinTo}T23:59:59`);
        displayed = displayed.filter((r) => r.joinedAt && r.joinedAt <= to);
    }

    const query = searchTerm.trim().toLowerCase();
    if (query) {
        displayed = displayed.filter((r) =>
            [r.name, r.email, r.phone, ...r.courses.map((c) => c.name)].some((v) =>
                v.toLowerCase().includes(query)
            )
        );
    }

    if (sortOption) {
        displayed = [...displayed].sort((a, b) => {
            switch (sortOption) {
                case "name": return a.name.localeCompare(b.name);
                case "courseName": return (a.courses[0]?.name || "").localeCompare(b.courses[0]?.name || "");
                case "progress": return (b.avgProgress ?? -1) - (a.avgProgress ?? -1);
                case "feeStatus": return FEE_STATUS_ORDER[a.feeStatus] - FEE_STATUS_ORDER[b.feeStatus];
                default: return 0;
            }
        });
    }

    const profilePath = (id) => `/admin/student-management/students/${encodeURIComponent(id)}`;

    const handleRowClick = (student) => {
        const studentId = student?._id;
        if (!studentId) {
            toast.error("Invalid student data — cannot open profile.");
            return;
        }
        navigate(profilePath(studentId), { state: { student } });
    };

    const handleCopyDetails = (selectedRows) => {
        const list = Array.isArray(selectedRows) ? selectedRows : [selectedRows];
        if (!list.length) return toast.error("No student data to copy!");
        const details = list
            .map((r) => {
                const courses = r.courses
                    .map((c) => `- ${c.name}${c.code ? ` (${c.code})` : ""} — Progress: ${c.progress != null ? `${c.progress}%` : "N/A"}${c.mode ? `, ${c.mode}` : ""}`)
                    .join("\n");
                return `Name: ${r.name}
Email: ${r.email}
Mobile: ${r.phone || "N/A"}
Mode: ${r.mode || "N/A"}
Branch: ${r.branch || "N/A"}
Fee Status: ${FEE_LABELS[r.feeStatus] || r.feeStatus}
Joined: ${formatDate(r.joinedAt)}
Last Login: ${formatLastLogin(r.lastLoginAt)}
Courses:
${courses || "No courses enrolled"}`;
            })
            .join("\n\n====================\n\n");
        navigator.clipboard.writeText(details)
            .then(() => toast.success("Details copied!"))
            .catch(() => toast.error("Failed to copy!"));
    };

    const EXPORT_COLUMNS = [
        { header: "Name", value: (r) => r.name, width: 24 },
        { header: "Email", value: (r) => r.email, width: 30 },
        { header: "Phone", value: (r) => r.phone, width: 16 },
        { header: "Courses", value: (r) => r.courses.map((c) => c.name).join("; "), width: 36 },
        { header: "Category", value: (r) => r.categories.join("; "), width: 18 },
        { header: "Avg Progress", value: (r) => (r.avgProgress != null ? `${r.avgProgress}%` : "") },
        { header: "Mode", value: (r) => r.mode },
        { header: "Branch", value: (r) => r.branch, width: 20 },
        { header: "Fee Status", value: (r) => FEE_LABELS[r.feeStatus] || r.feeStatus },
        { header: "Joined", value: (r) => formatDate(r.joinedAt), width: 14 },
        { header: "Last Login", value: (r) => formatLastLogin(r.lastLoginAt), width: 18 },
    ];

    const runExport = async (list) => {
        if (!list.length) return toast.error("Nothing to export");
        setExporting(true);
        try {
            await exportToExcel({
                fileName: `enrolled-students-${dayjs().format("YYYY-MM-DD")}`,
                sheetName: "Enrolled Students",
                columns: EXPORT_COLUMNS,
                rows: list,
            });
            toast.success(`Exported ${list.length} student${list.length === 1 ? "" : "s"}`);
        } catch {
            toast.error("Export failed");
        } finally {
            setExporting(false);
        }
    };

    const buildMenuItems = (row) => [
        {
            label: "View Profile",
            icon: <FiEye size={14} />,
            onClick: () => handleRowClick(row.raw),
        },
        {
            label: "Copy Details",
            icon: <FiClipboard size={14} />,
            onClick: () => handleCopyDetails([row]),
        },
    ];

    const tableColumns = [
        {
            key: "student",
            header: "Student",
            minWidth: "220px",
            render: (_, row) => (
                <div className="flex items-center gap-3">
                    <img
                        src={row.avatar}
                        alt={row.name}
                        className="h-9 w-9 shrink-0 rounded-xl object-cover object-top"
                        onError={(e) => { e.target.onerror = null; e.target.src = "/profile-photo.png"; }}
                    />
                    <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">{row.name}</p>
                        <p className="truncate text-xs text-slate-500">{row.email}</p>
                    </div>
                </div>
            ),
        },
        {
            key: "course",
            header: "Course",
            minWidth: "170px",
            render: (_, row) => (
                <div className="min-w-0">
                    <p className="truncate text-sm text-slate-700">{row.courses[0]?.name || "—"}</p>
                    {row.courses.length > 1 && (
                        <p className="text-xs text-slate-400">+{row.courses.length - 1} more</p>
                    )}
                </div>
            ),
        },
        {
            key: "category",
            header: "Category",
            minWidth: "120px",
            render: (_, row) => row.categories.join(", ") || "—",
        },
        {
            key: "progress",
            header: "Progress",
            minWidth: "100px",
            nowrap: true,
            render: (_, row) => (row.avgProgress != null ? `${row.avgProgress}%` : "—"),
        },
        {
            key: "mode",
            header: "Mode",
            minWidth: "100px",
            nowrap: true,
            render: (_, row) => modeBadge(row.mode),
        },
        {
            key: "branch",
            header: "Branch",
            minWidth: "140px",
            render: (_, row) => row.branch || "—",
        },
        {
            key: "feeStatus",
            header: "Fee Status",
            minWidth: "110px",
            nowrap: true,
            render: (_, row) => {
                const badge = badgeFor(row);
                return (
                    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium ${badge.className}`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${badge.dotClass}`} />
                        {badge.label}
                    </span>
                );
            },
        },
        {
            key: "joinedAt",
            header: "Joined",
            minWidth: "120px",
            nowrap: true,
            render: (_, row) => formatDate(row.joinedAt),
        },
        {
            key: "lastLoginAt",
            header: "Last Login",
            minWidth: "140px",
            nowrap: true,
            render: (_, row) => (
                <span
                    title={lastLoginTitle(row.lastLoginAt)}
                    className={row.lastLoginAt ? "" : "text-slate-400"}
                >
                    {formatLastLogin(row.lastLoginAt)}
                </span>
            ),
        },
        {
            key: "actions",
            header: "",
            minWidth: "70px",
            render: (_, row) => <RowActionsMenu items={buildMenuItems(row)} title={row.name} />,
        },
    ];

    const selectedRows = displayed.filter((r) => selectedIds.includes(r._id));

    const filterFields = [
        { key: "category", label: "Category", options: categoryOptions },
        { key: "feeStatus", label: "Fee status", options: FEE_FILTER_OPTIONS },
        { key: "mode", label: "Mode", options: ["online", "offline", "hybrid"] },
        // A branch only means something for offline students.
        ...(filters.mode === "offline" ? [{ key: "branch", label: "Branch", options: branchOptions }] : []),
        { keys: ["joinFrom", "joinTo"], label: "Joined", type: "dates" },
    ];

    const onFiltersChange = (changed) =>
        setFilters((prev) => {
            const next = { ...prev, ...changed };
            return next.mode === "offline" ? next : { ...next, branch: "" };
        });

    const sharedListProps = {
        data: displayed,
        itemsPerPage: pageSize,
        itemsPerPageOptions: PAGE_SIZE_OPTIONS,
        onItemsPerPageChange: setPageSize,
        onSelectionChange: setSelectedIds,
        emptyMessage: "No enrolled students found.",
        onCopyDetails: handleCopyDetails,
    };

    return (
        <>
            <ListToolbar
                nouns={["student", "students"]}
                count={displayed.length}
                search={searchTerm}
                onSearchChange={setSearchTerm}
                sortOptions={SORT_OPTIONS}
                sort={sortOption}
                onSortChange={setSortOption}
                fields={filterFields}
                filters={filters}
                onFiltersChange={onFiltersChange}
            >
                <ToolbarActions
                    title="Enrolled students"
                    count={displayed.length}
                    onRefresh={refetch}
                    refreshing={isFetching}
                    onExport={() => runExport(displayed)}
                    exporting={exporting}
                >
                    <ViewToggle view={view} onChange={setView} />
                    <ExportMenu
                        onExportAll={() => runExport(displayed)}
                        onExportSelected={() => runExport(selectedRows)}
                        totalCount={displayed.length}
                        selectedCount={selectedRows.length}
                        exporting={exporting}
                    />
                </ToolbarActions>
            </ListToolbar>

            {isLoading ? (
                <p className="py-10 text-center text-sm text-slate-500">Loading students…</p>
            ) : error && !studentsByType ? (
                <p className="py-10 text-center text-sm text-rose-600">{error.message}</p>
            ) : (
                <>
                    {/* Phones always get this list; the cards/table choice applies from sm up. */}
                    <PhoneList
                        key={JSON.stringify([searchTerm, sortOption, filters])}
                        label="Enrolled students"
                        items={displayed}
                        emptyMessage="No enrolled students found."
                        renderRow={(row) => (
                            <PhoneRow
                                key={row._id}
                                to={profilePath(row._id)}
                                state={{ student: row.raw }}
                                title={row.name}
                                subtitle={`${row.courses[0]?.name || "No course"}${row.courses.length > 1 ? ` +${row.courses.length - 1} more` : ""}`}
                                menuItems={buildMenuItems(row)}
                                media={<PersonAvatar src={row.photo} name={row.name} className="h-14 w-14 rounded-2xl text-base" />}
                            >
                                <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${badgeFor(row).className}`}>
                                    {badgeFor(row).label}
                                </span>
                                <span className="capitalize">{row.mode}</span>
                                {row.avgProgress != null && <span className="ml-auto whitespace-nowrap">{row.avgProgress}% done</span>}
                            </PhoneRow>
                        )}
                    />

                    <div className="hidden sm:block">
                        {view === "cards" ? (
                            <DataCards
                                {...sharedListProps}
                                renderCard={(row, { selected, onSelect }) => (
                                    <PersonCard
                                        avatarSrc={row.avatar || undefined}
                                        name={row.name}
                                        subtitle={row.courses[0]?.name || "No course"}
                                        statusBadge={badgeFor(row)}
                                        meta={[
                                            row.branch
                                                ? { label: "Branch", value: row.branch }
                                                : { label: "Student ID", value: row.mockId },
                                            { label: "Course Code", value: row.courses[0]?.code || "N/A" },
                                            { label: "Progress", value: row.avgProgress != null ? `${row.avgProgress}%` : "N/A" },
                                            { label: "Mode", value: row.mode, render: modeBadge },
                                        ]}
                                        onView={() => handleRowClick(row.raw)}
                                        primaryLabel="View Student"
                                        menuItems={buildMenuItems(row)}
                                        selected={selected}
                                        onSelect={onSelect}
                                    >
                                        <p
                                            className="border-t border-slate-100 pt-2.5 text-[11px] text-slate-500"
                                            title={lastLoginTitle(row.lastLoginAt)}
                                        >
                                            Last login:{" "}
                                            <span className={row.lastLoginAt ? "font-medium text-slate-700" : "font-medium text-slate-400"}>
                                                {formatLastLogin(row.lastLoginAt)}
                                            </span>
                                        </p>
                                    </PersonCard>
                                )}
                            />
                        ) : (
                            <DataTable
                                {...sharedListProps}
                                columns={tableColumns}
                                onRowClick={(row) => handleRowClick(row.raw)}
                            />
                        )}
                    </div>
                </>
            )}
        </>
    );
};

export default EnrolledStudents;
