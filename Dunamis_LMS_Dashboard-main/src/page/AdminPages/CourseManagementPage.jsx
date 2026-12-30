import React, { useState } from 'react';
import CourseCard from '../../components/CourseCard';
import CourseRow from '../../components/cards/CourseRow';
import { FaEdit, FaTrash, FaCloudUploadAlt, FaRegClock } from 'react-icons/fa';
import Pagination from '../../components/Pagination';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useCoursesQuery, useUpdateCourse, useDeleteCourse } from '../../hooks/useCourses';
import Swal from 'sweetalert2';
import { DEFAULT_AVATAR, resolveImageUrl } from '../../utils/resolveImageUrl';
import IconActionButton from '../../components/IconActionButton';
import IconTabBar from '../../components/IconTabBar';
import PageHero from '../../components/PageHero';
import PageTabBar from '../../components/PageTabBar';
import ListToolbar from '../../components/filters/ListToolbar';
import ViewToggle from '../../components/filters/ViewToggle';
import usePersistedState from '../../hooks/usePersistedState';
import { sessionStateKey } from '../../utils/authSession';
import { COURSE_TAB_KEY } from '../../constants/courseManagement';

const TABS = [
    { id: 'Active Courses', label: 'Active Courses', icon: FaCloudUploadAlt },
    { id: 'Draft Courses', label: 'Draft Courses', icon: FaRegClock },
];
const SORT_OPTIONS = [
    { value: 'name-asc', label: 'Name A-Z' },
    { value: 'name-desc', label: 'Name Z-A' },
    { value: 'price-asc', label: 'Price Low to High' },
    { value: 'price-desc', label: 'Price High to Low' },
];
const LEVELS = ['beginner', 'intermediate', 'advanced'];
const NO_FILTERS = {
    category: '',
    level: '',
    mode: '',
    priceMin: '',
    priceMax: '',
};

