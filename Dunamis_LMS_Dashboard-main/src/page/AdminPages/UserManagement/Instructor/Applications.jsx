import React, { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { toast } from "react-hot-toast";
import { useNavigate } from "react-router-dom";
import {
    deleteApplication,
    fetchAllApplications,
    invalidateApplications,
    updateApplicationStatus,
} from "../../../../redux/Intructor/teacherApplication";
import RefreshButton from "../../../../components/RefreshButton";
import CredentialModal from "./CredentialModal";
import HireInstructorModal from "./HireInstructorModal";
import { FaTrash } from "react-icons/fa";
import DataCards from "../../../../components/DataCards";
import PhoneList from "../../../../components/PhoneList";
import ListToolbar from "../../../../components/filters/ListToolbar";
import PersonAvatar from "../../../../components/cards/PersonAvatar";
import PersonCard from "../../../../components/cards/PersonCard";
import PhoneRow from "../../../../components/cards/PhoneRow";
import usePersistedState from "../../../../hooks/usePersistedState";
import { sessionStateKey } from "../../../../utils/authSession";
import { formatShortDate } from "../../../../utils/shortDate";

const SORT_OPTIONS = [
    { value: "", label: "Default order" },
    { value: "createdAt-desc", label: "Newest first" },
    { value: "createdAt-asc", label: "Oldest first" },
    { value: "name-asc", label: "Name A-Z" },
    { value: "name-desc", label: "Name Z-A" },
];

const STATUS_OPTIONS = ["new", "shortlisted", "interviewed", "selected", "rejected"];
const FILTER_FIELDS = [
    { key: "status", label: "Status", options: STATUS_OPTIONS },
    { key: "mode", label: "Mode", options: ["online", "offline", "hybrid"] },
];

const statusBadgeClasses = {
    new: "bg-sky-50 text-sky-700 ring-1 ring-sky-200",
    shortlisted: "bg-amber-50 text-amber-700 ring-1 ring-amber-200",
    interviewed: "bg-violet-50 text-violet-700 ring-1 ring-violet-200",
    selected: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200",
    rejected: "bg-rose-50 text-rose-700 ring-1 ring-rose-200",
};

const statusSelectClasses = {
    new: "border-sky-200 bg-sky-50 text-sky-700",
    shortlisted: "border-amber-200 bg-amber-50 text-amber-700",
    interviewed: "border-violet-200 bg-violet-50 text-violet-700",
    selected: "border-emerald-200 bg-emerald-50 text-emerald-700",
    rejected: "border-rose-200 bg-rose-50 text-rose-700",
};

const modeClasses = {
    online: "bg-emerald-50 text-emerald-700",
    offline: "bg-slate-100 text-slate-700",
    hybrid: "bg-purple-50 text-purple-700",
};

const getFullName = (name) =>
    typeof name === "object"
        ? `${name?.firstName || ""} ${name?.lastName || ""}`.trim()
        : name || "Unknown";

const applicationPath = (id) => `/applications/${id}`;

const Applications = () => {
    const navigate = useNavigate();
    const dispatch = useDispatch();
    const { allApplications, totalApplications, listLoading, error } = useSelector((state) => state.application);

    const [searchTerm, setSearchTerm] = usePersistedState(sessionStateKey("applicationsSearch"), "");
    const [sortOption, setSortOption] = usePersistedState(sessionStateKey("applicationsSort"), "");
    const [filters, setFilters] = usePersistedState(sessionStateKey("applicationsFilters"), { status: "", mode: "" });
    const [selectedInstructor, setSelectedInstructor] = useState(null);
    const [generatedPassword, setGeneratedPassword] = useState("");
    const [assignedEmployeeId, setAssignedEmployeeId] = useState("");
    const [deletingApplicationId, setDeletingApplicationId] = useState("");
    const [hiring, setHiring] = useState({ application: null, submitting: false });

    useEffect(() => {
        dispatch(fetchAllApplications());
    }, [dispatch]);

    const handleRefresh = () => {
        dispatch(invalidateApplications());
        dispatch(fetchAllApplications());
    };

    const filteredApplications = allApplications
        .filter((app) => {
            const fullName =
                typeof app?.name === "object"
                    ? `${app?.name?.firstName || ""} ${app?.name?.lastName || ""}`.toLowerCase()
                    : app?.name?.toLowerCase?.() || "";
            const email = app?.email?.toLowerCase() || "";
            const id = app?._id?.toLowerCase() || "";
            const term = searchTerm?.toLowerCase() || "";
            return fullName.includes(term) || email.includes(term) || id.includes(term);
        })
        .filter((app) => {
            if (filters.status && app.status !== filters.status) return false;
            if (filters.mode && app.mode !== filters.mode) return false;
            return true;
        })
        .map((app, index) => ({ ...app, mockId: `#APP-${1001 + index}` }));

    if (sortOption) {
        switch (sortOption) {
            case "name-asc":
                filteredApplications.sort((a, b) => {
                    const nameA = typeof a.name === "object" ? `${a.name.firstName} ${a.name.lastName}` : a.name;
                    const nameB = typeof b.name === "object" ? `${b.name.firstName} ${b.name.lastName}` : b.name;
                    return nameA.localeCompare(nameB);
                });
                break;
            case "name-desc":
                filteredApplications.sort((a, b) => {
                    const nameA = typeof a.name === "object" ? `${a.name.firstName} ${a.name.lastName}` : a.name;
                    const nameB = typeof b.name === "object" ? `${b.name.firstName} ${b.name.lastName}` : b.name;
                    return nameB.localeCompare(nameA);
                });
                break;
            case "createdAt-asc":
                filteredApplications.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
                break;
            case "createdAt-desc":
                filteredApplications.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
                break;
        }
    }

    const handleStatusChange = async (id, newStatus, hireDetails = {}) => {
        const selectedApp = allApplications.find((app) => app._id === id);
        if (newStatus === "selected" && !hireDetails.employeePrefix) {
            setHiring({ application: selectedApp, submitting: false });
            return;
        }
        const result = await dispatch(updateApplicationStatus({ id, status: newStatus, ...hireDetails }));
        if (result.meta.requestStatus === "rejected") {
            toast.error(result.payload || "Failed to update application status.");
            return;
        }
        if (newStatus === "selected" && selectedApp && result.meta.requestStatus === "fulfilled") {
            const password = result.payload?.generatedPassword;
            const employeeId = result.payload?.employeeId || "";
            if (!password) {
                toast.success(employeeId ? `Instructor account is ready (${employeeId}).` : "Instructor account is ready.");
                return;
            }
            setGeneratedPassword(password);
            setAssignedEmployeeId(employeeId);
            setSelectedInstructor(selectedApp);
        }
    };

    const handleDeleteApplication = async (row) => {
        const fullName = getFullName(row?.name);
        const linkedWarning =
            row?.status === "selected"
                ? "\n\nIf this application is already linked to an instructor, delete will be blocked. Delete the instructor from the Instructor tab instead."
                : "";
        const confirmed = window.confirm(`Delete application for ${fullName}? This cannot be undone.${linkedWarning}`);
        if (!confirmed) return;
        setDeletingApplicationId(row._id);
        try {
            await dispatch(deleteApplication(row._id)).unwrap();
            toast.success("Application deleted successfully.");
        } catch (deleteError) {
            toast.error(deleteError || "Failed to delete application.");
        } finally {
            setDeletingApplicationId("");
        }
    };

    const buildMenuItems = (row) => [
        {
            label: deletingApplicationId === row._id ? "Deleting…" : "Delete",
            icon: <FaTrash size={13} />,
            danger: true,
            disabled: deletingApplicationId === row._id,
            onClick: () => handleDeleteApplication(row),
        },
    ];

    const emptyMessage = error ? "Failed to load applications." : "No applications match the current search and filters.";

    const stats = [
        { label: "Total", value: totalApplications, tone: "from-slate-900 to-slate-700 text-white" },
        { label: "New", value: allApplications.filter((app) => app.status === "new").length, tone: "from-sky-100 to-white text-slate-900" },
        { label: "Shortlisted", value: allApplications.filter((app) => app.status === "shortlisted").length, tone: "from-amber-100 to-white text-slate-900" },
        { label: "Selected", value: allApplications.filter((app) => app.status === "selected").length, tone: "from-emerald-100 to-white text-slate-900" },
    ];

    return (
        <div className="sm:p-4">
            {listLoading && !allApplications.length ? (
                <p className="py-10 text-center text-slate-500">Loading applications…</p>
            ) : (
                <div>
                    {/* Stats */}
                    <div className="mb-4 grid grid-cols-4 gap-2 sm:mb-6 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
                        {stats.map((item) => (
                            <div
                                key={item.label}
                                className={`rounded-2xl border border-slate-200 bg-linear-to-br ${item.tone} flex flex-col-reverse px-2.5 py-2.5 text-center sm:block sm:rounded-[28px] sm:px-5 sm:py-5 sm:text-left sm:shadow-[0_18px_40px_-32px_rgba(15,23,42,0.45)]`}
                            >
                                <p className="truncate text-[11px] font-medium opacity-80 sm:text-sm">{item.label}</p>
                                <p className="text-lg font-semibold sm:mt-3 sm:text-3xl">{item.value}</p>
                            </div>
                        ))}
                    </div>

                    <ListToolbar
                        nouns={["application", "applications"]}
                        count={filteredApplications.length}
                        search={searchTerm}
                        onSearchChange={setSearchTerm}
                        sortOptions={SORT_OPTIONS}
                        sort={sortOption}
                        onSortChange={setSortOption}
                        fields={FILTER_FIELDS}
                        filters={filters}
                        onFiltersChange={(changed) => setFilters((prev) => ({ ...prev, ...changed }))}
                    >
                        <RefreshButton onRefresh={handleRefresh} busy={listLoading} />
                    </ListToolbar>

                    <PhoneList
                        key={JSON.stringify([searchTerm, sortOption, filters])}
                        label="Applications"
                        items={filteredApplications}
                        emptyMessage={emptyMessage}
                        renderRow={(row) => (
                            <PhoneRow
                                key={row._id}
                                to={applicationPath(row._id)}
                                title={getFullName(row.name)}
                                subtitle={
                                    <span className="normal-case">
                                        {row.yearOfExperience > 0 && `${row.yearOfExperience} ${row.yearOfExperience === 1 ? "yr" : "yrs"} • `}
                                        {row.areaOfExpertise || "Expertise not set"}
                                    </span>
                                }
                                menuItems={buildMenuItems(row)}
                                media={<PersonAvatar name={getFullName(row.name)} className="h-14 w-14 rounded-2xl text-base" />}
                            >
                                <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium capitalize ${statusBadgeClasses[row.status] || "bg-slate-100 text-slate-600"}`}>
                                    {row.status}
                                </span>
                                <span className="capitalize">{row.mode}</span>
                                <span className="ml-auto whitespace-nowrap">{formatShortDate(row.createdAt)}</span>
                            </PhoneRow>
                        )}
                    />

                    <div className="hidden sm:block">
                        <DataCards
                            data={filteredApplications}
                            selectable={false}
                            itemsPerPage={12}
                            emptyMessage={emptyMessage}
                            renderCard={(row) => {
                                const fullName = getFullName(row?.name);
                                return (
                                    <PersonCard
                                        name={fullName}
                                        subtitle={row.email}
                                        statusBadge={
                                            row.status
                                                ? {
                                                    label: row.status.charAt(0).toUpperCase() + row.status.slice(1),
                                                    className: statusBadgeClasses[row.status] || "bg-slate-100 text-slate-600",
                                                  }
                                                : undefined
                                        }
                                        meta={[
                                            { label: "App ID", value: row.mockId },
                                            { label: "Experience", value: row.yearOfExperience ? `${row.yearOfExperience} yrs` : "N/A" },
                                            { label: "Expertise", value: row.areaOfExpertise || "Not set" },
                                            {
                                                label: "Mode",
                                                value: row.mode,
                                                render: (v) => v ? (
                                                    <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-medium capitalize ${modeClasses[v] || "bg-slate-100 text-slate-700"}`}>
                                                        {v}
                                                    </span>
                                                ) : "N/A",
                                            },
                                        ]}
                                        onView={() => navigate(applicationPath(row._id))}
                                        primaryLabel="Review"
                                        menuItems={buildMenuItems(row)}
                                    >
                                        <div className="pb-1">
                                            <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">Application Status</p>
                                            <select
                                                value={row.status}
                                                disabled={row.status === "selected"}
                                                title={row.status === "selected" ? "Instructor selected — application cycle complete" : undefined}
                                                onClick={(e) => e.stopPropagation()}
                                                onChange={(e) => handleStatusChange(row._id, e.target.value)}
                                                className={`w-full rounded-xl border px-3 py-2 text-xs font-medium capitalize outline-hidden transition focus:ring-1 disabled:cursor-not-allowed ${
                                                    statusSelectClasses[row.status] || "border-slate-200 bg-white text-slate-700"
                                                }`}
                                            >
                                                {STATUS_OPTIONS.map((status) => (
                                                    <option key={status} value={status}>{status}</option>
                                                ))}
                                            </select>
                                            <p className="mt-1.5 text-[10px] text-slate-400">
                                                Applied: {new Date(row.createdAt).toLocaleDateString()}
                                            </p>
                                        </div>
                                    </PersonCard>
                                );
                            }}
                        />
                    </div>
                </div>
            )}

            {hiring.application && (
                <HireInstructorModal
                    application={hiring.application}
                    submitting={hiring.submitting}
                    onCancel={() => setHiring({ application: null, submitting: false })}
                    onConfirm={async (details) => {
                        setHiring((prev) => ({ ...prev, submitting: true }));
                        await handleStatusChange(hiring.application._id, "selected", details);
                        setHiring({ application: null, submitting: false });
                    }}
                />
            )}

            {selectedInstructor && (
                <CredentialModal
                    instructor={selectedInstructor}
                    password={generatedPassword}
                    employeeId={assignedEmployeeId}
                    onClose={() => { setSelectedInstructor(null); setAssignedEmployeeId(""); }}
                />
            )}
        </div>
    );
};

export default Applications;
