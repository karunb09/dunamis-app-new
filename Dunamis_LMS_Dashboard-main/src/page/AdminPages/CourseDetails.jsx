import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { FiCalendar, FiCheckCircle, FiEdit2, FiInbox, FiMapPin } from "react-icons/fi";
import { useCourseAssignmentHistoryQuery, useCourseDetailsQuery } from "../../hooks/useCourses";
import { DEFAULT_AVATAR, resolveImageUrl } from "../../utils/resolveImageUrl";
import PageTabBar from "../../components/PageTabBar";
import CourseModule from "./CourseModule";

const DEFAULT_COURSE_IMAGE = "https://placehold.co/960x540?text=Course";
const OBJECT_ID_PATTERN = /^[a-f\d]{24}$/i;

const TABS = [
    { id: "Overview", label: "Overview" },
    { id: "Curriculum", label: "Curriculum" },
    { id: "Instructors", label: "Instructors" },
    { id: "Fee Structure", label: "Fees" },
];

const rupees = (value) => `₹${Number(value || 0).toLocaleString("en-IN")}`;
const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;
const CERTIFICATION = { certification: "Yes", "non-certification": "No" };
// Course dates are stored as UTC midnight.
const formatDate = (date) =>
    new Date(date).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

const datesLine = ({ startDate, endDate }) => {
    if (startDate && endDate) return `${formatDate(startDate)} – ${formatDate(endDate)}`;
    if (startDate) return `Starts ${formatDate(startDate)}`;
    if (endDate) return `Ends ${formatDate(endDate)}`;
    return "No start or end date";
};

const toDisplayText = (value) => {
    const text = String(value || "").trim();
    return OBJECT_ID_PATTERN.test(text) ? "" : text;
};

const getBranchName = (branch) => {
    if (!branch || typeof branch !== "object") return "Branch";
    return (
        toDisplayText(branch.branchName) ||
        toDisplayText(branch.name) ||
        toDisplayText(branch.label) ||
        "Branch"
    );
};

const getBranchCityName = (branch) => {
    if (!branch || typeof branch !== "object") return "City not assigned";
    return (
        toDisplayText(branch.city?.cityName) ||
        toDisplayText(branch.city?.name) ||
        toDisplayText(branch.cityName) ||
        toDisplayText(branch.city) ||
        "City not assigned"
    );
};

const ASSIGNMENT_SOURCE_LABEL = {
    course_create: "Course created",
    course_edit: "Course edited",
    course_delete: "Course deleted",
    course_request: "Course request approved",
    teacher_delete: "Instructor deleted",
};

const SectionTitle = ({ children }) => (
    <h2 className="mb-2 text-base font-semibold text-gray-950 sm:mb-3 sm:text-xl">{children}</h2>
);

const Empty = ({ children }) => (
    <p className="rounded-2xl border border-dashed border-gray-200 px-4 py-8 text-center text-sm text-gray-500">{children}</p>
);

