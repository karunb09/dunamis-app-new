import React, { useEffect, useState } from 'react';
import { FaCheckCircle, FaPlus, FaTrash, FaUserSlash } from 'react-icons/fa';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { useDispatch, useSelector } from 'react-redux';
import { deleteAdmin, fetchAdmins } from '../../../redux/Admin/AdminSlice';
import Swal from 'sweetalert2';
import { updateUser } from '../../../redux/User/UserSlice';
import ActionProgressBar from '../../../components/ActionProgressBar';
import { accountBadge } from '../../../utils/accountBadge';
import { resolveImageUrl } from '../../../utils/resolveImageUrl';
import DataCards from '../../../components/DataCards';
import PhoneList from '../../../components/PhoneList';
import PersonAvatar from '../../../components/cards/PersonAvatar';
import PersonCard from '../../../components/cards/PersonCard';
import PhoneRow from '../../../components/cards/PhoneRow';
import PageHeader, { HeaderButton } from '../../../components/PageHeader';
import PageTabBar from '../../../components/PageTabBar';
import ListToolbar from '../../../components/filters/ListToolbar';
import OrgChart from '../../../components/org/OrgChart';
import EmployeeUnits from '../../../components/org/EmployeeUnits';
import { hasFullAccess } from '../../../utils/permissions';
import { DEPARTMENT_LABELS, DESIGNATIONS, designationLabel } from '../../../constants/orgStructure';
import usePersistedState from "../../../hooks/usePersistedState";
import { sessionStateKey } from "../../../utils/authSession";

const TABS = [
    { id: 'admins', label: 'Admins' },
    { id: 'structure', label: 'Reporting structure' },
];
const UNITS_TAB = { id: 'units', label: 'Employee units' };

const SCOPE_NAME = {
    branches: (item) => item.branchName,
    zones: (item) => item.name,
    cities: (item) => item.cityName,
    courses: (item) => item.name,
    subCategories: (item) => item.name,
    categories: (item) => item.name,
};

// Populated by get-all-admin, so every entry is a { _id, name } object.
const scopeNames = (org) =>
    Object.entries(SCOPE_NAME).flatMap(([key, nameOf]) =>
        (org?.[key] || []).map((item) => nameOf(item)).filter(Boolean)
    );

const editPath = (id) => `/admin/add-admin/${id}`;

const personName = (user) =>
    user ? `${user.name?.firstName || ''} ${user.name?.lastName || ''}`.trim() : '';

const jobLine = (admin) => {
    const designation = designationLabel(admin.userId.org?.designation);
    return [admin.role, designation !== admin.role ? designation : null].filter(Boolean).join(' • ');
};

const SORT_OPTIONS = [
    { value: '', label: 'Default order' },
    { value: 'name-asc', label: 'Name A-Z' },
    { value: 'name-desc', label: 'Name Z-A' },
    { value: 'createdAt-desc', label: 'Newest first' },
    { value: 'createdAt-asc', label: 'Oldest first' },
];
const toOptions = (labels) => Object.entries(labels).map(([value, label]) => ({ value, label }));
const FILTER_FIELDS = [
    { key: 'status', label: 'Status', options: toOptions({ active: 'Active', inactive: 'Inactive' }) },
    { key: 'department', label: 'Department', options: toOptions(DEPARTMENT_LABELS) },
    {
        key: 'designation',
        label: 'Designation',
        options: Object.entries(DESIGNATIONS).map(([value, { label }]) => ({ value, label })),
    },
];

