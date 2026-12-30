import React, { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
    assignEnquiry,
    getAllEnquiries,
    respondEnquiry,
} from "../../redux/Enquiry/EnquirySlice";
import {
    getAllCallbackRequests,
    updateCallbackRequestStatus,
} from "../../redux/CallbackRequest/CallbackRequestSlice";
import { fetchAdmins } from "../../redux/Admin/AdminSlice";
import DataCards from "../../components/DataCards";
import PersonCard from "../../components/cards/PersonCard";
import PageHeader from "../../components/PageHeader";
import PageTabBar from "../../components/PageTabBar";
import ListToolbar from "../../components/filters/ListToolbar";
import usePersistedState from "../../hooks/usePersistedState";
import { sessionStateKey } from "../../utils/authSession";

const SORT_OPTIONS = [
    { value: "", label: "Default order" },
    { value: "date-desc", label: "Newest first" },
    { value: "date-asc", label: "Oldest first" },
    { value: "name-asc", label: "Name A-Z" },
    { value: "name-desc", label: "Name Z-A" },
];

const STATUS_OPTIONS = [
    { value: "new", label: "New" },
    { value: "in-progress", label: "In Progress" },
    { value: "resolved", label: "Resolved" },
];

const statusBadgeClasses = {
    new: "bg-sky-50 text-sky-700 ring-1 ring-sky-200",
    "in-progress": "bg-amber-50 text-amber-700 ring-1 ring-amber-200",
    resolved: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200",
    archived: "bg-slate-100 text-slate-600",
};

const callbackStatusBadgeClasses = {
    new: "bg-sky-50 text-sky-700 ring-1 ring-sky-200",
    contacted: "bg-amber-50 text-amber-700 ring-1 ring-amber-200",
    closed: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200",
};

const TABS = [
    { id: "General Enquiries", label: "Enquiries" },
    { id: "Callback Requests", label: "Callback requests" },
];