const InstructorHistory = ({ courseId }) => {
    const { data: logs = [], isLoading, isError } = useCourseAssignmentHistoryQuery(courseId);

    return (
        <div className="mt-6 sm:mt-8">
            <SectionTitle>Instructor history</SectionTitle>
            <p className="-mt-1 mb-3 text-sm text-gray-500">Who added or removed instructors on this course, and when.</p>
            {isLoading ? (
                <p className="text-sm text-gray-500">Loading history…</p>
            ) : isError ? (
                <p className="text-sm text-rose-600">Could not load instructor history.</p>
            ) : logs.length === 0 ? (
                <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-gray-200 py-8 text-sm text-gray-500">
                    <FiInbox className="text-xl" />
                    Nothing here yet
                </div>
            ) : (
                <ul className="divide-y divide-gray-100 sm:rounded-2xl sm:border sm:border-gray-100">
                    {logs.map((log) => (
                        <li key={log._id} className="flex flex-wrap items-center gap-x-2.5 gap-y-1 py-3 text-sm sm:px-4">
                            <span className={`rounded-full px-2 py-0.5 text-xs font-semibold capitalize ring-1 ${log.action === "assigned" ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : "bg-rose-50 text-rose-700 ring-rose-200"}`}>
                                {log.action}
                            </span>
                            <span className="font-medium text-gray-950">{log.teacherName || "Unknown instructor"}</span>
                            <span className="text-gray-500">{ASSIGNMENT_SOURCE_LABEL[log.source] || log.source}</span>
                            <span className="min-w-0 truncate text-gray-500">by {log.actorEmail || "unknown"}</span>
                            <span className="text-xs text-gray-400 max-sm:w-full sm:ml-auto">{new Date(log.createdAt).toLocaleString()}</span>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
};

const PriceCard = ({ plan }) => (
    <article className="rounded-2xl bg-[#fbf8f4] p-4 ring-1 ring-orange-100 sm:rounded-3xl sm:p-5">
        <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold capitalize text-gray-950">{plan.sessionType} plan</h3>
            {plan.isSelected && (
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">Selected</span>
            )}
        </div>
        <p className="mt-1 text-2xl font-semibold text-gray-950">
            {rupees(plan.monthlyFee)}
            <span className="text-sm font-medium text-gray-500">/month</span>
        </p>
        <dl className="mt-3 divide-y divide-orange-100 border-t border-orange-100 text-sm">
            {[
                { label: "Full payment", value: rupees(plan.fullPayment) },
                { label: "Discount", value: `${plan.discount || 0}%` },
                { label: "Installments", value: plan.installments || 1 },
            ].map((item) => (
                <div key={item.label} className="flex justify-between gap-3 py-2">
                    <dt className="text-gray-500">{item.label}</dt>
                    <dd className="font-semibold text-gray-950">{item.value}</dd>
                </div>
            ))}
        </dl>

        {plan.tenurePlans?.length > 0 && (
            <div className="mt-2 border-t border-orange-100 pt-3">
                <p className="text-xs font-semibold uppercase tracking-widest text-orange-500">Tenure plans</p>
                <ul className="mt-1 divide-y divide-orange-100 text-sm">
                    {plan.tenurePlans.map((tenure) => (
                        <li key={tenure.months} className="flex items-center justify-between gap-3 py-2">
                            <span className="text-gray-600">{plural(tenure.months, "month")}</span>
                            <span className="text-right">
                                <span className="font-semibold text-gray-950">{rupees(tenure.monthlyFee)}/mo</span>
                                <span className="text-gray-500"> · {rupees(tenure.fullPayment)} full</span>
                            </span>
                        </li>
                    ))}
                </ul>
            </div>
        )}

        {plan.customPlans?.length > 0 && (
            <div className="mt-2 border-t border-orange-100 pt-3">
                <p className="text-xs font-semibold uppercase tracking-widest text-orange-500">Special offers</p>
                <ul className="mt-1 divide-y divide-orange-100">
                    {plan.customPlans.map((offer) => (
                        <li key={offer._id} className="py-2 text-sm">
                            <div className="flex items-center justify-between gap-3">
                                <span className="min-w-0 font-medium text-gray-900">{offer.name}</span>
                                <span className="shrink-0 font-semibold text-gray-950">{rupees(offer.fullPayment)}</span>
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-gray-500">
                                <span
                                    className={`inline-flex rounded-full px-2 py-0.5 font-semibold ring-1 ${
                                        offer.isActive
                                            ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                                            : "bg-rose-50 text-rose-700 ring-rose-200"
                                    }`}
                                >
                                    {offer.isActive ? "Shown" : "Hidden"}
                                </span>
                                {offer.durationMonths ? <span>{offer.durationMonths} months access</span> : null}
                                {offer.perks?.length > 0 ? <span>{offer.perks.join(", ")}</span> : null}
                            </div>
                        </li>
                    ))}
                </ul>
            </div>
        )}
    </article>
);

const CourseDetailPage = () => {
    const { courseId } = useParams();

    // Local tab state
    const [activeTab, setActiveTab] = useState("Overview");

    // Server data via TanStack Query (replaces the course slice's detail cache).
    const { data: courseData = {}, isLoading, isError, error } = useCourseDetailsQuery(courseId);
    const contentItems = Array.isArray(courseData.content) ? courseData.content : [];
    const instructors = Array.isArray(courseData.teacher) ? courseData.teacher : [];
    const prices = Array.isArray(courseData.price) ? courseData.price : [];
    const branches = Array.isArray(courseData.branches) ? courseData.branches : [];

    const totalModules = contentItems.reduce(
        (count, item) => count + (Array.isArray(item.modules) ? item.modules.length : 0),
        0
    );

    const selectedPrice = prices.find((plan) => plan.isSelected) || prices[0];

    // Conditional UI
    if (isLoading) {
        return (
            <div className="min-h-[60vh] rounded-3xl bg-[#f6f3ee] p-8 text-gray-500">
                Loading course details...
            </div>
        );
    }
    if (isError) return <div className="p-6 text-red-600">Error: {error?.message || "Failed to load course."}</div>;
    if (!courseData?._id) return <div className="p-6 text-gray-600">Course not found!</div>;

    return (
        <section className="min-h-screen sm:rounded-4xl sm:bg-[#f6f3ee] sm:p-6">
            <div className="relative overflow-hidden rounded-3xl bg-white shadow-xs ring-1 ring-orange-100 sm:rounded-4xl lg:grid lg:grid-cols-[1.05fr_0.95fr]">
                <div className="relative h-36 overflow-hidden bg-gray-900 sm:h-72 lg:h-auto lg:min-h-[320px]">
                    <img
                        src={resolveImageUrl(courseData.image, DEFAULT_COURSE_IMAGE)}
                        alt=""
                        className="absolute inset-0 h-full w-full object-cover"
                    />
                    <div className="absolute inset-0 bg-linear-to-t from-black/70 via-black/10 to-transparent" />
                    <div className="absolute inset-x-4 bottom-3 flex flex-wrap items-center gap-1.5 text-xs font-semibold sm:inset-x-6 sm:bottom-6 sm:gap-2">
                        <span className="rounded-full bg-white/90 px-2.5 py-1 text-gray-950">
                            {courseData.category?.icon} {courseData.category?.name || "Uncategorized"}
                        </span>
                        <span className="rounded-full bg-orange-500 px-2.5 py-1 capitalize text-white">
                            {courseData.mode || "online"}
                        </span>
                        <span className={`rounded-full px-2.5 py-1 ${courseData.isPublished ? "bg-emerald-400 text-emerald-950" : "bg-amber-300 text-amber-950"}`}>
                            {courseData.isPublished ? "Published" : "Draft"}
                        </span>
                    </div>
                </div>

                <div className="p-4 sm:p-8">
                    <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                            <p className="hidden text-xs font-semibold uppercase tracking-[0.26em] text-orange-500 sm:block">
                                Course Details
                            </p>
                            <h1 className="text-xl font-semibold leading-tight text-gray-950 sm:mt-3 sm:text-3xl">
                                {courseData.name}
                            </h1>
                        </div>
                        <Link
                            to={`/admin/edit-course/${courseData._id}`}
                            aria-label="Edit course"
                            className="inline-flex h-11 shrink-0 items-center gap-2 rounded-2xl bg-gray-950 px-4 text-sm font-semibold text-white transition hover:bg-orange-600 active:scale-[0.97] max-sm:absolute max-sm:right-3 max-sm:top-3 sm:px-5"
                        >
                            <FiEdit2 size={14} /> Edit
                        </Link>
                    </div>
                    <dl className="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-orange-100/70 ring-1 ring-orange-100/70 sm:mt-6">
                        {[
                            {
                                label: "Monthly fee",
                                value: selectedPrice?.monthlyFee ? rupees(selectedPrice.monthlyFee) : "Not set",
                            },
                            { label: "Level", value: courseData.level || "Not set" },
                            { label: "Modules", value: totalModules },
                            { label: "Instructors", value: instructors.length },
                        ].map((item) => (
                            <div key={item.label} className="bg-[#fbf8f4] px-3.5 py-2.5 sm:px-4 sm:py-3.5">
                                <dt className="text-xs text-gray-500">{item.label}</dt>
                                <dd className="mt-0.5 truncate text-sm font-semibold text-gray-950 first-letter:uppercase sm:text-lg">{item.value}</dd>
                            </div>
                        ))}
                    </dl>

                    <p className="mt-3 flex items-center gap-2 text-sm text-gray-600 sm:mt-5">
                        <FiCalendar className="shrink-0 text-orange-500" /> {datesLine(courseData)}
                    </p>
                </div>
            </div>

            <div className="my-3 sm:my-5">
                <PageTabBar tabs={TABS} activeTab={activeTab} onChange={setActiveTab} stretch />
            </div>

            <div className="rounded-3xl bg-white p-4 shadow-xs ring-1 ring-orange-100 sm:p-6">
                {activeTab === "Overview" && (
                    <div className="space-y-6">
                        <div>
                            <SectionTitle>About the course</SectionTitle>
                            <p className="text-sm leading-6 text-gray-600 sm:text-base sm:leading-7">
                                {courseData.description || "No description added yet."}
                            </p>
                            <dl className="mt-4 divide-y divide-gray-100 border-y border-gray-100 text-sm">
                                {[
                                    { label: "Course code", value: courseData.code || "Not set" },
                                    { label: "Type", value: courseData.courseType || "Not set" },
                                    { label: "Certification", value: CERTIFICATION[courseData.certification] || "Not set" },
                                ].map((item) => (
                                    <div key={item.label} className="flex items-center justify-between gap-4 py-2.5">
                                        <dt className="text-gray-500">{item.label}</dt>
                                        <dd className="min-w-0 truncate font-semibold text-gray-950 first-letter:uppercase">{item.value}</dd>
                                    </div>
                                ))}
                            </dl>
                        </div>

                        {courseData.mode === "offline" && (
                            <div>
                                <SectionTitle>Branches ({branches.length})</SectionTitle>
                                {branches.length ? (
                                    <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                                        {branches.map((branch) => (
                                            <li key={branch._id || branch} className="flex items-center gap-3 rounded-2xl bg-[#fbf8f4] px-3.5 py-2.5">
                                                <FiMapPin className="shrink-0 text-orange-500" />
                                                <div className="min-w-0">
                                                    <p className="truncate text-sm font-semibold text-gray-950">{getBranchName(branch)}</p>
                                                    <p className="truncate text-xs text-gray-500">{getBranchCityName(branch)}</p>
                                                </div>
                                            </li>
                                        ))}
                                    </ul>
                                ) : (
                                    <Empty>No branches selected for this course.</Empty>
                                )}
                            </div>
                        )}
                    </div>
                )}

                {activeTab === "Curriculum" && (
                    <div className="space-y-6">
                        <div>
                            <SectionTitle>Objectives</SectionTitle>
                            {courseData.objectives?.length > 0 ? (
                                <ul className="grid gap-2.5 text-sm text-gray-700 sm:grid-cols-2">
                                    {courseData.objectives.map((objective, idx) => (
                                        <li key={idx} className="flex gap-2.5">
                                            <FiCheckCircle className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                                            <span className="min-w-0">{objective}</span>
                                        </li>
                                    ))}
                                </ul>
                            ) : (
                                <Empty>No objectives added yet.</Empty>
                            )}
                        </div>

                        <div>
                            <SectionTitle>Content</SectionTitle>
                            {contentItems.length > 0 ? (
                                <div className="space-y-6">
                                    {contentItems.map((contentItem) => (
                                        <div key={contentItem._id}>
                                            <h3 className="text-sm font-semibold text-gray-950 sm:text-base">{contentItem.courseName}</h3>
                                            <p className="mt-0.5 text-sm leading-6 text-gray-600">{contentItem.courseDescription}</p>
                                            <div className="mt-3 space-y-2">
                                                {(contentItem.modules || []).map((module, moduleIndex) => (
                                                    <CourseModule key={module._id} module={module} defaultOpen={moduleIndex === 0} />
                                                ))}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <Empty>No content added yet.</Empty>
                            )}
                        </div>
                    </div>
                )}

                {activeTab === "Instructors" && (
                    <div>
                        <SectionTitle>Instructors ({instructors.length})</SectionTitle>
                        {instructors.length ? (
                            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                                {instructors.map((instructor, idx) => (
                                    <li key={idx} className="flex items-center gap-3 rounded-2xl bg-[#fbf8f4] px-3.5 py-2.5">
                                        <img
                                            src={resolveImageUrl(
                                                instructor?.teacherDetail?.profilePicture || instructor?.userId?.image,
                                                DEFAULT_AVATAR
                                            )}
                                            alt=""
                                            className="h-10 w-10 shrink-0 rounded-full object-cover object-top"
                                        />
                                        <p className="min-w-0 truncate text-sm font-semibold text-gray-950">
                                            {instructor?.teacherDetail?.name?.firstName} {instructor?.teacherDetail?.name?.lastName}
                                        </p>
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <Empty>No instructors on this course yet.</Empty>
                        )}
                        <InstructorHistory courseId={courseData._id} />
                    </div>
                )}

                {activeTab === "Fee Structure" && (
                    <div>
                        <SectionTitle>Fees</SectionTitle>
                        {prices.length ? (
                            <div className="grid gap-3 sm:gap-4 lg:grid-cols-2">
                                {prices.map((plan) => (
                                    <PriceCard key={plan._id} plan={plan} />
                                ))}
                            </div>
                        ) : (
                            <Empty>No fees set for this course.</Empty>
                        )}
                    </div>
                )}
            </div>
        </section>
    );
};

export default CourseDetailPage;
