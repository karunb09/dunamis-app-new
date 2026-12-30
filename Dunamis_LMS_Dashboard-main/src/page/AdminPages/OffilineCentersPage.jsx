import React, { useEffect } from "react";
import { FaMapMarkerAlt, FaClock, FaUsers, FaCity, FaPlus } from "react-icons/fa";
import { FiEdit2, FiTrash2 } from "react-icons/fi";
import { useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { fetchAllBranches, deleteBranch } from "../../redux/Branch/branchSlice";
import Swal from "sweetalert2";
import toast from "react-hot-toast";
import { resolveImageUrl } from "../../utils/resolveImageUrl";
import PageHeader, { HeaderButton } from "../../components/PageHeader";
import PageTabBar from "../../components/PageTabBar";
import RowActionsMenu from "../../components/RowActionsMenu";
import ListToolbar from "../../components/filters/ListToolbar";
import DataCards from "../../components/DataCards";
import usePersistedState from "../../hooks/usePersistedState";
import { sessionStateKey } from "../../utils/authSession";

const TABS = ["Active", "Drafts"];
const SORT_OPTIONS = [
    { value: "", label: "Default order" },
    { value: "name-asc", label: "Name A-Z" },
    { value: "name-desc", label: "Name Z-A" },
    { value: "createdAt-desc", label: "Newest first" },
    { value: "createdAt-asc", label: "Oldest first" },
];

const slugify = (text) => (text || "").toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");

const getBranchFallbackImage = (branchName = "Branch") =>
    `https://api.dicebear.com/9.x/shapes/svg?seed=${encodeURIComponent(branchName)}`;

const getBranchCityName = (branch) =>
    branch?.city?.cityName || branch?.city?.name || "City not assigned";

const getBranchTimings = (branch) =>
    Array.isArray(branch?.branchTimings) && branch.branchTimings.length === 2
        ? branch.branchTimings.join(" - ")
        : "Hours not set";

const BranchCard = ({ branch, selected, onSelect, onView, onEdit, onDelete }) => {
    return (
        <div
            className={`group flex flex-col overflow-hidden rounded-[24px] border bg-white shadow-[0_4px_16px_-8px_rgba(15,23,42,0.10)] transition-shadow hover:shadow-[0_12px_32px_-8px_rgba(15,23,42,0.16)] ${
                selected ? "border-orange-300 ring-1 ring-orange-200" : "border-slate-200"
            }`}
        >
            <div className="relative h-28 bg-slate-100 sm:h-40">
                <img
                    src={resolveImageUrl(branch.branchImage, getBranchFallbackImage(branch.branchName || "Branch"))}
                    alt={branch.branchName || "Branch"}
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-linear-to-t from-black/55 via-black/10 to-transparent" />

                <input
                    type="checkbox"
                    checked={selected}
                    onChange={onSelect}
                    className="absolute left-4 top-4 z-10 h-4 w-4 cursor-pointer rounded-sm border-white/60 accent-orange-500"
                    aria-label={`Select ${branch.branchName || "branch"}`}
                />

                <div className="absolute right-3 top-3 z-10">
                    <RowActionsMenu
                        title={branch.branchName}
                        items={[
                            { label: "Edit", icon: <FiEdit2 size={15} />, onClick: onEdit },
                            { label: "Delete", icon: <FiTrash2 size={15} />, danger: true, onClick: onDelete },
                        ]}
                        buttonClassName="h-10 w-10 rounded-full bg-white/90 text-slate-600 shadow-xs hover:bg-white hover:text-slate-900"
                    />
                </div>

                <span
                    className={`absolute bottom-3 left-4 z-10 rounded-full px-2.5 py-1 text-xs font-medium capitalize ring-1 ${
                        branch.status === "active"
                            ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                            : "bg-amber-50 text-amber-700 ring-amber-200"
                    }`}
                >
                    {branch.status || "draft"}
                </span>
            </div>

            <div className="flex flex-1 flex-col p-4 sm:p-5">
                <h3 className="truncate text-base font-semibold text-slate-900">
                    {branch.branchName || "Unnamed Branch"}
                </h3>
                <p className="mt-1 flex items-start gap-2 text-sm text-slate-500">
                    <FaMapMarkerAlt className="mt-0.5 shrink-0 text-slate-400" size={12} />
                    <span className="line-clamp-2">{branch.location || "Location not available"}</span>
                </p>

                <div className="mt-3 grid grid-cols-2 gap-2 sm:mt-4 sm:gap-2.5">
                    <div className="rounded-2xl bg-slate-50/70 px-3 py-2.5">
                        <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                            <FaCity size={11} /> City
                        </p>
                        <p className="mt-0.5 truncate text-xs font-medium text-slate-700">{getBranchCityName(branch)}</p>
                    </div>
                    <div className="rounded-2xl bg-slate-50/70 px-3 py-2.5">
                        <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                            <FaUsers size={11} /> Capacity
                        </p>
                        <p className="mt-0.5 truncate text-xs font-medium text-slate-700">{branch.branchCapacity || "N/A"}</p>
                    </div>
                    <div className="col-span-2 rounded-2xl bg-slate-50/70 px-3 py-2.5">
                        <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                            <FaClock size={11} /> Timings
                        </p>
                        <p className="mt-0.5 truncate text-xs font-medium text-slate-700">{getBranchTimings(branch)}</p>
                    </div>
                </div>

                <button
                    type="button"
                    onClick={onView}
                    className="mt-3.5 w-full rounded-2xl bg-[#FF6B35] sm:mt-5 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#fd5a1f]"
                >
                    View Details
                </button>
            </div>
        </div>
    );
};

const OfflineCentersPage = () => {
    const [activeTab, setActiveTab] = usePersistedState(sessionStateKey("centresTab"), "Active");
    const [searchTerm, setSearchTerm] = usePersistedState(sessionStateKey("centresSearch"), "");
    const [sortOption, setSortOption] = usePersistedState(sessionStateKey("centresSort"), "");
    const [filters, setFilters] = usePersistedState(sessionStateKey("centresFilters"), { city: "" });

    const navigate = useNavigate();
    const dispatch = useDispatch();
    const { branches, loading, error, listStatus: branchListStatus } = useSelector((state) => state.branch);

    useEffect(() => {
        if (branchListStatus === "idle") {
            dispatch(fetchAllBranches());
        }
    }, [branchListStatus, dispatch]);

    const handleDeleteSingle = (id) => {
        Swal.fire({
            title: "Are you sure?",
            text: "You won't be able to revert this!",
            icon: "warning",
            showCancelButton: true,
            confirmButtonColor: "#FF6B35",
            cancelButtonColor: "#dc2626",
            confirmButtonText: "Yes, delete it!",
        }).then((result) => {
            if (result.isConfirmed) {
                dispatch(deleteBranch(id))
                    .unwrap()
                    .then(() => {
                        toast.success("Branch deleted successfully");
                        dispatch(fetchAllBranches());
                    })
                    .catch((err) => toast.error("Failed to delete branch: " + err));
            }
        });
    };

    const handleDeleteMultiple = (selectedIds) => {
        if (!selectedIds.length) return;
        Swal.fire({
            title: "Are you sure?",
            text: "You won't be able to revert this!",
            icon: "warning",
            showCancelButton: true,
            confirmButtonColor: "#FF6B35",
            cancelButtonColor: "#dc2626",
            confirmButtonText: "Yes, delete it!",
        }).then((result) => {
            if (result.isConfirmed) {
                Promise.all(selectedIds.map((id) => dispatch(deleteBranch(id)).unwrap()))
                    .then(() => {
                        toast.success(`${selectedIds.length} branch(es) deleted successfully`);
                        dispatch(fetchAllBranches());
                    })
                    .catch((err) => toast.error("Failed to delete some branches: " + err));
            }
        });
    };

    let filteredBranches = branches
        .filter((branch) => {
            if (activeTab === "Active") return branch.status === "active";
            if (activeTab === "Drafts") return branch.status === "draft";
            return true;
        })
        .filter((branch) =>
            (branch.branchName || "").toLowerCase().includes(searchTerm.toLowerCase())
        )
        .filter((branch) => {
            if (filters.city && branch.city?.cityName !== filters.city) return false;
            return true;
        });

    if (sortOption) {
        switch (sortOption) {
            case "name-asc":
                filteredBranches.sort((a, b) => (a.branchName || "").localeCompare(b.branchName || ""));
                break;
            case "name-desc":
                filteredBranches.sort((a, b) => (b.branchName || "").localeCompare(a.branchName || ""));
                break;
            case "createdAt-asc":
                filteredBranches.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
                break;
            case "createdAt-desc":
                filteredBranches.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
                break;
        }
    }

    const cities = [...new Set(branches.map((branch) => branch.city?.cityName).filter(Boolean))].sort();

    return (
        <div>
            <PageHeader
                eyebrow="Offline Centers"
                title="Branches"
                description="Manage physical centers, their timings, capacity and location."
            >
                <HeaderButton icon={<FaPlus size={12} />} onClick={() => navigate("/admin/centers/add-branch")}>
                    Add Branch
                </HeaderButton>
            </PageHeader>

            <div className="mb-4">
                <PageTabBar tabs={TABS} activeTab={activeTab} onChange={setActiveTab} />
            </div>

            <ListToolbar
                nouns={["branch", "branches"]}
                count={filteredBranches.length}
                search={searchTerm}
                onSearchChange={setSearchTerm}
                sortOptions={SORT_OPTIONS}
                sort={sortOption}
                onSortChange={setSortOption}
                fields={[{ key: "city", label: "City", options: cities }]}
                filters={filters}
                onFiltersChange={(changed) => setFilters((prev) => ({ ...prev, ...changed }))}
            />

            {loading && <p className="py-10 text-center text-slate-500">Loading branches…</p>}
            {error && <p className="py-10 text-center text-rose-600">{error}</p>}

            {!loading && (
                <DataCards
                    data={filteredBranches}
                    itemsPerPage={12}
                    emptyMessage="No branches found."
                    onDeleteSelected={(selectedIds) => handleDeleteMultiple(selectedIds)}
                    bulkDeleteLabel="Delete branches"
                    renderCard={(branch, { selected, onSelect }) => (
                        <BranchCard
                            branch={branch}
                            selected={selected}
                            onSelect={onSelect}
                            onView={() => navigate(`/admin/centers/${slugify(branch._id)}`, { state: { branch } })}
                            onEdit={() => navigate(`/admin/centers/edit-branch/${branch._id}`)}
                            onDelete={() => handleDeleteSingle(branch._id)}
                        />
                    )}
                />
            )}
        </div>
    );
};

export default OfflineCentersPage;