const CourseManagement = () => {
    const navigate = useNavigate();

    // Server data via TanStack Query — caching, dedup, loading/error are handled
    // by the cache, not a hand-rolled slice.
    const { data: courseList = [], isLoading, isError, error } = useCoursesQuery();
    const updateCourseMutation = useUpdateCourse();
    const deleteCourseMutation = useDeleteCourse();
    const errorMessage = typeof error?.message === 'string' ? error.message : 'Something went wrong';

    const [searchTerm, setSearchTerm] = usePersistedState(sessionStateKey('courseManagementSearch'), '');

    const [isGridView, setIsGridView] = useState(() => {
        const savedView = localStorage.getItem('courseView');
        return savedView ? JSON.parse(savedView) : true;
    });

    const [activeTab, setActiveTab] = usePersistedState(COURSE_TAB_KEY, 'Active Courses');

    const [gridPage, setGridPage] = useState(1);
    const [listPage, setListPage] = useState(1);

    const [sortOption, setSortOption] = usePersistedState(sessionStateKey('courseManagementSort'), 'name-asc');

    const [filters, setFilters] = usePersistedState(sessionStateKey('courseManagementFilters'), NO_FILTERS);

    const CARDS_PER_PAGE = 6;
    const ROWS_PER_PAGE = 12;

    React.useEffect(() => {
        localStorage.setItem('courseView', JSON.stringify(isGridView));
    }, [isGridView]);

    const handleTabChange = (tab) => {
        setActiveTab(tab);
        setGridPage(1);
        setListPage(1);
    };

    // utils
    const getSelectedMonthlyFee = (priceArr) => {
        if (!Array.isArray(priceArr)) return 0;
        const selectedPrice = priceArr.find(p => p.isSelected);
        return selectedPrice ? Number(selectedPrice.monthlyFee) : 0;
    };

    // search, tab, and filters
    const filteredCourses = Array.isArray(courseList)
        ? courseList.filter(course => {
            const title = course?.name ?? '';
            const isPublished = Boolean(course.isPublished);

            // Tab filter (Active/Draft)
            if (activeTab === 'Active Courses' && !isPublished) return false;
            if (activeTab === 'Draft Courses' && isPublished) return false;

            // Search filter
            if (!title.toLowerCase().includes(searchTerm.toLowerCase())) return false;

            // Category
            if (filters.category && course.category?.name !== filters.category) return false;

            // Level
            if (filters.level && course.level !== filters.level) return false;

            // Mode
            if (filters.mode && course.mode !== filters.mode) return false;

            // Price Range
            const price = getSelectedMonthlyFee(course.price);
            if (filters.priceMin !== '' && price < Number(filters.priceMin)) return false;
            if (filters.priceMax !== '' && price > Number(filters.priceMax)) return false;

            return true;
        })
        : [];

    // Sort
    const sortedCourses = [...filteredCourses].sort((a, b) => {
        switch (sortOption) {
            case 'name-asc':
                return a.name.localeCompare(b.name);
            case 'name-desc':
                return b.name.localeCompare(a.name);
            case 'price-asc':
                return getSelectedMonthlyFee(a.price) - getSelectedMonthlyFee(b.price);
            case 'price-desc':
                return getSelectedMonthlyFee(b.price) - getSelectedMonthlyFee(a.price);
            default:
                return 0;
        }
    });

    const gridTotalPages = Math.ceil(sortedCourses.length / CARDS_PER_PAGE);
    const listTotalPages = Math.ceil(sortedCourses.length / ROWS_PER_PAGE);

    const paginatedGridCourses = sortedCourses.slice(
        (gridPage - 1) * CARDS_PER_PAGE,
        gridPage * CARDS_PER_PAGE
    );

    const paginatedListCourses = sortedCourses.slice(
        (listPage - 1) * ROWS_PER_PAGE,
        listPage * ROWS_PER_PAGE
    );

    const handleRowClick = (_id, e) => {
        if (e.target.closest('.action-menu')) return;
        navigate(`/course/${_id}`);
    };

    const handleMenuAction = async (action, course) => {
        switch (action) {
            case 'Edit':
                navigate(`/admin/edit-course/${course._id}`)
                break;
            case 'Publish':
                try {
                    await updateCourseMutation.mutateAsync({
                        courseId: course._id,
                        updates: { isPublished: true },
                    });
                    toast.success('Course Published.');
                } catch (err) {
                    toast.error(`Failed to Publish: ${err.message || err}`);
                }
                break;
            case 'Move to drafts':
                try {
                    await updateCourseMutation.mutateAsync({
                        courseId: course._id,
                        updates: { isPublished: false },
                    });
                    toast.success('Course moved to drafts.');
                } catch (err) {
                    toast.error(`Failed to move to drafts: ${err.message || err}`);
                }
                break;
            case 'Delete': {
                const result = await Swal.fire({
                    title: 'Are you sure?',
                    text: `Do you want to delete the course "${course.name}"? This action cannot be undone.`,
                    icon: 'warning',
                    showCancelButton: true,
                    confirmButtonColor: '#d33',
                    cancelButtonColor: '#3085d6',
                    confirmButtonText: 'Yes, delete it!',
                    cancelButtonText: 'Cancel',
                });

                if (result.isConfirmed) {
                    try {
                        await deleteCourseMutation.mutateAsync(course._id);
                        toast.success('Course has been deleted.');
                    } catch (err) {
                        toast.error(`Failed to delete course: ${err.message || err}`);
                    }
                }
                break;
            }

            default:
                break;
        }
    };

    const rowMenu = (course) => [
        { label: 'Edit', icon: <FaEdit />, onClick: () => handleMenuAction('Edit', course) },
        course.isPublished
            ? { label: 'Move to drafts', icon: <FaRegClock />, onClick: () => handleMenuAction('Move to drafts', course) }
            : { label: 'Publish', icon: <FaCloudUploadAlt />, onClick: () => handleMenuAction('Publish', course) },
        { label: 'Delete', icon: <FaTrash />, danger: true, onClick: () => handleMenuAction('Delete', course) },
    ];

    const resetPages = () => {
        setGridPage(1);
        setListPage(1);
    };

    const onSortChange = (value) => {
        setSortOption(value);
        resetPages();
    };

    const onSearchChange = (value) => {
        setSearchTerm(value);
        resetPages();
    };

    const onFiltersChange = (changed) => {
        setFilters(prev => ({ ...prev, ...changed }));
        resetPages();
    };

    const categories = Array.from(new Set(courseList?.map(c => c.category?.name).filter(Boolean) || [])).sort();
    const levels = LEVELS.filter((level) => courseList?.some((c) => c.level === level));
    const modes = Array.from(new Set(courseList?.map(c => c.mode).filter(Boolean) || []));

    const filterFields = [
        { key: 'category', label: 'Category', options: categories },
        { key: 'level', label: 'Level', options: levels },
        { key: 'mode', label: 'Mode', options: modes },
        { keys: ['priceMin', 'priceMax'], label: 'Monthly fee', type: 'money' },
    ];
    const courseStats = {
        total: courseList?.length || 0,
        active: courseList?.filter((course) => course.isPublished).length || 0,
        drafts: courseList?.filter((course) => !course.isPublished).length || 0,
        offline: courseList?.filter((course) => course.mode === "offline").length || 0,
    };

    const phoneTabs = [
        { id: 'Active Courses', label: `Active (${courseStats.active})` },
        { id: 'Draft Courses', label: `Drafts (${courseStats.drafts})` },
    ];

    return (
        <div className="min-h-screen sm:bg-[#f7f4ef] sm:p-4 md:p-6">
            <PageHero
                eyebrow="Learning Management"
                title="Courses"
                summary={`${courseStats.total} total · ${courseStats.offline} offline`}
                description="Review course readiness, pricing, instructors, offline branches, and draft/publish status."
                gradient="from-[#111827] via-[#213547] to-[#b45309]"
                actionLabel="Add Course"
                onAction={() => navigate('/admin/add-course')}
                stats={[
                    { label: 'Total', value: courseStats.total },
                    { label: 'Active', value: courseStats.active },
                    { label: 'Drafts', value: courseStats.drafts },
                    { label: 'Offline', value: courseStats.offline },
                ]}
            />

            {/* Tabs */}
            <div className="mb-4 hidden sm:block">
                <IconTabBar tabs={TABS} activeTab={activeTab} onChange={handleTabChange} />
            </div>
            <div className="mb-3 sm:hidden">
                <PageTabBar tabs={phoneTabs} activeTab={activeTab} onChange={handleTabChange} />
            </div>

            <ListToolbar
                nouns={['course', 'courses']}
                count={filteredCourses.length}
                search={searchTerm}
                onSearchChange={onSearchChange}
                sortOptions={SORT_OPTIONS}
                sort={sortOption}
                onSortChange={onSortChange}
                fields={filterFields}
                filters={filters}
                onFiltersChange={onFiltersChange}
            >
                <div className="max-sm:hidden">
                    <ViewToggle view={isGridView ? 'cards' : 'list'} onChange={(view) => setIsGridView(view === 'cards')} />
                </div>
            </ListToolbar>

            {/* Content */}
            {isLoading ? (
                <div className="text-center py-4 text-gray-500">Loading...</div>
            ) : isError ? (
                <div className="text-center py-4 text-red-500">Error: {errorMessage}</div>
            ) : (
                <>
                {/* Phones always get this list; the grid/table choice applies from sm up. */}
                <div className="sm:hidden">
                    {paginatedListCourses.length > 0 ? (
                        <ul aria-label="Courses" className="space-y-2.5">
                            {paginatedListCourses.map((course) => (
                                <CourseRow
                                    key={course._id}
                                    course={course}
                                    fee={getSelectedMonthlyFee(course.price)}
                                    menuItems={rowMenu(course)}
                                />
                            ))}
                        </ul>
                    ) : (
                        <p className="rounded-3xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500">
                            No courses found.
                        </p>
                    )}
                    {filteredCourses.length > ROWS_PER_PAGE && (
                        <Pagination currentPage={listPage} totalPages={listTotalPages} onPageChange={setListPage} />
                    )}
                </div>
                <div className="hidden sm:block">
                {isGridView ? (
                <>
                    <div className="grid grid-cols-cards gap-6">
                        {paginatedGridCourses.length > 0 ? (
                            paginatedGridCourses.map((course) => (
                                <CourseCard
                                    key={course._id}
                                    course={course}
                                    id={course._id}
                                    image={course.image}
                                    category={course.category?.name}
                                    level={course.level}
                                    title={course.name}
                                    isPublished={course.isPublished}
                                    mode={course.mode}
                                    description={course.description}
                                    students={course.totalStudents || 0}
                                    price={getSelectedMonthlyFee(course.price)}
                                    avatars={
                                        course.teacher?.map(
                                            (teacher) => teacher?.teacherDetail?.profilePicture || 'https://via.placeholder.com/150'
                                        )
                                    }
                                />
                            ))
                        ) : (
                            <p className="text-center text-gray-500 col-span-full">No courses found.</p>
                        )}
                    </div>
                    {filteredCourses.length > CARDS_PER_PAGE && (
                        <Pagination currentPage={gridPage} totalPages={gridTotalPages} onPageChange={setGridPage} />
                    )}
                </>
            ) : (
                <>
                    <div className="relative mt-4 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xs">
                        <div className="overflow-x-auto">
                        <table className="min-w-[1120px] w-full text-left text-sm">
                            <thead className="bg-gray-100 text-gray-700 font-semibold">
                                <tr>
                                    <th className="min-w-[240px] whitespace-nowrap px-4 py-3">Title</th>
                                    <th className="min-w-[150px] whitespace-nowrap px-4 py-3">Category</th>
                                    <th className="min-w-[120px] whitespace-nowrap px-4 py-3">Level</th>
                                    <th className="min-w-[110px] whitespace-nowrap px-4 py-3">Mode</th>
                                    <th className="min-w-[130px] whitespace-nowrap px-4 py-3">Status</th>
                                    <th className="min-w-[150px] whitespace-nowrap px-4 py-3">Instructors</th>
                                    <th className="min-w-[110px] whitespace-nowrap px-4 py-3">Students</th>
                                    <th className="min-w-[130px] whitespace-nowrap px-4 py-3">Price (₹/mo)</th>
                                    <th className="min-w-[190px] whitespace-nowrap px-4 py-3 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {paginatedListCourses.length > 0 ? (
                                    paginatedListCourses.map((course) => (
                                        <tr
                                            key={course._id}
                                            className="border-t hover:bg-gray-50 cursor-pointer"
                                            onClick={(e) => handleRowClick(course._id, e)}
                                        >
                                            <td className="px-4 py-3 font-medium text-slate-900">{course.name}</td>
                                            <td className="px-4 py-3 text-slate-600">{course.category?.name || '-'}</td>
                                            <td className="whitespace-nowrap px-4 py-3 capitalize text-slate-600">{course.level || '-'}</td>
                                            <td className="whitespace-nowrap px-4 py-3 capitalize text-slate-600">{course.mode || '-'}</td>
                                            <td className="whitespace-nowrap px-4 py-3">
                                                <span
                                                    className={`px-2 py-0.5 text-xs rounded-full ${course.isPublished
                                                        ? 'bg-green-100 text-green-700'
                                                        : 'bg-gray-200 text-gray-700'
                                                        }`}
                                                >
                                                    {course.isPublished ? 'Published' : 'Draft'}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="flex -space-x-2">
                                                    {course.teacher?.map((teacher, index) => (
                                                        <img
                                                            key={index}
                                                            src={resolveImageUrl(
                                                                teacher?.teacherDetail?.profilePicture || teacher?.userId?.image,
                                                                DEFAULT_AVATAR
                                                            )}
                                                            alt="teacher"
                                                            className="w-8 h-8 rounded-full border-2 border-white"
                                                        />
                                                    ))}
                                                </div>
                                            </td>
                                            <td className="whitespace-nowrap px-4 py-3 text-slate-600">{course.totalStudents || 0}</td>
                                            <td className="whitespace-nowrap px-4 py-3 text-slate-600">{getSelectedMonthlyFee(course.price)}</td>
                                            <td className="px-4 py-3">
                                                <div className="flex flex-wrap justify-end gap-1.5">
                                                    <IconActionButton
                                                        label="Edit"
                                                        icon={<FaEdit />}
                                                        tone="sky"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            handleMenuAction('Edit', course);
                                                        }}
                                                    />
                                                    <IconActionButton
                                                        label={course.isPublished ? 'Move to Drafts' : 'Publish'}
                                                        icon={course.isPublished ? <FaRegClock /> : <FaCloudUploadAlt />}
                                                        tone={course.isPublished ? 'amber' : 'emerald'}
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            handleMenuAction(course.isPublished ? 'Move to drafts' : 'Publish', course);
                                                        }}
                                                    />
                                                    <IconActionButton
                                                        label="Delete"
                                                        icon={<FaTrash />}
                                                        tone="rose"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            handleMenuAction('Delete', course);
                                                        }}
                                                    />
                                                </div>
                                            </td>
                                        </tr>
                                    ))
                                ) : (
                                    <tr>
                                        <td colSpan="9" className="text-center py-4 text-gray-500">
                                            No courses found.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                        </div>
                    </div>

                    {filteredCourses.length > ROWS_PER_PAGE && (
                        <Pagination currentPage={listPage} totalPages={listTotalPages} onPageChange={setListPage} />
                    )}
                </>
                )}
                </div>
                </>
            )}
        </div>
    );
};

export default CourseManagement;