const AdminManageMentPage = () => {
    const dispatch = useDispatch();
    const navigate = useNavigate();
    const { admins, listStatus, error } = useSelector(state => state.admin);
    const viewer = useSelector(state => state.auth.user);
    const tabs = hasFullAccess(viewer) ? [...TABS, UNITS_TAB] : TABS;

    const [searchTerm, setSearchTerm] = usePersistedState(sessionStateKey("adminsSearch"), '');
    const [sortOption, setSortOption] = usePersistedState(sessionStateKey("adminsSort"), '');
    const [tab, setTab] = usePersistedState(sessionStateKey("adminsTab"), 'admins');
    const [filters, setFilters] = usePersistedState(sessionStateKey("adminsFilters"), { status: '', department: '', designation: '' });
    const [processingAction, setProcessingAction] = useState(null);

    const getErrorMessage = (error, fallback) => {
        if (typeof error === 'string') return error;
        const message = error?.message || error?.error || error?.data?.message;
        return message ? [message, error?.hint].filter(Boolean).join(' ') : fallback;
    };

    useEffect(() => {
        if (listStatus === "idle") dispatch(fetchAdmins());
    }, [listStatus, dispatch]);

    const getImageUrl = (imagePath) => resolveImageUrl(imagePath, "/profile-photo.png");

    const runAdminAction = async ({ actionKey, progressLabel, loadingMessage, action, successTitle, successText, errorFallback }) => {
        setProcessingAction({ key: actionKey, label: progressLabel });
        const toastId = toast.loading(loadingMessage);
        try {
            const result = await action();
            toast.dismiss(toastId);
            await Swal.fire({ icon: 'success', title: successTitle, text: successText, confirmButtonColor: '#0f172a' });
            return result;
        } catch (error) {
            toast.dismiss(toastId);
            await Swal.fire({ icon: 'error', title: 'Action failed', text: getErrorMessage(error, errorFallback), confirmButtonColor: '#dc2626' });
            throw error;
        } finally {
            setProcessingAction(null);
        }
    };

    const handleDeleteAdmin = (adminId, adminName) => {
        if (!adminId || adminId === "0") { toast.error("Invalid Admin ID"); return; }
        Swal.fire({
            title: `Are you sure you want to delete ${adminName}?`,
            text: "You won't be able to revert this!",
            icon: "warning",
            showCancelButton: true,
            confirmButtonColor: "#3085d6",
            cancelButtonColor: "#d33",
            confirmButtonText: "Yes, delete it!"
        }).then((result) => {
            if (result.isConfirmed) {
                runAdminAction({
                    actionKey: `delete-${adminId}`,
                    progressLabel: `Deleting ${adminName}...`,
                    loadingMessage: `Deleting ${adminName}`,
                    action: async () => {
                        await dispatch(deleteAdmin(adminId)).unwrap();
                        await dispatch(fetchAdmins());
                    },
                    successTitle: "Admin deleted",
                    successText: `${adminName} has been deleted.`,
                    errorFallback: `Failed to delete ${adminName}.`,
                }).catch(() => {});
            }
        });
    };

    const handleDeleteSelectedAdmins = (ids, selectedAdmins) => {
        if (!ids || ids.length === 0) { toast.error("No admins selected for deletion"); return; }
        const title = ids.length === 1
            ? `Are you sure you want to delete ${selectedAdmins[0].userId.name.firstName} ${selectedAdmins[0].userId.name.lastName}?`
            : `Are you sure you want to delete ${ids.length} admins?`;
        Swal.fire({
            title,
            text: "You won't be able to revert this!",
            icon: "warning",
            showCancelButton: true,
            confirmButtonColor: "#3085d6",
            cancelButtonColor: "#d33",
            confirmButtonText: ids.length === 1 ? "Yes, delete it!" : "Yes, delete them!"
        }).then((result) => {
            if (result.isConfirmed) {
                runAdminAction({
                    actionKey: 'bulk-delete-admins',
                    progressLabel: `Deleting ${ids.length} admin${ids.length === 1 ? '' : 's'}...`,
                    loadingMessage: `Deleting ${ids.length} admin${ids.length === 1 ? '' : 's'}`,
                    action: async () => {
                        await Promise.all(ids.map(id => dispatch(deleteAdmin(id)).unwrap()));
                        await dispatch(fetchAdmins());
                    },
                    successTitle: "Admins deleted",
                    successText: `${ids.length} admin${ids.length === 1 ? '' : 's'} have been deleted.`,
                    errorFallback: "Failed to delete one or more admins.",
                }).catch(() => {});
            }
        });
    };

    const filteredAdmins = admins
        .filter(admin => {
            const org = admin.userId.org;
            const haystack = [
                personName(admin.userId),
                admin.userId.email,
                admin.role,
                DEPARTMENT_LABELS[org?.department],
                designationLabel(org?.designation),
            ].join(' ').toLowerCase();
            return haystack.includes(searchTerm.toLowerCase());
        })
        .filter(admin => {
            const org = admin.userId.org;
            if (filters.status && admin.userId.accountStatus !== filters.status) return false;
            if (filters.department && org?.department !== filters.department) return false;
            if (filters.designation && org?.designation !== filters.designation) return false;
            return true;
        })
        .map((admin) => ({ ...admin, employeeId: admin.userId?.employeeId || "—" }));

    if (sortOption) {
        switch (sortOption) {
            case 'name-asc': filteredAdmins.sort((a, b) => a.userId.name.firstName.localeCompare(b.userId.name.firstName)); break;
            case 'name-desc': filteredAdmins.sort((a, b) => b.userId.name.firstName.localeCompare(a.userId.name.firstName)); break;
            case 'createdAt-asc': filteredAdmins.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt)); break;
            case 'createdAt-desc': filteredAdmins.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)); break;
        }
    }

    const buildMenuItems = (row) => {
        const { firstName } = row.userId.name;
        const fullName = personName(row.userId);
        const isActive = row.userId.accountStatus === 'active';
        return [
            {
                label: isActive ? 'Disable Admin' : 'Enable Admin',
                icon: isActive ? <FaUserSlash size={13} /> : <FaCheckCircle size={13} />,
                disabled: Boolean(processingAction),
                onClick: () => {
                    const newStatus = isActive ? 'inactive' : 'active';
                    runAdminAction({
                        actionKey: `status-${row._id}`,
                        progressLabel: `Updating account status for ${fullName}...`,
                        loadingMessage: `Saving status for ${firstName}`,
                        action: async () => {
                            await dispatch(updateUser({
                                id: row.userId._id,
                                userData: { accountStatus: newStatus },
                                token: localStorage.getItem('token')
                            })).unwrap();
                            await dispatch(fetchAdmins());
                        },
                        successTitle: 'Admin status updated',
                        successText: `${firstName} is now ${newStatus}.`,
                        errorFallback: 'Failed to update status.',
                    }).catch(() => {});
                },
            },
            {
                label: 'Delete',
                icon: <FaTrash size={13} />,
                danger: true,
                disabled: Boolean(processingAction),
                onClick: () => handleDeleteAdmin(row._id, fullName),
            },
        ];
    };

    const emptyMessage =
        listStatus === 'failed' ? error || 'Could not load admins.'
            : listStatus === 'succeeded' ? 'No admins found.'
                : 'Loading admins…';

    return (
        <div className="min-h-screen sm:bg-slate-50/40 sm:p-6">
            <ActionProgressBar active={Boolean(processingAction)} label={processingAction?.label} />

            <PageHeader
                eyebrow="User Management"
                title="Admins"
                description="Manage admin accounts, their permissions and who they report to."
            >
                {tab === 'admins' && (
                    <HeaderButton icon={<FaPlus size={12} />} onClick={() => navigate('/admin/add-admin')}>
                        Add Admin
                    </HeaderButton>
                )}
            </PageHeader>

            <div className="mb-4">
                <PageTabBar tabs={tabs} activeTab={tab} onChange={setTab} stretch />
            </div>

            {tab === 'units' ? <EmployeeUnits /> : tab === 'structure' ? <OrgChart /> : (
            <>

            <ListToolbar
                nouns={['admin', 'admins']}
                count={filteredAdmins.length}
                search={searchTerm}
                onSearchChange={setSearchTerm}
                sortOptions={SORT_OPTIONS}
                sort={sortOption}
                onSortChange={setSortOption}
                fields={FILTER_FIELDS}
                filters={filters}
                onFiltersChange={(changed) => setFilters((prev) => ({ ...prev, ...changed }))}
            />

            <PhoneList
                key={JSON.stringify([searchTerm, sortOption, filters])}
                label="Admins"
                items={filteredAdmins}
                emptyMessage={emptyMessage}
                renderRow={(row) => {
                    const badge = accountBadge(row.userId.accountStatus);
                    const department = DEPARTMENT_LABELS[row.userId.org?.department];
                    return (
                        <PhoneRow
                            key={row._id}
                            to={editPath(row._id)}
                            title={personName(row.userId)}
                            subtitle={jobLine(row)}
                            menuItems={buildMenuItems(row)}
                            media={
                                <PersonAvatar
                                    src={resolveImageUrl(row.userId.image, '')}
                                    name={personName(row.userId)}
                                    className="h-14 w-14 rounded-2xl text-base"
                                />
                            }
                        >
                            <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${badge.className}`}>{badge.label}</span>
                            <span className={department ? '' : 'text-amber-700'}>{department || 'Not placed'}</span>
                            {row.userId.employeeId && <span className="ml-auto whitespace-nowrap">{row.userId.employeeId}</span>}
                        </PhoneRow>
                    );
                }}
            />

            <div className="hidden sm:block">
                <DataCards
                    data={filteredAdmins}
                    itemsPerPage={12}
                    emptyMessage={emptyMessage}
                    onDeleteSelected={(ids, selectedAdmins) => handleDeleteSelectedAdmins(ids, selectedAdmins)}
                    bulkDeleteLoading={processingAction?.key === 'bulk-delete-admins'}
                    renderCard={(row, { selected, onSelect }) => {
                        const org = row.userId.org || {};
                        const responsibleFor = scopeNames(org);

                        return (
                            <PersonCard
                                avatarSrc={getImageUrl(row.userId.image) || undefined}
                                name={personName(row.userId)}
                                subtitle={jobLine(row)}
                                statusBadge={accountBadge(row.userId.accountStatus)}
                                meta={[
                                    { label: "Employee ID", value: row.employeeId },
                                    { label: "Department", value: DEPARTMENT_LABELS[org.department] || "Not placed" },
                                    {
                                        label: "Reports to",
                                        value: org.designation === 'ceo' ? "—" : personName(org.reportsTo) || "Not set",
                                    },
                                    { label: "Joined", value: new Date(row.dateOfJoining || row.createdAt).toLocaleDateString() },
                                ]}
                                onView={() => navigate(editPath(row._id))}
                                primaryLabel="Edit Admin"
                                menuItems={buildMenuItems(row)}
                                selected={selected}
                                onSelect={onSelect}
                            >
                                {responsibleFor.length > 0 && (
                                    <div className="pb-2">
                                        <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">Responsible for</p>
                                        <div className="flex flex-wrap gap-1">
                                            {responsibleFor.slice(0, 4).map((name) => (
                                                <span key={name} className="rounded-lg bg-orange-50 px-2 py-0.5 text-[10px] font-medium text-orange-700">
                                                    {name}
                                                </span>
                                            ))}
                                            {responsibleFor.length > 4 && (
                                                <span className="rounded-lg bg-orange-50 px-2 py-0.5 text-[10px] font-medium text-orange-600">
                                                    +{responsibleFor.length - 4} more
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                )}
                                {/* Permissions pills */}
                                {row.permission?.length > 0 && (
                                    <div className="pb-1">
                                        <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">Permissions</p>
                                        <div className="flex flex-wrap gap-1">
                                            {row.permission.slice(0, 4).map((perm, i) => (
                                                <span key={i} className="rounded-lg bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                                                    {perm}
                                                </span>
                                            ))}
                                            {row.permission.length > 4 && (
                                                <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500">
                                                    +{row.permission.length - 4} more
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </PersonCard>
                        );
                    }}
                />
            </div>
            </>
            )}
        </div>
    );
};

export default AdminManageMentPage;