const EnquiriesPage = () => {
    const dispatch = useDispatch();
    const { enquiries, loading, error, listStatus: enquiryListStatus } = useSelector((state) => state.enquiry);
    const { admins, listStatus: adminListStatus } = useSelector((state) => state.admin);
    const {
        callbackRequests,
        loading: callbackLoading,
        error: callbackError,
        listStatus: callbackListStatus,
    } = useSelector((state) => state.callbackRequest);

    const [activeTab, setActiveTab] = usePersistedState(sessionStateKey("enquiriesTab"), "General Enquiries");
    const [searchTerm, setSearchTerm] = usePersistedState(sessionStateKey("enquiriesSearch"), "");
    const [sortOption, setSortOption] = usePersistedState(sessionStateKey("enquiriesSort"), "");
    const [statusFilter, setStatusFilter] = usePersistedState(sessionStateKey("enquiriesStatus"), "");

    const [modalOpen, setModalOpen] = useState(false);
    const [selectedEnquiry, setSelectedEnquiry] = useState(null);
    const [assignTo, setAssignTo] = useState("");
    const [response, setResponse] = useState("");

    useEffect(() => {
        if (enquiryListStatus === "idle") dispatch(getAllEnquiries());
        if (adminListStatus === "idle") dispatch(fetchAdmins());
        if (callbackListStatus === "idle") dispatch(getAllCallbackRequests());
    }, [enquiryListStatus, adminListStatus, callbackListStatus, dispatch]);

    const openModal = (enquiry) => {
        setSelectedEnquiry(enquiry);
        setAssignTo(enquiry.assignedTo?._id || "");
        setResponse(enquiry.response?.message || "");
        setModalOpen(true);
    };

    const closeModal = () => {
        setModalOpen(false);
        setSelectedEnquiry(null);
        setAssignTo("");
        setResponse("");
    };

    const saveChanges = () => {
        if (selectedEnquiry) {
            if (assignTo) dispatch(assignEnquiry({ id: selectedEnquiry._id, adminId: assignTo }));
            if (response.trim()) dispatch(respondEnquiry({ id: selectedEnquiry._id, message: response }));
        }
        closeModal();
    };

    let filteredData = enquiries.filter((item) =>
        item.name?.toLowerCase().includes(searchTerm.toLowerCase())
    );

    if (statusFilter) {
        filteredData = filteredData.filter(
            (item) => item.status?.toLowerCase() === statusFilter.toLowerCase()
        );
    }

    if (sortOption) {
        switch (sortOption) {
            case "name-asc": filteredData.sort((a, b) => (a.name || "").localeCompare(b.name || "")); break;
            case "name-desc": filteredData.sort((a, b) => (b.name || "").localeCompare(a.name || "")); break;
            case "date-asc": filteredData.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt)); break;
            case "date-desc": filteredData.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)); break;
        }
    }

    return (
        <div className="min-h-screen sm:bg-slate-50/40 sm:p-6">
            <PageHeader
                eyebrow="Support"
                title="Enquiries"
                description="Manage and respond to incoming enquiries."
            />

            <div className="mb-4">
                <PageTabBar tabs={TABS} activeTab={activeTab} onChange={setActiveTab} />
            </div>

            {activeTab === "General Enquiries" && (
            <>
            <ListToolbar
                nouns={["enquiry", "enquiries"]}
                count={filteredData.length}
                search={searchTerm}
                onSearchChange={setSearchTerm}
                sortOptions={SORT_OPTIONS}
                sort={sortOption}
                onSortChange={setSortOption}
                fields={[{ key: "status", label: "Status", options: STATUS_OPTIONS }]}
                filters={{ status: statusFilter }}
                onFiltersChange={({ status }) => setStatusFilter(status)}
            />

            {loading && !enquiries.length ? (
                <div className="rounded-[30px] border border-slate-200 bg-white px-6 py-16 text-center">
                    <p className="text-sm text-slate-500">Loading enquiries…</p>
                </div>
            ) : error ? (
                <div className="rounded-[30px] border border-rose-200 bg-rose-50 px-6 py-8 text-center">
                    <p className="text-sm text-rose-600">Error: {error}</p>
                </div>
            ) : (
                <DataCards
                    data={filteredData}
                    selectable={false}
                    itemsPerPage={12}
                    emptyMessage="No enquiries found."
                    renderCard={(row) => {
                        const assignedName = row.assignedTo?.userId?.name
                            ? `${row.assignedTo.userId.name.firstName} ${row.assignedTo.userId.name.lastName}`
                            : "Unassigned";

                        return (
                            <PersonCard
                                avatarSrc={row.avatar || undefined}
                                name={row.name || "Unknown"}
                                subtitle={row.email}
                                statusBadge={
                                    row.status
                                        ? {
                                            label: row.status.charAt(0).toUpperCase() + row.status.slice(1).replace("-", " "),
                                            className: statusBadgeClasses[row.status] || "bg-slate-100 text-slate-600",
                                            dot: true,
                                            dotClass: "bg-current",
                                          }
                                        : undefined
                                }
                                meta={[
                                    { label: "Subject", value: row.subject || "N/A" },
                                    { label: "Date", value: new Date(row.createdAt).toLocaleDateString() },
                                    { label: "Assigned To", value: assignedName },
                                    { label: "Response", value: row.response?.message || "—" },
                                ]}
                                onView={() => openModal(row)}
                                primaryLabel="Respond"
                            >
                                {/* Message preview */}
                                {row.message && (
                                    <div className="pb-1">
                                        <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">Message</p>
                                        <p className="line-clamp-2 text-xs text-slate-600">{row.message}</p>
                                    </div>
                                )}
                            </PersonCard>
                        );
                    }}
                />
            )}
            </>
            )}

            {activeTab === "Callback Requests" && (
                callbackLoading ? (
                    <div className="rounded-[30px] border border-slate-200 bg-white px-6 py-16 text-center">
                        <p className="text-sm text-slate-500">Loading callback requests…</p>
                    </div>
                ) : callbackError ? (
                    <div className="rounded-[30px] border border-rose-200 bg-rose-50 px-6 py-8 text-center">
                        <p className="text-sm text-rose-600">Error: {callbackError}</p>
                    </div>
                ) : (
                    <DataCards
                        data={callbackRequests}
                        selectable={false}
                        itemsPerPage={12}
                        emptyMessage="No callback requests yet."
                        renderCard={(row) => (
                            <PersonCard
                                name={row.name || "Unknown"}
                                subtitle={row.phone}
                                statusBadge={{
                                    label: row.status.charAt(0).toUpperCase() + row.status.slice(1),
                                    className: callbackStatusBadgeClasses[row.status] || "bg-slate-100 text-slate-600",
                                    dot: true,
                                    dotClass: "bg-current",
                                }}
                                meta={[
                                    { label: "Course", value: row.courseId?.name || "N/A" },
                                    { label: "Preferred Time", value: row.preferredTime || "Any" },
                                    { label: "Requested", value: new Date(row.createdAt).toLocaleDateString() },
                                ]}
                                menuItems={[
                                    {
                                        label: "Mark Contacted",
                                        disabled: row.status === "contacted",
                                        onClick: () => dispatch(updateCallbackRequestStatus({ id: row._id, status: "contacted" })),
                                    },
                                    {
                                        label: "Mark Closed",
                                        disabled: row.status === "closed",
                                        onClick: () => dispatch(updateCallbackRequestStatus({ id: row._id, status: "closed" })),
                                    },
                                ]}
                            />
                        )}
                    />
                )
            )}

            {/* Assign & Respond Modal */}
            {modalOpen && (
                <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 px-3 py-4 sm:items-center sm:px-4 motion-safe:animate-fade-in">
                    <div className="my-auto w-full max-w-sm overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl motion-safe:animate-modal-in">
                        <p className="text-xs font-semibold uppercase tracking-widest text-orange-500">Enquiry</p>
                        <h3 className="mt-1 text-lg font-bold text-slate-900">Assign & Respond</h3>

                        <div className="mt-5 mb-4">
                            <label className="mb-1.5 block text-sm font-medium text-slate-700">Assign To</label>
                            <select
                                value={assignTo}
                                onChange={(e) => setAssignTo(e.target.value)}
                                className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm transition focus:border-orange-400 focus:outline-hidden focus:ring-2 focus:ring-orange-100"
                            >
                                <option value="">Select admin</option>
                                {admins?.map((admin) => (
                                    <option key={admin._id} value={admin._id}>
                                        {admin.userId?.name?.firstName} {admin.userId?.name?.lastName}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="mb-4">
                            <label className="mb-1.5 block text-sm font-medium text-slate-700">Response</label>
                            <textarea
                                value={response}
                                onChange={(e) => setResponse(e.target.value)}
                                rows={4}
                                placeholder="Enter your response here"
                                className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm transition focus:border-orange-400 focus:outline-hidden focus:ring-2 focus:ring-orange-100"
                            />
                        </div>

                        <div className="flex gap-3">
                            <button
                                type="button"
                                onClick={closeModal}
                                className="flex-1 rounded-2xl border border-slate-200 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={saveChanges}
                                className="flex-1 rounded-2xl bg-[#FF6B35] py-2.5 text-sm font-semibold text-white transition hover:bg-[#fd5a1f]"
                            >
                                Save
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default EnquiriesPage;
