import React, { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import toast from "react-hot-toast";
import { FiCalendar, FiClipboard, FiCopy, FiExternalLink, FiSlash } from "react-icons/fi";
import Swal from "sweetalert2";
import dayjs from "dayjs";
import {
    cancelBooking,
    getAllBookings,
    invalidateBookings,
    updateBookingStatus,
} from "../../../../redux/DemoBooking/DemoBookingSlice";
import RescheduleDemoModal from "../../../../components/RescheduleDemoModal";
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
import RefreshButton from "../../../../components/RefreshButton";
import SavingOverlay from "../../../../components/SavingOverlay";
import usePersistedState from "../../../../hooks/usePersistedState";
import { exportToExcel } from "../../../../utils/exportToExcel";
import { sessionStateKey } from "../../../../utils/authSession";
import DemoBookingPanel from "./DemoBookingPanel";
import {
    DEMO_STATUS_CLASSES,
    DEMO_STATUS_OPTIONS,
    ENROLLMENT_STATUS_OPTIONS,
    FOLLOW_UP_OPTIONS,
    courseOf,
    demoDate,
    demoDayKey,
    demoStart,
    demoTime,
    hasFeedback,
    instructorOf,
    isUpcoming,
    isValidLink,
    learnerOf,
    modeOf,
    needsFollowUp,
} from "./demoBooking";

const SORT_OPTIONS = [
    { value: "", label: "Newest first" },
    { value: "name-asc", label: "Name A-Z" },
    { value: "name-desc", label: "Name Z-A" },
    { value: "demoStatus-asc", label: "Demo status A-Z" },
    { value: "demoStatus-desc", label: "Demo status Z-A" },
];

const FILTER_FIELDS = [
    { key: "demoStatus", label: "Demo status", options: [...DEMO_STATUS_OPTIONS, "Cancelled"] },
    { key: "enrollmentStatus", label: "Enrollment", options: ENROLLMENT_STATUS_OPTIONS },
    {
        key: "followUp",
        label: "Follow-up",
        options: FOLLOW_UP_OPTIONS.map((value) => ({ value, label: `Follow-up ${value.toLowerCase()}` })),
    },
    { key: "mode", label: "Mode", options: ["online", "offline"] },
    {
        key: "feedback",
        label: "Instructor feedback",
        options: [
            { value: "followUpPending", label: "Needs follow-up" },
            { value: "received", label: "Feedback received" },
            { value: "awaiting", label: "Awaiting feedback" },
        ],
    },
    { keys: ["bookedFrom", "bookedTo"], label: "Demo date", type: "dates" },
];
const PAGE_SIZE_OPTIONS = [12, 24, 48, 96];

const Tag = ({ className, children }) => (
    <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${className}`}>{children}</span>
);
const StatusBadge = ({ status }) => <Tag className={DEMO_STATUS_CLASSES[status] || ""}>{status}</Tag>;

const EnrolledTag = ({ booking }) =>
    booking.enrollmentStatus === "Enrolled" ? <Tag className="bg-emerald-600 text-white">Enrolled</Tag> : null;

const BookingSelect = ({ value, options, saving, onChange }) => (
    <select
        value={value || ""}
        disabled={saving}
        onChange={(e) => onChange(e.target.value)}
        onClick={(e) => e.stopPropagation()}
        className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 outline-hidden transition-colors focus:border-orange-400 disabled:opacity-50"
    >
        {options.map((o) => (
            <option key={o} value={o}>{o}</option>
        ))}
    </select>
);

const BookingResponseInput = ({ value, saving, onCommit }) => {
    const [draft, setDraft] = useState(value ?? "");

    useEffect(() => {
        setDraft(value ?? "");
    }, [value]);

    const commit = () => {
        if ((draft ?? "").trim() !== (value ?? "").trim()) onCommit(draft.trim());
    };

    return (
        <input
            type="text"
            value={draft}
            disabled={saving}
            placeholder="Enter response…"
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
            onClick={(e) => e.stopPropagation()}
            className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-hidden transition-colors placeholder:text-slate-300 focus:border-orange-400 disabled:opacity-50"
        />
    );
};

const BookingLinkField = ({ booking, saving, onCommit }) => {
    const savedLink = booking?.meetingLink || "";
    const [draft, setDraft] = useState(savedLink);
    const [editing, setEditing] = useState(!savedLink);

    useEffect(() => {
        setDraft(savedLink);
        setEditing(!savedLink);
    }, [savedLink]);

    const commit = () => {
        const next = (draft ?? "").trim();
        if (next === savedLink) {
            setEditing(!next);
            return;
        }
        if (!isValidLink(next)) {
            toast.error("Enter a valid https:// link");
            return;
        }
        onCommit(next);
    };

    const copyLink = () => {
        navigator.clipboard.writeText(savedLink)
            .then(() => toast.success("Link copied!"))
            .catch(() => toast.error("Failed to copy!"));
    };

    if (editing) {
        return (
            <div className="flex items-center gap-1.5">
                <input
                    type="url"
                    value={draft}
                    disabled={saving}
                    placeholder="https://meet.google.com/…"
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === "Enter") e.currentTarget.blur();
                        if (e.key === "Escape") { setDraft(savedLink); setEditing(!savedLink); }
                    }}
                    onBlur={commit}
                    onClick={(e) => e.stopPropagation()}
                    className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-hidden transition-colors placeholder:text-slate-300 focus:border-orange-400 disabled:opacity-50"
                />
                {!savedLink && modeOf(booking) !== "offline" && isUpcoming(booking) ? (
                    <span className="shrink-0 rounded-full bg-amber-50 px-2 py-1 text-[10px] font-semibold text-amber-700 ring-1 ring-amber-100">
                        Not shared
                    </span>
                ) : null}
            </div>
        );
    }

    return (
        <div className="flex flex-wrap items-center gap-1.5">
            <a
                href={savedLink}
                target="_blank"
                rel="noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-100 transition hover:bg-emerald-100"
            >
                <FiExternalLink size={12} />
                Join
            </a>
            <button
                type="button"
                onClick={(e) => { e.stopPropagation(); copyLink(); }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:border-orange-200 hover:text-orange-600"
            >
                <FiCopy size={12} />
                Copy
            </button>
            <button
                type="button"
                disabled={saving}
                onClick={(e) => { e.stopPropagation(); setEditing(true); }}
                className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:border-orange-200 hover:text-orange-600 disabled:opacity-50"
            >
                Edit
            </button>
        </div>
    );
};

const slotLabel = (booking) => [demoDate(booking), demoTime(booking)].filter(Boolean).join(" • ");

const DemoStudents = () => {
    const dispatch = useDispatch();
    const { bookings, listLoading: loading, listStatus, error } = useSelector((state) => state.demoBookings);

    const [searchTerm, setSearchTerm] = usePersistedState(sessionStateKey("demoStudentsSearch"), "");
    const [sortOption, setSortOption] = usePersistedState(sessionStateKey("demoStudentsSort"), "");
    const [filters, setFilters] = usePersistedState(sessionStateKey("demoStudentsFilters"), { demoStatus: "", enrollmentStatus: "", followUp: "", mode: "", feedback: "", bookedFrom: "", bookedTo: "" });
    const [view, setView] = usePersistedState("demoStudentsView", "cards");
    const [pageSize, setPageSize] = usePersistedState("demoStudentsPageSize", 12);
    const [selectedIds, setSelectedIds] = useState([]);
    const [exporting, setExporting] = useState(false);
    const [savingId, setSavingId] = useState(null);
    const [rescheduling, setRescheduling] = useState(null);
    // `visit` remounts the panel on every opening, so it never starts with old edits.
    const [panel, setPanel] = useState({ open: false, booking: null, visit: 0 });

    useEffect(() => {
        dispatch(getAllBookings());
    }, [dispatch]);

    const reload = () => {
        dispatch(invalidateBookings());
        dispatch(getAllBookings());
    };

    const updateStudent = async (id, key, value) => {
        setSavingId(id);
        try {
            await dispatch(updateBookingStatus({ id, updatedData: { [key]: value } })).unwrap();
            toast.success("Updated successfully!");
        } catch (err) {
            toast.error(typeof err === "string" ? err : err?.message || "Update failed!");
        } finally {
            setSavingId(null);
        }
    };

    const studentsWithMockId = Array.isArray(bookings)
        ? bookings.map((row, index) => ({ ...row, mockId: `#DEMO-${1000 + index}` }))
        : [];

    let filteredStudents = studentsWithMockId;

    if (searchTerm) {
        filteredStudents = filteredStudents.filter((row) => {
            const student = learnerOf(row);
            const course = courseOf(row);
            const haystack = [student.name, student.email, student.phone, course?.name, course?.code, instructorOf(row)]
                .filter(Boolean).join(" ").toLowerCase();
            return haystack.includes(searchTerm.toLowerCase());
        });
    }

    if (filters.demoStatus) filteredStudents = filteredStudents.filter((s) => s.demoStatus === filters.demoStatus);
    if (filters.enrollmentStatus) filteredStudents = filteredStudents.filter((s) => s.enrollmentStatus === filters.enrollmentStatus);
    if (filters.followUp) filteredStudents = filteredStudents.filter((s) => s.followUp === filters.followUp);
    if (filters.mode) filteredStudents = filteredStudents.filter((s) => modeOf(s) === filters.mode);
    if (filters.feedback === "received") filteredStudents = filteredStudents.filter(hasFeedback);
    if (filters.feedback === "awaiting") filteredStudents = filteredStudents.filter((s) => !hasFeedback(s));
    if (filters.feedback === "followUpPending") filteredStudents = filteredStudents.filter(needsFollowUp);
    if (filters.bookedFrom) filteredStudents = filteredStudents.filter((s) => demoDayKey(s) >= filters.bookedFrom);
    if (filters.bookedTo) filteredStudents = filteredStudents.filter((s) => demoDayKey(s) && demoDayKey(s) <= filters.bookedTo);

    if (sortOption) {
        filteredStudents = [...filteredStudents];
        switch (sortOption) {
            case "name-asc": filteredStudents.sort((a, b) => learnerOf(a).name.localeCompare(learnerOf(b).name)); break;
            case "name-desc": filteredStudents.sort((a, b) => learnerOf(b).name.localeCompare(learnerOf(a).name)); break;
            case "demoStatus-asc": filteredStudents.sort((a, b) => (a.demoStatus || "").localeCompare(b.demoStatus || "")); break;
            case "demoStatus-desc": filteredStudents.sort((a, b) => (b.demoStatus || "").localeCompare(a.demoStatus || "")); break;
        }
    }

    const handleCopyDetails = (selectedRows) => {
        if (!selectedRows.length) return toast.error("No booking data to copy!");
        const details = selectedRows.map((s) => {
            const student = learnerOf(s);
            const course = courseOf(s);
            return `Student ID: ${s.mockId || "N/A"}
Name: ${student.name}
Email: ${student.email || "N/A"}
Phone: ${student.phone || "N/A"}
Course: ${course?.name || "N/A"}
Assigned Instructor: ${instructorOf(s)}
Applied On: ${s.createdAt ? dayjs(s.createdAt).format("DD MMM YYYY") : "N/A"}
Mode: ${modeOf(s) || "N/A"}
Demo Status: ${s.demoStatus || "N/A"}
Enrollment Status: ${s.enrollmentStatus || "N/A"}
Instructor Feedback: ${s.teacherFeedback || "Awaiting feedback"}
Follow Up: ${s.followUp || "N/A"}
Response: ${s.response || "N/A"}
Slot: ${slotLabel(s)}
Class Link: ${s.meetingLink || "Not shared"}`.trim();
        }).join("\n\n---\n\n");
        navigator.clipboard.writeText(details)
            .then(() => toast.success("Copied to clipboard!"))
            .catch(() => toast.error("Failed to copy!"));
    };

    const EXPORT_COLUMNS = [
        { header: "Name", value: (r) => learnerOf(r).name, width: 24 },
        { header: "Email", value: (r) => learnerOf(r).email, width: 30 },
        { header: "Phone", value: (r) => learnerOf(r).phone, width: 16 },
        { header: "Course", value: (r) => courseOf(r)?.name || "", width: 24 },
        { header: "Instructor", value: (r) => instructorOf(r), width: 20 },
        { header: "Applied On", value: (r) => (r.createdAt ? dayjs(r.createdAt).format("DD MMM YYYY") : ""), width: 14 },
        { header: "Slot Date", value: (r) => (r.slotId?.date ? demoDate(r, { day: "2-digit", year: "numeric" }) : ""), width: 14 },
        { header: "Slot Time", value: (r) => (r.slotId ? `${r.slotId.startTime || "?"} - ${r.slotId.endTime || "?"}` : ""), width: 16 },
        { header: "Mode", value: (r) => modeOf(r) },
        { header: "Demo Status", value: (r) => r.demoStatus || "" },
        { header: "Enrollment Status", value: (r) => r.enrollmentStatus || "", width: 16 },
        { header: "Instructor Feedback", value: (r) => r.teacherFeedback || "", width: 40 },
        { header: "Follow Up", value: (r) => r.followUp || "" },
        { header: "Response", value: (r) => r.response || "", width: 32 },
        { header: "Class Link", value: (r) => r.meetingLink || "", width: 36 },
    ];

    const runExport = async (list) => {
        if (!list.length) return toast.error("Nothing to export");
        setExporting(true);
        try {
            await exportToExcel({
                fileName: `demo-students-${dayjs().format("YYYY-MM-DD")}`,
                sheetName: "Demo Students",
                columns: EXPORT_COLUMNS,
                rows: list,
            });
            toast.success(`Exported ${list.length} booking${list.length === 1 ? "" : "s"}`);
        } catch {
            toast.error("Export failed");
        } finally {
            setExporting(false);
        }
    };

    const handleCancelDemo = async (row) => {
        const { isConfirmed, value } = await Swal.fire({
            title: "Cancel this demo?",
            width: "min(440px, 92vw)",
            input: "textarea",
            inputLabel: "Reason (recorded on the booking)",
            inputPlaceholder: "Why is this demo being cancelled?",
            showCancelButton: true,
            confirmButtonText: "Cancel demo",
            confirmButtonColor: "#e11d48",
            cancelButtonText: "Keep it",
        });
        if (!isConfirmed) return;

        try {
            const result = await dispatch(
                cancelBooking({ id: row._id, reason: (value || "").trim() || undefined })
            ).unwrap();
            toast.success(result.message || "Demo cancelled");
            reload();
        } catch (err) {
            toast.error(err?.message || "Could not cancel this demo");
        }
    };

    const buildMenuItems = (row) => [
        {
            label: "Copy Details",
            icon: <FiClipboard size={14} />,
            onClick: () => handleCopyDetails([row]),
        },
        {
            label: "Reschedule",
            icon: <FiCalendar size={14} />,
            onClick: () => setRescheduling(row),
            disabled: row.demoStatus === "Cancelled",
        },
        {
            label: "Cancel demo",
            icon: <FiSlash size={14} />,
            onClick: () => handleCancelDemo(row),
            danger: true,
            disabled: row.demoStatus === "Cancelled",
        },
    ];

    const tableColumns = [
        {
            key: "learner",
            header: "Learner",
            minWidth: "200px",
            render: (_, row) => {
                const student = learnerOf(row);
                return (
                    <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">{student.name}</p>
                        <p className="truncate text-xs text-slate-500">{student.email}</p>
                    </div>
                );
            },
        },
        {
            key: "phone",
            header: "Phone",
            minWidth: "120px",
            nowrap: true,
            render: (_, row) => learnerOf(row).phone || "—",
        },
        {
            key: "course",
            header: "Course",
            minWidth: "150px",
            render: (_, row) => courseOf(row)?.name || "—",
        },
        {
            key: "instructor",
            header: "Instructor",
            minWidth: "150px",
            render: (_, row) => instructorOf(row),
        },
        {
            key: "appliedOn",
            header: "Applied On",
            minWidth: "130px",
            nowrap: true,
            render: (_, row) => (row.createdAt ? dayjs(row.createdAt).format("DD MMM YYYY") : "—"),
        },
        {
            key: "slot",
            header: "Slot",
            minWidth: "160px",
            nowrap: true,
            render: (_, row) => slotLabel(row),
        },
        {
            key: "mode",
            header: "Mode",
            minWidth: "90px",
            nowrap: true,
            render: (_, row) => <span className="capitalize">{modeOf(row)}</span>,
        },
        {
            key: "demoStatus",
            header: "Demo Status",
            minWidth: "130px",
            render: (_, row) => row.demoStatus === "Cancelled" ? <StatusBadge status="Cancelled" /> : (
                <BookingSelect
                    value={row.demoStatus}
                    options={DEMO_STATUS_OPTIONS}
                    saving={savingId === row._id}
                    onChange={(value) => updateStudent(row._id, "demoStatus", value)}
                />
            ),
        },
        {
            key: "enrollmentStatus",
            header: "Enrollment",
            minWidth: "130px",
            render: (_, row) => (
                <BookingSelect
                    value={row.enrollmentStatus}
                    options={ENROLLMENT_STATUS_OPTIONS}
                    saving={savingId === row._id}
                    onChange={(value) => updateStudent(row._id, "enrollmentStatus", value)}
                />
            ),
        },
        {
            key: "teacherFeedback",
            header: "Instructor Feedback",
            minWidth: "220px",
            render: (_, row) =>
                row.teacherFeedback ? (
                    <p className="whitespace-pre-line text-xs text-slate-600">{row.teacherFeedback}</p>
                ) : (
                    <span className="text-xs text-slate-400">Awaiting feedback</span>
                ),
        },
        {
            key: "followUp",
            header: "Follow Up",
            minWidth: "120px",
            render: (_, row) => (
                <BookingSelect
                    value={row.followUp}
                    options={FOLLOW_UP_OPTIONS}
                    saving={savingId === row._id}
                    onChange={(value) => updateStudent(row._id, "followUp", value)}
                />
            ),
        },
        {
            key: "response",
            header: "Response",
            minWidth: "180px",
            render: (_, row) => (
                <BookingResponseInput
                    value={row.response}
                    saving={savingId === row._id}
                    onCommit={(value) => updateStudent(row._id, "response", value)}
                />
            ),
        },
        {
            key: "meetingLink",
            header: "Class Link",
            minWidth: "200px",
            render: (_, row) => (
                <BookingLinkField
                    booking={row}
                    saving={savingId === row._id}
                    onCommit={(value) => updateStudent(row._id, "meetingLink", value)}
                />
            ),
        },
        {
            key: "actions",
            header: "",
            minWidth: "70px",
            render: (_, row) => <RowActionsMenu items={buildMenuItems(row)} title={learnerOf(row).name} />,
        },
    ];

    const selectedRows = filteredStudents.filter((r) => selectedIds.includes(r._id));

    const openBooking = (booking) => setPanel((prev) => ({ open: true, booking, visit: prev.visit + 1 }));
    const closePanel = () => setPanel((prev) => ({ ...prev, open: false }));
    const panelBooking = bookings.find((b) => b._id === panel.booking?._id) || panel.booking;

    const sharedListProps = {
        data: filteredStudents,
        itemsPerPage: pageSize,
        itemsPerPageOptions: PAGE_SIZE_OPTIONS,
        onItemsPerPageChange: setPageSize,
        onSelectionChange: setSelectedIds,
        emptyMessage: "No demos found.",
        onCopyDetails: handleCopyDetails,
    };

    return (
        <div>
            <SavingOverlay show={Boolean(savingId)} />

            <ListToolbar
                nouns={["demo", "demos"]}
                count={filteredStudents.length}
                search={searchTerm}
                onSearchChange={setSearchTerm}
                sortOptions={SORT_OPTIONS}
                sort={sortOption}
                onSortChange={setSortOption}
                fields={FILTER_FIELDS}
                filters={filters}
                onFiltersChange={(changed) => setFilters((prev) => ({ ...prev, ...changed }))}
            >
                <ToolbarActions
                    title="Demo students"
                    count={filteredStudents.length}
                    onRefresh={reload}
                    refreshing={loading}
                    onExport={() => runExport(filteredStudents)}
                    exporting={exporting}
                >
                    <ViewToggle view={view} onChange={setView} />
                    <RefreshButton onRefresh={reload} busy={loading} />
                    <ExportMenu
                        onExportAll={() => runExport(filteredStudents)}
                        onExportSelected={() => runExport(selectedRows)}
                        totalCount={filteredStudents.length}
                        selectedCount={selectedRows.length}
                        exporting={exporting}
                    />
                </ToolbarActions>
            </ListToolbar>

            {loading && !bookings.length ? (
                <p className="py-10 text-center text-sm text-slate-500">Loading demos…</p>
            ) : listStatus === "failed" && !bookings.length ? (
                <p className="py-10 text-center text-sm text-rose-600">
                    {(typeof error === "string" ? error : error?.message) || "Could not load demos."}
                </p>
            ) : (
                <>
                    {/* Phones always get this list; the cards/table choice applies from sm up. */}
                    <PhoneList
                        key={JSON.stringify([searchTerm, sortOption, filters])}
                        label="Demos"
                        items={filteredStudents}
                        emptyMessage="No demos found."
                        renderRow={(row) => {
                            const learner = learnerOf(row);
                            return (
                                <PhoneRow
                                    key={row._id}
                                    onClick={() => openBooking(row)}
                                    title={learner.name}
                                    subtitle={courseOf(row)?.name || "No course"}
                                    menuItems={buildMenuItems(row)}
                                    media={<PersonAvatar src={learner.image} name={learner.name} className="h-14 w-14 rounded-2xl text-base" />}
                                >
                                    <StatusBadge status={row.demoStatus} />
                                    <EnrolledTag booking={row} />
                                    {needsFollowUp(row) && <Tag className="bg-orange-100 text-orange-700">Follow up</Tag>}
                                    <span className="ml-auto whitespace-nowrap">{isUpcoming(row) ? demoStart(row) : demoDate(row)}</span>
                                </PhoneRow>
                            );
                        }}
                    />

                    <div className="hidden sm:block">
                        {view === "cards" ? (
                            <DataCards
                                {...sharedListProps}
                                renderCard={(row, { selected, onSelect }) => {
                                    const learner = learnerOf(row);
                                    return (
                                        <PersonCard
                                            avatarSrc={learner.image}
                                            name={learner.name}
                                            subtitle={learner.email}
                                            statusBadge={{ label: row.demoStatus, className: DEMO_STATUS_CLASSES[row.demoStatus] }}
                                            meta={[
                                                { label: "Course", value: courseOf(row)?.name || "—" },
                                                { label: "Instructor", value: instructorOf(row) },
                                                { label: "Demo", value: demoStart(row) },
                                                { label: "Applied On", value: row.createdAt ? dayjs(row.createdAt).format("D MMM YYYY") : "—" },
                                            ]}
                                            onView={() => openBooking(row)}
                                            primaryLabel="Open Demo"
                                            menuItems={buildMenuItems(row)}
                                            selected={selected}
                                            onSelect={onSelect}
                                        >
                                            <div className="flex flex-wrap gap-1.5">
                                                <Tag className={needsFollowUp(row) ? "bg-orange-100 text-orange-700" : "bg-slate-100 text-slate-600"}>
                                                    Follow-up: {row.followUp || "Pending"}
                                                </Tag>
                                                <EnrolledTag booking={row} />
                                            </div>
                                            <p className={`mt-2 line-clamp-2 text-xs ${hasFeedback(row) ? "text-slate-600" : "text-slate-400"}`}>
                                                {hasFeedback(row) ? row.teacherFeedback : "No instructor feedback yet"}
                                            </p>
                                        </PersonCard>
                                    );
                                }}
                            />
                        ) : (
                            <DataTable {...sharedListProps} columns={tableColumns} />
                        )}
                    </div>
                </>
            )}

            {panelBooking && (
                <DemoBookingPanel
                    key={panel.visit}
                    booking={panelBooking}
                    open={panel.open}
                    onClose={closePanel}
                    onReschedule={() => setRescheduling(panelBooking)}
                    onCancelDemo={() => handleCancelDemo(panelBooking)}
                />
            )}

            {rescheduling ? (
                <RescheduleDemoModal
                    booking={rescheduling}
                    onClose={() => setRescheduling(null)}
                    onDone={() => {
                        setRescheduling(null);
                        reload();
                    }}
                />
            ) : null}
        </div>
    );
};

export default DemoStudents;
