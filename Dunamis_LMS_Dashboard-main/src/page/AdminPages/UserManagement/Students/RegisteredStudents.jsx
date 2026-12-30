import React, { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useQueryClient } from "@tanstack/react-query";
import { updateUser } from "../../../../redux/User/UserSlice";
import toast from "react-hot-toast";
import { FaArchive, FaBan, FaClipboard, FaEnvelope, FaFlag, FaPhone, FaTrash, FaUserSlash } from "react-icons/fa";
import Swal from "sweetalert2";
import dayjs from "dayjs";
import { getStoredToken, sessionStateKey } from "../../../../utils/authSession";
import ActionProgressBar from "../../../../components/ActionProgressBar";
import SavingOverlay from "../../../../components/SavingOverlay";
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
import { resolveImageUrl } from "../../../../utils/resolveImageUrl";
import { useDeleteStudent, useStudentsByType, useUpdateStudent, studentKeys } from "../../../../hooks/useStudents";
import { hasFullAccess } from "../../../../utils/permissions";
import usePersistedState from "../../../../hooks/usePersistedState";
import { exportToExcel } from "../../../../utils/exportToExcel";
import { formatLastLogin, lastLoginTitle } from "../../../../utils/lastLogin";
import { formatShortDate } from "../../../../utils/shortDate";
import RegisteredStudentPanel from "./RegisteredStudentPanel";

const SORT_OPTIONS = [
    { value: "", label: "Default order" },
    { value: "date-desc", label: "Newest first" },
    { value: "date-asc", label: "Oldest first" },
    { value: "name-asc", label: "Name A-Z" },
    { value: "name-desc", label: "Name Z-A" },
];

const FOLLOW_UP_KEYS = ["followUp1", "followUp2", "followUp3"];
const FOLLOW_UP_FIELDS = [
    { key: "followUp1", label: "1st follow-up" },
    { key: "followUp2", label: "2nd follow-up" },
    { key: "followUp3", label: "3rd follow-up" },
];
const FOLLOW_UP_OPTIONS = [
    { value: "pending", label: "Pending" },
    { value: "contacted", label: "Contacted" },
    { value: "completed", label: "Completed" },
];
const FOLLOW_UP_LABELS = { pending: "Pending", contacted: "Contacted", completed: "Completed" };
const FILTER_FIELDS = [
    { key: "status", label: "Account status", options: ["Active", "Inactive"] },
    {
        key: "followUp",
        label: "Follow-up",
        options: FOLLOW_UP_OPTIONS.map(({ value, label }) => ({ value, label: `Follow-up ${label.toLowerCase()}` })),
    },
    { keys: ["dateFrom", "dateTo"], label: "Registered", type: "dates" },
];
const PAGE_SIZE_OPTIONS = [12, 24, 48, 96];

const normFollowUp = (value) => (value === "complete" ? "completed" : value || "pending");
const formatDate = (date) => (date ? dayjs(date).format("DD MMM YYYY") : "—");

const FollowUpSelect = ({ value, locked, saving, onChange }) => (
    <select
        value={value}
        disabled={locked || saving}
        onChange={(e) => onChange(e.target.value)}
        onClick={(e) => e.stopPropagation()}
        className={`w-full rounded-xl border px-2 py-2 text-xs font-medium transition-colors focus:outline-hidden ${
            locked
                ? "cursor-not-allowed border-slate-100 bg-slate-50 text-slate-400"
                : "border-slate-200 bg-white text-slate-700 focus:border-orange-400"
        }`}
    >
        {FOLLOW_UP_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
        ))}
    </select>
);

const ResponseInput = ({ value, saving, onCommit }) => {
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
            placeholder="Add a note…"
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
            onClick={(e) => e.stopPropagation()}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 transition-colors placeholder:text-slate-300 focus:border-orange-400 focus:outline-hidden disabled:opacity-50"
        />
    );
};

