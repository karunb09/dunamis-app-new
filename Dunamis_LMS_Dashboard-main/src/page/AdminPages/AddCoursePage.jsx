import React, { useState, useEffect, useRef } from "react";
import CourseInfoForm from "./CourseForms/CourseInfoForm";
import CourseInstructorsForm from "./CourseForms/CourseInstructorForm";
import CoursePricingForm from "./CourseForms/CoursePricingForm";
import CourseContentForm from "./CourseForms/CourseContentForm";
import CourseMediaForm from "./CourseForms/CourseMediaForm";
import { useNavigate, useParams } from "react-router-dom";
import { useCourseDetailsQuery, useCreateCourse, useUpdateCourse } from "../../hooks/useCourses";
import toast from "react-hot-toast";
import PageTabBar from "../../components/PageTabBar";
import { DEFAULT_TEACHING_LANGUAGES } from "../../constants/languages";
import { COURSE_TAB_KEY } from "../../constants/courseManagement";

const TABS = [
    { id: "Course Info", label: "Info" },
    { id: "Instructors", label: "Instructors" },
    { id: "Pricing", label: "Fees" },
    { id: "Content", label: "Content" },
    { id: "Media", label: "Media" },
];

const AddCoursePage = () => {
    const [activeTab, setActiveTab] = useState(TABS[0].id);

    const { courseId } = useParams();
    const navigate = useNavigate();

    const createCourseMutation = useCreateCourse();
    const updateCourseMutation = useUpdateCourse();
    // Edit mode loads the course detail from the query cache (replaces the slice).
    const { data: passedCourseData = {} } = useCourseDetailsQuery(courseId);
    // Instructor ids the form was loaded with; an edit sends only the changes against these.
    const hydratedInstructorIds = useRef([]);
    const isSubmitting = createCourseMutation.isPending || updateCourseMutation.isPending;

    // Course dates are stored as UTC midnight; local getters show, and then save, the day before anywhere west of UTC.
    const formatDateForInput = (isoDate) => (isoDate ? String(isoDate).slice(0, 10) : "");

    const resolveInstallments = (pricingItem) => {
        const raw =
            pricingItem?.installments ??
            pricingItem?.totalInstallments ??
            pricingItem?.total_installments;
        const parsed = Number(raw);
        return Number.isFinite(parsed) && parsed > 0 ? parsed : 6;
    };

    const [courseData, setCourseData] = useState({
        info: { languages: [...DEFAULT_TEACHING_LANGUAGES] },
        instructors: [],
        pricing: {
            standard: {
                enabled: false,
                monthlyFee: "",
                fullPayment: "",
                discount: "",
                totalInstallments: 6,
            },
            premium: {
                enabled: false,
                monthlyFee: "",
                fullPayment: "",
                discount: "",
                totalInstallments: 6,
            },
        },
        objectives: [],
        branches: [],
        content: [],
        media: null,
        existingImage: null,
        initialImage: null,
    });

    useEffect(() => {
        return () => {
            localStorage.removeItem("selectedCourseId");
        };
    }, []);

    useEffect(() => {
        if (passedCourseData && Object.keys(passedCourseData).length > 0) {
            const rawBranches = passedCourseData.branches || [];
            const mappedBranches = rawBranches.map((b) => ({
                label: b?.branchName || "Branch",
                value: b?._id || b,
            }));

            const subCategoryId =
                Array.isArray(passedCourseData.subCategory) && passedCourseData.subCategory.length > 0
                    ? passedCourseData.subCategory[0]._id
                    : (passedCourseData.subCategory?._id || "");

            hydratedInstructorIds.current = (passedCourseData.teacher || []).map((t) => String(t?._id));
            setCourseData({
                info: {
                    name: passedCourseData.name || "",
                    courseCode: passedCourseData.code || "",
                    certification: passedCourseData.certification || "",
                    startDate: formatDateForInput(passedCourseData.startDate),
                    endDate: formatDateForInput(passedCourseData.endDate),
                    mode: passedCourseData.mode || "",
                    level: passedCourseData.level || "",
                    termMonths: passedCourseData.termMonths ?? 6,
                    languages: Array.isArray(passedCourseData.languages) && passedCourseData.languages.length
                        ? passedCourseData.languages
                        : [...DEFAULT_TEACHING_LANGUAGES],
                    category: passedCourseData.category?._id || "",
                    subCategory: subCategoryId,
                    courseType: passedCourseData.courseType || "",
                    description: passedCourseData.description || "",
                },
                instructors: (passedCourseData.teacher || []).map((t) => ({
                    label: `${t?.teacherDetail?.name?.firstName || ""} ${t?.teacherDetail?.name?.lastName || ""}`.trim(),
                    value: t?._id,
                })),
                pricing: (() => {
                    const pricing = {
                        standard: { enabled: false, monthlyFee: "", fullPayment: "", discount: "", totalInstallments: 6 },
                        premium: { enabled: false, monthlyFee: "", fullPayment: "", discount: "", totalInstallments: 6 },
                    };
                    (passedCourseData.price || []).forEach((p) => {
                        if (pricing[p.sessionType]) {
                            pricing[p.sessionType] = {
                                enabled: true,
                                monthlyFee: p.monthlyFee || "",
                                fullPayment: p.fullPayment || "",
                                discount: p.discount || "",
                                totalInstallments: resolveInstallments(p),
                                installments: resolveInstallments(p),
                                tenurePlans: Array.isArray(p.tenurePlans) ? p.tenurePlans : [],
                                customPlans: Array.isArray(p.customPlans) ? p.customPlans : [],
                            };
                        }
                    });
                    return pricing;
                })(),

                branches: mappedBranches,
                objectives: passedCourseData.objectives || [],
                content: passedCourseData.content || [],
                media: null,
                existingImage: passedCourseData.image || null,
                initialImage: passedCourseData.image || null,
            });
        }
    }, [passedCourseData]);

    const handleNext = () => {
        const nextTab = TABS[TABS.findIndex((tab) => tab.id === activeTab) + 1];
        if (nextTab) {
            setActiveTab(nextTab.id);
            window.scrollTo({ top: 0 });
        }
    };

    const handleCancel = () => {
        navigate("/admin/course-management");
    };

    const handleUpdateFormData = (newData, key) => {
        if (key === "media") {
            if (newData !== null && !(newData instanceof File)) {
                toast.error("Invalid image file format");
                return;
            }
        }

        setCourseData((prevData) => ({
            ...prevData,
            [key]: newData,
        }));
    };

    const firstInvalidPricingMessage = () => {
        const enabledPricing = Object.entries(courseData.pricing || {}).filter(
            ([, session]) => session.enabled
        );

        if (enabledPricing.length === 0) {
            return "Enable at least one pricing option";
        }

        for (const [type, session] of enabledPricing) {
            const label = type === "standard" ? "standard" : "premium";
            const monthlyFee = Number(session.monthlyFee);
            const fullPayment = Number(session.fullPayment);
            const installments = Number(session.totalInstallments ?? session.installments);

            if (!Number.isFinite(monthlyFee) || monthlyFee <= 0) {
                return `Monthly fee is required for ${label} pricing`;
            }

            if (!Number.isFinite(fullPayment) || fullPayment <= 0) {
                return `Full payment is required for ${label} pricing`;
            }

            if (!Number.isInteger(installments) || installments <= 0) {
                return `Installments must be a positive number for ${label} pricing`;
            }

            // Incomplete offers are dropped by the payload mapper — say so
            // rather than letting the admin's work disappear on save.
            const offers = Array.isArray(session.customPlans) ? session.customPlans : [];
            for (const offer of offers) {
                const name = String(offer.name || "").trim();
                const price = Number(offer.fullPayment);
                if (!name) {
                    return `Every ${label} special offer needs a name`;
                }
                if (!Number.isFinite(price) || price <= 0) {
                    return `"${name}" needs a price above 0`;
                }
            }
        }

        return "";
    };

    const validateCourse = ({ isPublished }) => {
        const info = courseData.info || {};
        const requiredFields = [
            [info.courseCode, "Course Code is required", "Course Info"],
            [info.name, "Course Name is required", "Course Info"],
        ];

        if (isPublished) {
            requiredFields.push(
                [info.description, "Course Description is required", "Course Info"],
                [info.mode, "Course Mode is required", "Course Info"],
                [info.courseType, "Course Type is required", "Course Info"],
                [info.level, "Course Level is required", "Course Info"],
                [info.certification, "Certification type is required", "Course Info"],
                [courseData.media || courseData.existingImage, "Course Image is required", "Media"]
            );

            if (info.courseType === "fixed") {
                requiredFields.push(
                    [info.startDate, "Start Date is required for fixed courses", "Course Info"],
                    [info.endDate, "End Date is required for fixed courses", "Course Info"]
                );

                if (info.startDate && info.endDate && new Date(info.endDate) < new Date(info.startDate)) {
                    toast.error("End Date cannot be before Start Date");
                    setActiveTab("Course Info");
                    return false;
                }
            }

            if (info.mode === "offline" && (!Array.isArray(courseData.branches) || courseData.branches.length === 0)) {
                toast.error("At least one branch is required for offline courses");
                setActiveTab("Course Info");
                return false;
            }

            const pricingMessage = firstInvalidPricingMessage();
            if (pricingMessage) {
                toast.error(pricingMessage);
                setActiveTab("Pricing");
                return false;
            }
        }

        const missingField = requiredFields.find(([value]) => {
            if (value instanceof File) return false;
            return !String(value || "").trim();
        });

        if (missingField) {
            toast.error(missingField[1]);
            setActiveTab(missingField[2]);
            return false;
        }

        return true;
    };

    const saveCourse = async ({ isPublished }) => {
        const selectedInstructors = Array.isArray(courseData.instructors)
            ? courseData.instructors
            : [];

        if (!validateCourse({ isPublished })) {
            return;
        }

        let payload = {
            name: courseData.info.name.trim(),
            code: courseData.info.courseCode.trim(),
            description: courseData.info.description?.trim() || "",
            category: courseData.info.category,
            subCategory: courseData.info.subCategory,
            mode: courseData.info.mode,
            level: courseData.info.level,
            termMonths: parseInt(courseData.info.termMonths, 10) || 6,
            languages: Array.isArray(courseData.info.languages) && courseData.info.languages.length
                ? courseData.info.languages
                : [...DEFAULT_TEACHING_LANGUAGES],
            certification: courseData.info.certification,
            courseType: courseData.info.courseType,
            startDate: courseData.info.startDate || null,
            endDate: courseData.info.endDate || null,
            branches: Array.isArray(courseData.branches) && courseData.branches.length > 0
                ? courseData.branches.map(b => b.value || b)
                : [],
            price: Object.entries(courseData.pricing || {})
                .filter(([, session]) => session.enabled)
                .map(([type, session]) => ({
                    sessionType: type,
                    monthlyFee: parseFloat(session.monthlyFee) || 0,
                    fullPayment: parseFloat(session.fullPayment) || 0,
                    discount: parseFloat(session.discount) || 0,
                    installments: parseInt(session.totalInstallments ?? session.installments, 10) || 1,
                    isActive: true,
                    isSelected: type === "standard",
                    tenurePlans: (Array.isArray(session.tenurePlans) ? session.tenurePlans : []).map((plan) => ({
                        months: parseInt(plan.months, 10) || 0,
                        monthlyFee: parseFloat(plan.monthlyFee) || 0,
                        discount: parseFloat(plan.discount) || 0,
                        fullPayment: parseFloat(plan.fullPayment) || 0,
                        isActive: plan.isActive ?? true,
                    })).filter((plan) => plan.months > 0),
                    // _id must survive: it is how the enroll flow and paid
                    // transactions reference a specific offer.
                    customPlans: (Array.isArray(session.customPlans) ? session.customPlans : []).map((plan) => ({
                        ...(plan._id ? { _id: plan._id } : {}),
                        name: String(plan.name || "").trim(),
                        description: String(plan.description || "").trim(),
                        fullPayment: parseFloat(plan.fullPayment) || 0,
                        originalPrice: parseFloat(plan.originalPrice) || null,
                        durationMonths: parseInt(plan.durationMonths, 10) || null,
                        perks: Array.isArray(plan.perks) ? plan.perks : [],
                        isActive: plan.isActive ?? true,
                    })).filter((plan) => plan.name && plan.fullPayment > 0),
                })),
            content: Array.isArray(courseData.content) && courseData.content.length > 0
                ? courseData.content.map(c => c._id || c)
                : [],
            objectives: Array.isArray(courseData.objectives) ? courseData.objectives : [],
            isPublished,
        };

        const selectedIds = selectedInstructors.map((instructor) => String(instructor.value));
        if (courseId) {
            payload.teacherAdd = selectedIds.filter((id) => !hydratedInstructorIds.current.includes(id));
            payload.teacherRemove = hydratedInstructorIds.current.filter((id) => !selectedIds.includes(id));
        } else {
            payload.teacher = selectedIds;
        }

        const formData = new FormData();

        // Append regular fields
        Object.entries(payload).forEach(([key, value]) => {
            if (["teacher", "teacherAdd", "teacherRemove", "price", "content", "objectives", "branches", "languages"].includes(key)) {
                formData.append(key, JSON.stringify(value ?? []));
            } else if (value === null) {
                formData.append(key, "");
            } else {
                formData.append(key, value ?? "");
            }
        });
        if (courseData.media instanceof File) {
            formData.append("image", courseData.media);
        }
        if (
            courseId &&
            !courseData.media &&
            !courseData.existingImage &&
            courseData.initialImage
        ) {
            formData.append("removeImage", "true");
        }

        try {
            if (courseId) {
                formData.append("_id", courseId);
                await updateCourseMutation.mutateAsync({ courseId, updates: formData });
            } else {
                await createCourseMutation.mutateAsync(formData);
            }
            localStorage.setItem(
                COURSE_TAB_KEY,
                JSON.stringify(isPublished ? "Active Courses" : "Draft Courses")
            );
            toast.success(isPublished ? "Course saved successfully" : "Course draft saved successfully");
            navigate("/admin/course-management");
        } catch (err) {
            const hint = err?.response?.data?.hint;
            toast.error([err?.message || "Course save failed.", hint].filter(Boolean).join(" "));
        }
    };

    const saveDraft = () => saveCourse({ isPublished: false });
    const publish = () => saveCourse({ isPublished: true });

    const renderTabContent = () => (
        <>
            <div style={{ display: activeTab === "Course Info" ? "block" : "none" }}>
                <CourseInfoForm
                    courseInfo={courseData.info}
                    setCourseInfo={(info) => handleUpdateFormData(info, "info")}
                    setContent={(content) => handleUpdateFormData(content, "content")}
                    branches={courseData.branches}
                    setBranches={(branches) => handleUpdateFormData(branches, "branches")}
                />
            </div>
            <div style={{ display: activeTab === "Instructors" ? "block" : "none" }}>
                <CourseInstructorsForm
                    instructors={courseData.instructors}
                    setInstructors={(instructors) => handleUpdateFormData(instructors, "instructors")}
                    selectedMode={courseData.info.mode}
                />
            </div>
            <div style={{ display: activeTab === "Pricing" ? "block" : "none" }}>
                <CoursePricingForm
                    pricing={courseData.pricing}
                    setPricing={(pricing) => handleUpdateFormData(pricing, "pricing")}
                />
            </div>
            <div style={{ display: activeTab === "Content" ? "block" : "none" }}>
                <CourseContentForm content={courseData} setContent={setCourseData} />
            </div>
            <div style={{ display: activeTab === "Media" ? "block" : "none" }}>
                <CourseMediaForm
                    media={courseData.media}
                    setMedia={(media) => handleUpdateFormData(media, "media")}
                    existingImage={courseData.existingImage}
                    onRemoveExistingImage={() =>
                        setCourseData((prevData) => ({
                            ...prevData,
                            existingImage: null,
                        }))
                    }
                />
            </div>
        </>
    );

    const isLastTab = activeTab === TABS[TABS.length - 1].id;
    const isLive = Boolean(passedCourseData.isPublished);
    const isBusy = isSubmitting || Boolean(courseId && !passedCourseData._id);

    // "Save changes" keeps the course live or in drafts as it is; the other button is the one that switches it.
    let secondary = { label: "Save draft", onClick: saveDraft };
    let primary = isLastTab ? { label: "Submit course", onClick: publish } : { label: "Next", onClick: handleNext };
    if (courseId) {
        secondary = isLive ? { label: "Unpublish", onClick: saveDraft } : { label: "Publish", onClick: publish };
        primary = { label: "Save changes", onClick: isLive ? publish : saveDraft };
    }

    return (
        <div className="mx-auto max-w-5xl">
            <p className="hidden text-xs font-semibold uppercase tracking-widest text-orange-500 sm:block">Courses</p>
            <h1 className={`truncate text-lg font-semibold text-slate-950 sm:mt-1 sm:text-2xl ${courseId ? "" : "max-sm:hidden"}`}>
                {courseId ? courseData.info.name || "Edit course" : "New course"}
            </h1>

            <div className={`mb-3 sm:my-5 ${courseId ? "mt-3" : ""}`}>
                <PageTabBar tabs={TABS} activeTab={activeTab} onChange={setActiveTab} stretch />
            </div>

            <div className="rounded-3xl bg-white p-4 shadow-xs ring-1 ring-slate-200/70 sm:p-6">{renderTabContent()}</div>

            <div className="sticky bottom-0 z-20 -mx-4 -mb-6 mt-4 flex items-center gap-1.5 sm:gap-2 border-t border-slate-200 bg-slate-100/95 px-4 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] backdrop-blur-sm sm:mx-0 sm:px-0">
                <button
                    type="button"
                    onClick={handleCancel}
                    className="mr-auto h-10 rounded-xl px-2 text-[13px] sm:text-sm font-semibold text-slate-500 transition hover:text-slate-900"
                >
                    Cancel
                </button>
                <button
                    type="button"
                    onClick={secondary.onClick}
                    disabled={isBusy}
                    className="h-10 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-2.5 text-[13px] min-[360px]:px-3 sm:px-4 sm:text-sm font-semibold text-slate-700 transition hover:bg-slate-50 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50"
                >
                    {secondary.label}
                </button>
                <button
                    type="button"
                    onClick={primary.onClick}
                    disabled={isBusy}
                    className="h-10 whitespace-nowrap rounded-xl bg-[#FF6B35] px-2.5 text-[13px] min-[360px]:px-3 sm:px-5 sm:text-sm font-semibold text-white transition hover:bg-[#fd5a1f] active:scale-[0.97] disabled:cursor-not-allowed disabled:bg-slate-300"
                >
                    {isSubmitting ? "Saving…" : primary.label}
                </button>
            </div>
        </div>
    );
};

export default AddCoursePage;
