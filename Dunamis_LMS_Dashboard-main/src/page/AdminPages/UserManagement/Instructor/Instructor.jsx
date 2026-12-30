import React, { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { FaCheckCircle, FaClock, FaTrash, FaUserCheck, FaUserSlash } from 'react-icons/fa';
import { FiClipboard, FiEdit2 } from "react-icons/fi";
import { toast } from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import { fetchTeachers, invalidateTeachers, updateTeacher, deleteTeacher } from '../../../../redux/Intructor/teacherSlice';
import { updateUser } from '../../../../redux/User/UserSlice';
import { accountBadge } from '../../../../utils/accountBadge';
import { DEFAULT_AVATAR, resolveImageUrl } from '../../../../utils/resolveImageUrl';
import Swal from 'sweetalert2';
import ActionProgressBar from '../../../../components/ActionProgressBar';
import RefreshButton from '../../../../components/RefreshButton';
import IconActionButton from '../../../../components/IconActionButton';
import DataCards from '../../../../components/DataCards';
import PhoneList from '../../../../components/PhoneList';
import ListToolbar from '../../../../components/filters/ListToolbar';
import PersonAvatar from '../../../../components/cards/PersonAvatar';
import PersonCard from '../../../../components/cards/PersonCard';
import PhoneRow from '../../../../components/cards/PhoneRow';
import EditInstructorModal from './EditInstructorModal';
import { saveOrgPlacement } from '../../../../api/orgApi';
import usePersistedState from "../../../../hooks/usePersistedState";
import { sessionStateKey } from "../../../../utils/authSession";

const SORT_OPTIONS = [
    { value: '', label: 'Default order' },
    { value: 'name-asc', label: 'Name A-Z' },
    { value: 'name-desc', label: 'Name Z-A' },
    { value: 'joiningDate-desc', label: 'Newest first' },
    { value: 'joiningDate-asc', label: 'Oldest first' },
];
const FILTER_FIELDS = [
    { key: 'accountStatus', label: 'Account status', options: ['active', 'inactive'] },
    {
        key: 'salaryStatus',
        label: 'Salary status',
        options: [{ value: 'due', label: 'Salary due' }, { value: 'paid', label: 'Salary paid' }],
    },
    { key: 'mode', label: 'Mode', options: ['online', 'offline', 'hybrid'] },
];

const mapTeacherToInstructor = (teacher) => {
    const fullName = `${teacher.user?.name?.firstName || ''} ${teacher.user?.name?.lastName || ''}`.trim();
    return {
        id: teacher.id,
        userId: teacher.user?._id,
        instructorId: teacher.user?.employeeId || '—',
        name: fullName,
        email: teacher.user?.email || '',
        avatar: teacher.teacherApplication?.profilePicture || '',
        userImage: teacher.user?.image || '',
        accountStatus: (teacher.user?.accountStatus || 'inactive').toLowerCase(),
        courseCategory: teacher.teacherApplication?.areaOfExpertise || '—',
        studentCount: teacher.studentCount || 0,
        mode: teacher.teacherApplication?.mode || '—',
        teachLanguages: teacher.teacherApplication?.language?.teach || [],
        joiningDate: teacher.createdAt,
        salaryStatus: teacher.salaryStatus,
        reportsTo: teacher.user?.org?.reportsTo || null,
        branches: teacher.branches || [],
    };
};

const profilePath = (id) => `/admin/instructor-management/instructors/${id}`;

const managerName = (manager) =>
    manager ? `${manager.name?.firstName || ''} ${manager.name?.lastName || ''}`.trim() : '';

const Instructor = () => {
    const dispatch = useDispatch();
    const navigate = useNavigate();
    const { teachers, listLoading, error } = useSelector((state) => state.teachers);

    const [searchTerm, setSearchTerm] = usePersistedState(sessionStateKey("instructorsSearch"), '');
    const [sortOption, setSortOption] = usePersistedState(sessionStateKey("instructorsSort"), '');
    const [filters, setFilters] = usePersistedState(sessionStateKey("instructorsFilters"), { accountStatus: '', salaryStatus: '', mode: '' });
    const [processingAction, setProcessingAction] = useState(null);
    const [editModal, setEditModal] = useState({ open: false, instructor: null });

    const getErrorMessage = (error, fallback) => {
        if (typeof error === 'string') return error;
        return error?.message || error?.error || error?.data?.message || fallback;
    };

    useEffect(() => {
        dispatch(fetchTeachers());
    }, [dispatch]);

    const handleRefresh = () => {
        dispatch(invalidateTeachers());
        dispatch(fetchTeachers());
    };

    const mappedInstructors = teachers.map(mapTeacherToInstructor);

    let filteredInstructors = mappedInstructors
        .filter((inst) => {
            const name = inst?.name?.toLowerCase() || '';
            const instructorId = inst?.instructorId?.toLowerCase() || '';
            const courseName = inst?.courseCategory?.toLowerCase() || '';
            return (
                name.includes(searchTerm.toLowerCase()) ||
                instructorId.includes(searchTerm.toLowerCase()) ||
                courseName.includes(searchTerm.toLowerCase())
            );
        })
        .filter((inst) => {
            if (filters.accountStatus && inst.accountStatus !== filters.accountStatus) return false;
            if (filters.salaryStatus && inst.salaryStatus !== filters.salaryStatus) return false;
            if (filters.mode && inst.mode !== filters.mode) return false;
            return true;
        });

    if (sortOption) {
        switch (sortOption) {
            case 'name-asc': filteredInstructors.sort((a, b) => a.name.localeCompare(b.name)); break;
            case 'name-desc': filteredInstructors.sort((a, b) => b.name.localeCompare(a.name)); break;
            case 'joiningDate-asc': filteredInstructors.sort((a, b) => new Date(a.joiningDate) - new Date(b.joiningDate)); break;
            case 'joiningDate-desc': filteredInstructors.sort((a, b) => new Date(b.joiningDate) - new Date(a.joiningDate)); break;
        }
    }

    const handleCopyDetails = (instructors) => {
        const array = Array.isArray(instructors) ? instructors : [instructors];
        if (!array.length) return toast.error("No instructor data to copy!");
        const details = array
            .map((i) => `Name: ${i.name}\nID: ${i.instructorId}\nAccount Status: ${i.accountStatus}\nCourse Category: ${i.courseCategory}\nStudents: ${i.studentCount}\nMode: ${i.mode}`)
            .join("\n\n---\n\n");
        navigator.clipboard.writeText(details)
            .then(() => toast.success("Instructor details copied!"))
            .catch(() => toast.error("Failed to copy"));
    };

    const runInstructorAction = async ({ actionKey, progressLabel, loadingMessage, action, successTitle, successText, errorFallback }) => {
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

    const goToInstructorProfile = (row) => {
        if (!row?.id) return;
        navigate(profilePath(row.id), { state: { instructor: row } });
    };

    const closeEditModal = () => {
        if (!processingAction) setEditModal((prev) => ({ ...prev, open: false }));
    };

    const editData = editModal.instructor
        ? {
            mode: editModal.instructor.mode !== '—' ? editModal.instructor.mode : 'online',
            teachLanguages: editModal.instructor.teachLanguages || [],
            reportsTo: editModal.instructor.reportsTo?._id || '',
            branchIds: editModal.instructor.branches.map((branch) => branch._id),
            profilePicture: editModal.instructor.avatar || editModal.instructor.userImage || '',
        }
        : null;

    const handleEditSave = (updated) => {
        const row = editModal.instructor;
        if (!row) return;

        const payload = new FormData();
        payload.append(
            'teacherDetails',
            JSON.stringify({
                mode: updated.mode || 'online',
                language: { teach: updated.teachLanguages || [] },
            })
        );
        if (updated.profilePictureFile) payload.append('profilePicture', updated.profilePictureFile);

        runInstructorAction({
            actionKey: `edit-${row.id}`,
            progressLabel: `Updating ${row.name}...`,
            loadingMessage: `Saving changes for ${row.name}`,
            action: async () => {
                const saveMode = () => dispatch(updateTeacher({ id: row.id, updatedData: payload })).unwrap();
                const savePlacement = () =>
                    saveOrgPlacement({
                        userId: row.userId,
                        org: { reportsTo: updated.reportsTo || null },
                        branchIds: updated.mode === 'online' ? [] : updated.branchIds || [],
                    });
                // Branches are refused for an online instructor, and the switch to
                // online is refused while any branch remains — so the order flips.
                if (updated.mode === 'online') {
                    await savePlacement();
                    await saveMode();
                } else {
                    await saveMode();
                    await savePlacement();
                }
                dispatch(invalidateTeachers());
                dispatch(fetchTeachers());
            },
            successTitle: 'Instructor updated',
            successText: `${row.name}'s details have been updated.`,
            errorFallback: `Failed to update ${row.name}.`,
        })
            .then(() => setEditModal({ open: false, instructor: null }))
            .catch(() => {});
    };

    const toggleSalary = (row) => {
        const newStatus = row.salaryStatus === 'paid' ? 'due' : 'paid';
        runInstructorAction({
            actionKey: `salary-${row.id}`,
            progressLabel: `Updating salary status for ${row.name}...`,
            loadingMessage: `Saving salary status for ${row.name}`,
            action: async () => {
                await dispatch(updateTeacher({ id: row.id, updatedData: { salaryStatus: newStatus } })).unwrap();
                await dispatch(fetchTeachers());
            },
            successTitle: 'Salary status updated',
            successText: `${row.name}'s salary status is now ${newStatus}.`,
            errorFallback: `Failed to update ${row.name}'s salary status.`,
        }).catch(() => {});
    };

    const buildMenuItems = (row, extraItems = []) => [
        {
            label: "Edit",
            icon: <FiEdit2 size={13} />,
            disabled: Boolean(processingAction),
            onClick: () => setEditModal({ open: true, instructor: row }),
        },
        ...extraItems,
        {
            label: "Copy Details",
            icon: <FiClipboard size={13} />,
            onClick: () => handleCopyDetails([row]),
        },
        {
            label: row.accountStatus === 'active' ? 'Disable' : 'Enable',
            icon: row.accountStatus === 'active' ? <FaUserSlash size={13} /> : <FaUserCheck size={13} />,
            disabled: Boolean(processingAction),
            onClick: () => {
                const nextStatus = row.accountStatus === 'active' ? 'inactive' : 'active';
                const actionLabel = nextStatus === 'inactive' ? 'disable' : 'enable';
                if (!window.confirm(`Do you want to ${actionLabel} ${row.name}?`)) return;
                runInstructorAction({
                    actionKey: `status-${row.id}`,
                    progressLabel: `Updating account status for ${row.name}...`,
                    loadingMessage: `Applying status change for ${row.name}`,
                    action: async () => {
                        await dispatch(updateUser({ id: row.userId, userData: { accountStatus: nextStatus }, token: localStorage.getItem('token') })).unwrap();
                        dispatch(invalidateTeachers());
                        await dispatch(fetchTeachers());
                    },
                    successTitle: 'Instructor status updated',
                    successText: `${row.name} is now ${nextStatus === 'active' ? 'enabled' : 'disabled'}.`,
                    errorFallback: `Failed to update ${row.name}'s status.`,
                }).catch(() => {});
            },
        },
        {
            label: 'Delete',
            icon: <FaTrash size={13} />,
            danger: true,
            disabled: Boolean(processingAction),
            onClick: () => {
                if (!window.confirm(`Delete ${row.name}? This only works if the instructor has no live bookings, payments, or occupied slots.`)) return;
                runInstructorAction({
                    actionKey: `delete-${row.id}`,
                    progressLabel: `Deleting ${row.name}...`,
                    loadingMessage: `Deleting ${row.name}`,
                    action: async () => {
                        await dispatch(deleteTeacher(row.id)).unwrap();
                    },
                    successTitle: 'Instructor deleted',
                    successText: `${row.name} has been removed successfully.`,
                    errorFallback: `Failed to delete ${row.name}.`,
                }).catch(() => {});
            },
        },
    ];

    if (listLoading && !teachers.length) return <p className="py-10 text-center text-slate-500">Loading instructors…</p>;
    if (error) return <p className="py-10 text-center text-rose-600">Error: {error}</p>;

    return (
        <div>
            <ActionProgressBar active={Boolean(processingAction)} label={processingAction?.label} />

            <ListToolbar
                nouns={['instructor', 'instructors']}
                count={filteredInstructors.length}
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
                label="Instructors"
                items={filteredInstructors}
                emptyMessage="No instructors found."
                renderRow={(row) => {
                    const badge = accountBadge(row.accountStatus);
                    const isPaid = row.salaryStatus === 'paid';
                    return (
                        <PhoneRow
                            key={row.id}
                            to={profilePath(row.id)}
                            title={row.name}
                            subtitle={
                                <span className="normal-case">
                                    {row.studentCount} {row.studentCount === 1 ? 'student' : 'students'}
                                    {row.courseCategory !== '—' && ` • ${row.courseCategory}`}
                                </span>
                            }
                            menuItems={buildMenuItems(row, [
                                {
                                    label: isPaid ? 'Mark salary as due' : 'Mark salary as paid',
                                    icon: isPaid ? <FaClock size={13} /> : <FaCheckCircle size={13} />,
                                    disabled: Boolean(processingAction),
                                    onClick: () => toggleSalary(row),
                                },
                            ])}
                            media={
                                <PersonAvatar
                                    src={resolveImageUrl(row.avatar || row.userImage, '')}
                                    name={row.name}
                                    className="h-14 w-14 rounded-2xl text-base"
                                />
                            }
                        >
                            <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${badge.className}`}>{badge.label}</span>
                            {row.mode !== '—' && <span className="capitalize">{row.mode}</span>}
                            <span className={`ml-auto whitespace-nowrap font-medium ${isPaid ? 'text-emerald-700' : 'text-amber-700'}`}>
                                {isPaid ? 'Salary paid' : 'Salary due'}
                            </span>
                        </PhoneRow>
                    );
                }}
            />

            <div className="hidden sm:block">
                <DataCards
                    data={filteredInstructors}
                    itemsPerPage={12}
                    emptyMessage="No instructors found."
                    onCopyDetails={handleCopyDetails}
                    renderCard={(row, { selected, onSelect }) => (
                        <PersonCard
                            avatarSrc={resolveImageUrl(row.avatar || row.userImage, DEFAULT_AVATAR) || undefined}
                            name={row.name}
                            subtitle={
                                [
                                    row.courseCategory !== '—' ? row.courseCategory : null,
                                    row.reportsTo ? `Reports to ${managerName(row.reportsTo)}` : null,
                                ].filter(Boolean).join(' • ') || undefined
                            }
                            statusBadge={accountBadge(row.accountStatus)}
                            meta={[
                                { label: "Employee ID", value: row.instructorId },
                                { label: "Students", value: row.studentCount },
                                { label: "Mode", value: row.mode !== '—' ? row.mode : "N/A" },
                                {
                                    label: "Joined",
                                    value: row.joiningDate
                                        ? new Date(row.joiningDate).toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' })
                                        : '—'
                                },
                            ]}
                            onView={() => goToInstructorProfile(row)}
                            primaryLabel="View Instructor"
                            menuItems={buildMenuItems(row)}
                            selected={selected}
                            onSelect={onSelect}
                        >
                            {row.teachLanguages?.length > 0 && (
                                <div className="pb-1">
                                    <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">Teaches In</p>
                                    <div className="flex flex-wrap gap-1">
                                        {row.teachLanguages.map((language) => (
                                            <span
                                                key={language}
                                                className="rounded-full bg-orange-50 px-2 py-0.5 text-[11px] font-medium text-orange-700 ring-1 ring-orange-100"
                                            >
                                                {language}
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Salary status toggle */}
                            <div className="pb-1">
                                <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">Salary Status</p>
                                <IconActionButton
                                    label={row.salaryStatus === 'paid' ? 'Mark salary as due' : 'Mark salary as paid'}
                                    icon={row.salaryStatus === 'paid' ? <FaCheckCircle /> : <FaClock />}
                                    tone={row.salaryStatus === 'paid' ? 'emerald' : 'amber'}
                                    disabled={Boolean(processingAction)}
                                    isLoading={processingAction?.key === `salary-${row.id}`}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        toggleSalary(row);
                                    }}
                                />
                            </div>
                        </PersonCard>
                    )}
                />
            </div>

            <EditInstructorModal
                open={editModal.open}
                onClose={closeEditModal}
                data={editData}
                onSave={handleEditSave}
                saving={Boolean(processingAction)}
            />
        </div>
    );
};

export default Instructor;