const RegisteredStudents = () => {
    const dispatch = useDispatch();
    const queryClient = useQueryClient();
    const [searchTerm, setSearchTerm] = usePersistedState(sessionStateKey("registeredStudentsSearch"), "");
    const { data: studentsByType, isLoading, isFetching, error, refetch } = useStudentsByType();
    const updateMutation = useUpdateStudent();
    const deleteMutation = useDeleteStudent();
    const authToken = useSelector((state) => state.auth.token);
    const canDeleteAccounts = hasFullAccess(useSelector((state) => state.auth.user));
    const token = authToken || getStoredToken();

    const [view, setView] = usePersistedState("registeredStudentsView", "cards");
    const [pageSize, setPageSize] = usePersistedState("registeredStudentsPageSize", 12);
    const [selectedIds, setSelectedIds] = useState([]);
    const [exporting, setExporting] = useState(false);
    const [sortOption, setSortOption] = usePersistedState(sessionStateKey("registeredStudentsSort"), "");
    const [filters, setFilters] = usePersistedState(sessionStateKey("registeredStudentsFilters"), { status: "", followUp: "", dateFrom: "", dateTo: "" });
    const [processingAction, setProcessingAction] = useState(null);
    // `visit` remounts the panel on every opening, so it never starts with old edits.
    const [panel, setPanel] = useState({ open: false, student: null, visit: 0 });

    const getErrorMessage = (err, fallback) => {
        if (typeof err === "string") return err;
        return err?.message || err?.error || err?.data?.message || fallback;
    };

    // Only a bare sign-up can be deleted; the server re-checks (pending payments too).
    const withHistory = new Set(
        [...(studentsByType?.enrolled || []), ...(studentsByType?.demo || [])].map((s) => s._id)
    );

    const allStudents = (studentsByType?.registered || []).map((s, index) => ({
        _id: s._id,
        userDocId: s.userId?._id,
        studentId: `#STU-${index + 1000}`,
        name: `${s.userId?.name?.firstName || ""} ${s.userId?.name?.lastName || ""}`.trim() || "—",
        email: s.userId?.email || "",
        phone: s.userId?.mobileNo != null ? String(s.userId.mobileNo) : "",
        avatar: resolveImageUrl(s.userId?.image, "/profile-photo.png"),
        photo: resolveImageUrl(s.userId?.image, ""),
        registeredAt: s.userId?.createdAt ? new Date(s.userId.createdAt) : null,
        lastLoginAt: s.userId?.lastLoginAt || null,
        accountStatus: (s.userId?.accountStatus || "active").toLowerCase(),
        followUps: {
            followUp1: normFollowUp(s.followUps?.followUp1),
            followUp2: normFollowUp(s.followUps?.followUp2),
            followUp3: normFollowUp(s.followUps?.followUp3),
        },
        response: s.followUps?.response || "",
        signUpOnly: !withHistory.has(s._id),
    }));

    let students = [...allStudents];

    if (filters.status) {
        const wanted = filters.status === "Active" ? "active" : "inactive";
        students = students.filter((s) => s.accountStatus === wanted);
    }
    if (filters.followUp) {
        students = students.filter((s) =>
            FOLLOW_UP_KEYS.some((key) => s.followUps[key] === filters.followUp)
        );
    }
    if (filters.dateFrom) {
        const from = new Date(filters.dateFrom);
        students = students.filter((s) => s.registeredAt && s.registeredAt >= from);
    }
    if (filters.dateTo) {
        const to = new Date(`${filters.dateTo}T23:59:59`);
        students = students.filter((s) => s.registeredAt && s.registeredAt <= to);
    }

    const query = searchTerm.trim().toLowerCase();
    const filteredStudents = query
        ? students.filter((s) =>
              [s.name, s.email, s.phone].some((v) => v.toLowerCase().includes(query))
          )
        : students;

    if (sortOption) {
        switch (sortOption) {
            case "name-asc": filteredStudents.sort((a, b) => a.name.localeCompare(b.name)); break;
            case "name-desc": filteredStudents.sort((a, b) => b.name.localeCompare(a.name)); break;
            case "date-asc": filteredStudents.sort((a, b) => (a.registeredAt || 0) - (b.registeredAt || 0)); break;
            case "date-desc": filteredStudents.sort((a, b) => (b.registeredAt || 0) - (a.registeredAt || 0)); break;
        }
    }

    const rowSaving = (row) =>
        updateMutation.isPending && updateMutation.variables?.id === row._id;

    const saveFollowUp = (row, key, value) =>
        updateMutation.mutate({ id: row._id, payload: { followUps: { [key]: value } } });

    const saveResponse = (row, value) =>
        updateMutation.mutate({ id: row._id, payload: { followUps: { response: value } } });

    const copyText = (text, successMsg) =>
        navigator.clipboard.writeText(text)
            .then(() => toast.success(successMsg))
            .catch(() => toast.error("Failed to copy!"));

    const handleCopyDetails = (rows) => {
        if (!rows.length) return toast.error("No student data to copy!");
        const details = rows
            .map(
                (s) => `Name: ${s.name}
Email: ${s.email}
Mobile: ${s.phone || "N/A"}
Registered: ${formatDate(s.registeredAt)}
Last Login: ${formatLastLogin(s.lastLoginAt)}
Follow-up 1: ${FOLLOW_UP_LABELS[s.followUps.followUp1]}
Follow-up 2: ${FOLLOW_UP_LABELS[s.followUps.followUp2]}
Follow-up 3: ${FOLLOW_UP_LABELS[s.followUps.followUp3]}
Response: ${s.response || "—"}
Status: ${s.accountStatus === "active" ? "Active" : "Inactive"}`
            )
            .join("\n\n---\n\n");
        copyText(details, "Student details copied to clipboard!");
    };

    const EXPORT_COLUMNS = [
        { header: "Name", value: (r) => r.name, width: 24 },
        { header: "Email", value: (r) => r.email, width: 30 },
        { header: "Phone", value: (r) => r.phone, width: 16 },
        { header: "Registered", value: (r) => formatDate(r.registeredAt), width: 14 },
        { header: "Last Login", value: (r) => formatLastLogin(r.lastLoginAt), width: 18 },
        { header: "Follow-up 1", value: (r) => FOLLOW_UP_LABELS[r.followUps.followUp1] },
        { header: "Follow-up 2", value: (r) => FOLLOW_UP_LABELS[r.followUps.followUp2] },
        { header: "Follow-up 3", value: (r) => FOLLOW_UP_LABELS[r.followUps.followUp3] },
        { header: "Response", value: (r) => r.response, width: 32 },
        { header: "Status", value: (r) => (r.accountStatus === "active" ? "Active" : "Inactive") },
    ];

    const runExport = async (rows) => {
        if (!rows.length) return toast.error("Nothing to export");
        setExporting(true);
        try {
            await exportToExcel({
                fileName: `registered-students-${dayjs().format("YYYY-MM-DD")}`,
                sheetName: "Registered Students",
                columns: EXPORT_COLUMNS,
                rows,
            });
            toast.success(`Exported ${rows.length} student${rows.length === 1 ? "" : "s"}`);
        } catch {
            toast.error("Export failed");
        } finally {
            setExporting(false);
        }
    };

    const handleStudentAction = async (row, actionLabel) => {
        const actionKey = `${row._id}-${actionLabel.toLowerCase()}`;
        setProcessingAction({
            key: actionKey,
            label: `${actionLabel} request for ${row.name} is being processed...`,
        });
        const toastId = toast.loading(`${actionLabel} request started for ${row.name}`);

        try {
            if (actionLabel === "Disable") {
                const nextStatus = row.accountStatus === "active" ? "inactive" : "active";
                await dispatch(updateUser({
                    id: row.userDocId,
                    userData: { accountStatus: nextStatus },
                    token,
                })).unwrap();
                queryClient.invalidateQueries({ queryKey: studentKeys.all });
                toast.dismiss(toastId);
                await Swal.fire({
                    icon: "success",
                    title: "Student status updated",
                    text: `${row.name} is now ${nextStatus === "active" ? "enabled" : "disabled"}.`,
                    confirmButtonColor: "#0f172a",
                });
                return;
            }
            await new Promise((resolve) => setTimeout(resolve, 900));
            toast.dismiss(toastId);
            await Swal.fire({
                icon: "info",
                title: `${actionLabel} not available yet`,
                text: `${actionLabel} for ${row.name} is not connected to the backend yet.`,
                confirmButtonColor: "#0f172a",
            });
        } catch (err) {
            toast.dismiss(toastId);
            await Swal.fire({
                icon: "error",
                title: "Action failed",
                text: getErrorMessage(err, `We could not process ${actionLabel.toLowerCase()} for ${row.name}.`),
                confirmButtonColor: "#dc2626",
            });
        } finally {
            setProcessingAction(null);
        }
    };

    const handleDeleteAccount = async (row) => {
        const { isConfirmed } = await Swal.fire({
            icon: "warning",
            title: "Delete this account?",
            text: `This permanently removes the sign-up and login for ${row.name} (${row.email || "no email"}). It can't be undone. Use it for accounts made by mistake, e.g. an instructor who signed up as a learner — their email is then free to hire them.`,
            showCancelButton: true,
            confirmButtonText: "Delete account",
            confirmButtonColor: "#dc2626",
            focusCancel: true,
        });
        if (!isConfirmed) return;

        setProcessingAction({ key: `${row._id}-delete`, label: `Deleting ${row.name}'s account...` });
        try {
            await deleteMutation.mutateAsync(row._id);
            setSelectedIds((prev) => prev.filter((id) => id !== row._id));
            toast.success(`${row.name}'s account deleted`);
        } catch (err) {
            await Swal.fire({
                icon: "error",
                title: "Couldn't delete",
                text: [getErrorMessage(err, `We could not delete ${row.name}'s account.`), err?.response?.data?.hint]
                    .filter(Boolean)
                    .join(" "),
                confirmButtonColor: "#dc2626",
            });
        } finally {
            setProcessingAction(null);
        }
    };

    const buildMenuItems = (row) => [
        {
            label: "Copy Email",
            icon: <FaEnvelope size={13} />,
            disabled: !row.email,
            onClick: () => copyText(row.email, "Email copied!"),
        },
        {
            label: "Copy Phone",
            icon: <FaPhone size={13} />,
            disabled: !row.phone,
            onClick: () => copyText(row.phone, "Phone number copied!"),
        },
        {
            label: "Copy All Details",
            icon: <FaClipboard size={13} />,
            onClick: () => handleCopyDetails([row]),
        },
        {
            label: row.accountStatus === "active" ? "Disable" : "Enable",
            icon: <FaUserSlash size={13} />,
            disabled: Boolean(processingAction),
            onClick: () => handleStudentAction(row, "Disable"),
        },
        {
            label: "Block",
            icon: <FaBan size={13} />,
            disabled: Boolean(processingAction),
            onClick: () => handleStudentAction(row, "Block"),
        },
        {
            label: "Archive",
            icon: <FaArchive size={13} />,
            disabled: Boolean(processingAction),
            onClick: () => handleStudentAction(row, "Archive"),
        },
        {
            label: "Report",
            icon: <FaFlag size={13} />,
            disabled: Boolean(processingAction),
            onClick: () => handleStudentAction(row, "Report"),
        },
        ...(canDeleteAccounts
            ? [{
                label: row.signUpOnly ? "Delete account" : "Delete — has bookings",
                icon: <FaTrash size={13} />,
                danger: true,
                disabled: Boolean(processingAction) || !row.signUpOnly,
                onClick: () => handleDeleteAccount(row),
            }]
            : []),
    ];

    const statusBadge = (row) =>
        row.accountStatus === "active"
            ? { label: "Active", className: "bg-emerald-50 text-emerald-600", dot: true, dotClass: "bg-emerald-500" }
            : { label: "Inactive", className: "bg-rose-50 text-rose-600", dot: true, dotClass: "bg-rose-500" };

    const renderFollowUpBlock = (row) => (
        <div onClick={(e) => e.stopPropagation()} className="border-t border-slate-100 pt-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Follow-ups</p>
            <div className="mt-1.5 grid grid-cols-3 gap-2">
                {FOLLOW_UP_KEYS.map((key, i) => (
                    <div key={key}>
                        <p className="mb-1 text-[10px] text-slate-400">{["1st", "2nd", "3rd"][i]}</p>
                        <FollowUpSelect
                            value={row.followUps[key]}
                            locked={row.followUps[key] === "completed"}
                            saving={rowSaving(row)}
                            onChange={(value) => saveFollowUp(row, key, value)}
                        />
                    </div>
                ))}
            </div>
            <p className="mt-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400">Response</p>
            <div className="mt-1.5">
                <ResponseInput
                    value={row.response}
                    saving={rowSaving(row)}
                    onCommit={(value) => saveResponse(row, value)}
                />
            </div>
        </div>
    );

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
            key: "phone",
            header: "Phone",
            minWidth: "130px",
            nowrap: true,
            render: (_, row) => row.phone || "—",
        },
        {
            key: "registeredAt",
            header: "Registered",
            minWidth: "120px",
            nowrap: true,
            render: (_, row) => formatDate(row.registeredAt),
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
        ...FOLLOW_UP_KEYS.map((key, i) => ({
            key,
            header: `Follow-up ${i + 1}`,
            minWidth: "130px",
            render: (_, row) => (
                <FollowUpSelect
                    value={row.followUps[key]}
                    locked={row.followUps[key] === "completed"}
                    saving={rowSaving(row)}
                    onChange={(value) => saveFollowUp(row, key, value)}
                />
            ),
        })),
        {
            key: "response",
            header: "Response",
            minWidth: "200px",
            render: (_, row) => (
                <ResponseInput
                    value={row.response}
                    saving={rowSaving(row)}
                    onCommit={(value) => saveResponse(row, value)}
                />
            ),
        },
        {
            key: "status",
            header: "Status",
            minWidth: "100px",
            nowrap: true,
            render: (_, row) => {
                const badge = statusBadge(row);
                return (
                    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium ${badge.className}`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${badge.dotClass}`} />
                        {badge.label}
                    </span>
                );
            },
        },
        {
            key: "actions",
            header: "",
            minWidth: "70px",
            render: (_, row) => <RowActionsMenu items={buildMenuItems(row)} title={row.name} />,
        },
    ];

    const openStudent = (student) => setPanel((prev) => ({ open: true, student, visit: prev.visit + 1 }));
    const panelStudent = allStudents.find((s) => s._id === panel.student?._id) || panel.student;

    const selectedRows = filteredStudents.filter((r) => selectedIds.includes(r._id));

    const sharedListProps = {
        data: filteredStudents,
        itemsPerPage: pageSize,
        itemsPerPageOptions: PAGE_SIZE_OPTIONS,
        onItemsPerPageChange: setPageSize,
        onSelectionChange: setSelectedIds,
        emptyMessage: "No registered students found.",
        onCopyDetails: handleCopyDetails,
    };

    return (
        <div>
            <ActionProgressBar active={Boolean(processingAction)} label={processingAction?.label} />
            <SavingOverlay show={updateMutation.isPending || Boolean(processingAction?.key?.endsWith("-disable"))} />

            <ListToolbar
                nouns={["student", "students"]}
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
                    title="Registered students"
                    count={filteredStudents.length}
                    onRefresh={refetch}
                    refreshing={isFetching}
                    onExport={() => runExport(filteredStudents)}
                    exporting={exporting}
                >
                    <ViewToggle view={view} onChange={setView} />
                    <ExportMenu
                        onExportAll={() => runExport(filteredStudents)}
                        onExportSelected={() => runExport(selectedRows)}
                        totalCount={filteredStudents.length}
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
                        label="Registered students"
                        items={filteredStudents}
                        emptyMessage="No registered students found."
                        renderRow={(row) => {
                            const badge = statusBadge(row);
                            const done = FOLLOW_UP_KEYS.filter((key) => row.followUps[key] === "completed").length;
                            return (
                                <PhoneRow
                                    key={row._id}
                                    onClick={() => openStudent(row)}
                                    title={row.name}
                                    subtitle={<span className="normal-case">{row.email || row.phone}</span>}
                                    menuItems={buildMenuItems(row)}
                                    media={<PersonAvatar src={row.photo} name={row.name} className="h-14 w-14 rounded-2xl text-base" />}
                                >
                                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${badge.className}`}>{badge.label}</span>
                                    <span className="whitespace-nowrap">Follow-ups {done}/3</span>
                                    <span className="ml-auto whitespace-nowrap">{formatShortDate(row.registeredAt)}</span>
                                </PhoneRow>
                            );
                        }}
                    />

                    <div className="hidden sm:block">
                        {view === "cards" ? (
                            <DataCards
                                {...sharedListProps}
                                renderCard={(row, { selected, onSelect }) => (
                                    <PersonCard
                                        avatarSrc={row.avatar || undefined}
                                        name={row.name}
                                        subtitle={row.email}
                                        statusBadge={statusBadge(row)}
                                        meta={[
                                            { label: "Student ID", value: row.studentId },
                                            { label: "Mobile", value: row.phone || "N/A" },
                                            { label: "Registered", value: formatDate(row.registeredAt) },
                                            { label: "Last Login", value: formatLastLogin(row.lastLoginAt) },
                                        ]}
                                        onView={() => handleCopyDetails([row])}
                                        primaryLabel="Copy Details"
                                        menuItems={buildMenuItems(row)}
                                        selected={selected}
                                        onSelect={onSelect}
                                    >
                                        {renderFollowUpBlock(row)}
                                    </PersonCard>
                                )}
                            />
                        ) : (
                            <DataTable {...sharedListProps} columns={tableColumns} />
                        )}
                    </div>
                </>
            )}

            {panelStudent && (
                <RegisteredStudentPanel
                    key={panel.visit}
                    student={panelStudent}
                    followUpFields={FOLLOW_UP_FIELDS}
                    followUpOptions={FOLLOW_UP_OPTIONS}
                    open={panel.open}
                    onClose={() => setPanel((prev) => ({ ...prev, open: false }))}
                />
            )}
        </div>
    );
};

export default RegisteredStudents;
