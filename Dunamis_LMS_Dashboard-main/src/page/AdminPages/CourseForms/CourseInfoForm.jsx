import React, { useState, useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import ReactSelect from "react-select";
import { fetchAllBranches } from "../../../redux/Branch/branchSlice";
import { fetchAllContent } from "../../../redux/Content/ContentSlice";
import { LANGUAGE_OPTIONS, toLanguageOptions } from "../../../constants/languages";
import Field from "./Field";
import SelectInput from "./SelectInput";
import { inputClass, selectStyles } from "./formStyles";

const CourseInfoForm = ({ courseInfo, setCourseInfo, setContent, branches, setBranches }) => {
    const dispatch = useDispatch();

    const {
        contentList,
        loading: contentLoading,
        error: contentError,
    } = useSelector((state) => state.content);
    const { branches: allBranches, listStatus: branchListStatus } = useSelector((state) => state.branch);
    const publishedContentList = contentList.filter(content => content.status === "published");

    const [showDateFields, setShowDateFields] = useState(false);
    const [showBranchField, setShowBranchField] = useState(false);

    useEffect(() => {
        if (branchListStatus === "idle") {
            dispatch(fetchAllBranches());
        }
        dispatch(fetchAllContent());
    }, [dispatch, branchListStatus]);

    useEffect(() => {
        if (!courseInfo) return;

        setShowDateFields(courseInfo.courseType === "fixed");
        setShowBranchField(courseInfo.mode === "offline");
    }, [courseInfo]);

    const handleChange = (e) => {
        const { name, value } = e.target;
        setCourseInfo({ ...courseInfo, [name]: value });
    };

    const handleLanguagesChange = (selectedOptions) => {
        setCourseInfo({
            ...courseInfo,
            languages: (selectedOptions || []).map((option) => option.value),
        });
    };

    const handleCourseNameChange = (selectedOption) => {
        if (!selectedOption) {
            setCourseInfo({
                ...courseInfo,
                name: "",
                courseCode: "",
                category: "",
                subCategory: "",
            });
            setContent([]);
            return;
        }

        const selectedCourse = publishedContentList.find(
            (course) => course.courseName === selectedOption.label
        );

        if (selectedCourse) {
            setContent([selectedCourse._id]);

            setCourseInfo({
                ...courseInfo,
                name: selectedOption.label,
                courseCode: selectedCourse.courseCode,
                category: selectedCourse.category._id || "",
                subCategory: selectedCourse.subCategory?._id || "",
            });
        } else {
            setContent([]);
            setCourseInfo({
                ...courseInfo,
                name: selectedOption.label,
                courseCode: "",
                category: "",
                subCategory: "",
            });
        }
    };

    const handleCourseCodeChange = (selectedOption) => {
        setCourseInfo({
            ...courseInfo,
            courseCode: selectedOption ? selectedOption.value : "",
        });
    };

    const getBranchCityName = (branch) =>
        branch?.city?.cityName || branch?.city?.name || "Unassigned city";

    const getBranchCityId = (branch) =>
        branch?.city?._id || branch?.city || "unassigned";

    const branchOptions = Array.isArray(allBranches)
        ? allBranches
            .filter((branch) => branch?._id)
            .map((branch) => {
                const cityName = getBranchCityName(branch);
                return {
                    value: branch._id,
                    label: `${branch.branchName || "Unnamed Branch"} · ${cityName}`,
                    branchName: branch.branchName || "Unnamed Branch",
                    cityName,
                    cityId: getBranchCityId(branch),
                    optionType: "branch",
                };
            })
        : [];

    const branchOptionsByCity = branchOptions.reduce((acc, option) => {
        if (!acc[option.cityId]) {
            acc[option.cityId] = {
                cityId: option.cityId,
                cityName: option.cityName,
                branches: [],
            };
        }
        acc[option.cityId].branches.push(option);
        return acc;
    }, {});

    const branchSelectOptions = branchOptions.length
        ? [
            {
                label: "Quick select",
                options: [
                    {
                        value: "__all_branches__",
                        label: `All cities (${branchOptions.length} branches)`,
                        optionType: "all",
                    },
                ],
            },
            ...Object.values(branchOptionsByCity)
                .sort((a, b) => a.cityName.localeCompare(b.cityName))
                .map((cityGroup) => ({
                    label: cityGroup.cityName,
                    options: [
                        {
                            value: `__city_${cityGroup.cityId}__`,
                            label: `All branches in ${cityGroup.cityName}`,
                            cityId: cityGroup.cityId,
                            optionType: "city",
                        },
                        ...cityGroup.branches.sort((a, b) =>
                            a.branchName.localeCompare(b.branchName)
                        ),
                    ],
                })),
        ]
        : [];

    const toBranchSelection = (option) => ({
        label: option.label,
        value: option.value,
        cityName: option.cityName,
    });

    const selectedBranchOptions = Array.isArray(branches)
        ? branches
            .map((branch) => {
                const value = branch?.value || branch;
                return (
                    branchOptions.find((option) => option.value === value) || {
                        value,
                        label: branch?.label || "Selected branch",
                        optionType: "branch",
                    }
                );
            })
            .filter((branch) => branch?.value)
        : [];

    const handleBranchesChange = (selectedOptions) => {
        const selected = selectedOptions || [];

        if (selected.some((option) => option.optionType === "all")) {
            setBranches(branchOptions.map(toBranchSelection));
            return;
        }

        const selectedBranchIds = new Set();

        selected.forEach((option) => {
            if (option.optionType === "branch") {
                selectedBranchIds.add(option.value);
                return;
            }

            if (option.optionType === "city") {
                branchOptions
                    .filter((branch) => branch.cityId === option.cityId)
                    .forEach((branch) => selectedBranchIds.add(branch.value));
            }
        });

        setBranches(
            branchOptions
                .filter((option) => selectedBranchIds.has(option.value))
                .map(toBranchSelection)
        );
    };

    if (contentLoading) return <p className="py-8 text-center text-sm text-slate-500">Loading content…</p>;
    if (contentError) return <p className="py-8 text-center text-sm text-rose-600">Error: {contentError}</p>;

    const courseOptions = publishedContentList.map((course) => ({
        value: course.courseCode,
        label: course.courseName,
    }));

    const filteredCourseCodes = publishedContentList
        .filter((course) => course.courseName === courseInfo?.name)
        .map((course) => ({
            value: course.courseCode,
            label: course.courseCode,
        }));

    const uniqueCategories = Array.from(
        new Set(publishedContentList.map((course) => course.category._id))
    ).map((categoryId) => {
        return publishedContentList.find((course) => course.category._id === categoryId)
            ?.category;
    });

    const subCategoriesSet = new Set();
    publishedContentList.forEach((course) => {
        if (course.category._id === courseInfo?.category) {
            const subCats = Array.isArray(course.subCategory) 
                ? course.subCategory 
                : course.subCategory ? [course.subCategory] : [];
            
            subCats.forEach(subCat => {
                if (subCat && subCat._id) {
                    subCategoriesSet.add(
                        JSON.stringify({
                            id: subCat._id,
                            name: subCat.name,
                        })
                    );
                }
            });
        }
    });
    const subCategories = Array.from(subCategoriesSet).map((item) =>
        JSON.parse(item)
    );

    return (
        <div className="grid grid-cols-2 gap-x-3 gap-y-4 sm:gap-x-4">
            <Field id="course-name" label="Course name" required className="max-sm:col-span-2">
                <ReactSelect
                    inputId="course-name"
                    name="name"
                    value={
                        courseInfo?.name
                            ? { label: courseInfo.name, value: courseInfo.name }
                            : null
                    }
                    onChange={handleCourseNameChange}
                    options={courseOptions}
                    placeholder="Select a course name"
                    className="text-base sm:text-sm"
                    styles={selectStyles}
                    isClearable
                />
            </Field>

            <Field id="course-code" label="Course code" required className="max-sm:col-span-2">
                <ReactSelect
                    inputId="course-code"
                    name="courseCode"
                    value={
                        courseInfo?.courseCode
                            ? { value: courseInfo.courseCode, label: courseInfo.courseCode }
                            : null
                    }
                    onChange={handleCourseCodeChange}
                    options={filteredCourseCodes}
                    placeholder="Select a course code"
                    isDisabled={!courseInfo?.name}
                    className="text-base sm:text-sm"
                    styles={selectStyles}
                    isClearable
                />
            </Field>

            <Field id="course-category" label="Category">
                <SelectInput
                    id="course-category"
                    name="category"
                    value={courseInfo?.category || ""}
                    disabled
                    onChange={handleChange}
                >
                    <option value="">From course</option>
                    {uniqueCategories.map((category) => (
                        <option key={category._id} value={category._id}>
                            {category.name || "Unknown"}
                        </option>
                    ))}
                </SelectInput>
            </Field>

            <Field id="course-subcategory" label="Sub-category">
                <SelectInput
                    id="course-subcategory"
                    name="subCategory"
                    value={courseInfo?.subCategory || ""}
                    disabled
                    onChange={handleChange}
                >
                    <option value="">From course</option>
                    {subCategories.map((sub) => (
                        <option key={sub.id} value={sub.id}>
                            {sub.name}
                        </option>
                    ))}
                </SelectInput>
            </Field>

            <Field id="course-description" label="Description" required className="col-span-2">
                <textarea
                    id="course-description"
                    name="description"
                    value={courseInfo?.description || ""}
                    onChange={handleChange}
                    placeholder="What learners will get from this course"
                    maxLength={200}
                    rows={3}
                    className={`${inputClass} resize-none`}
                />
                <p className="mt-1 text-right text-xs text-slate-400">
                    {(courseInfo?.description || "").length}/200
                </p>
            </Field>

            <Field id="course-mode" label="Mode" required>
                <SelectInput
                    id="course-mode"
                    name="mode"
                    value={courseInfo?.mode || ""}
                    onChange={handleChange}
                >
                    <option value="">Select</option>
                    <option value="online">Online</option>
                    <option value="offline">Offline</option>
                </SelectInput>
            </Field>

            <Field id="course-type" label="Course type" required>
                <SelectInput
                    id="course-type"
                    name="courseType"
                    value={courseInfo?.courseType || ""}
                    onChange={handleChange}
                >
                    <option value="">Select</option>
                    <option value="fixed">Fixed</option>
                    <option value="running">Running</option>
                </SelectInput>
            </Field>

            {showDateFields && (
                <>
                    <Field id="course-start" label="Start date" required>
                        <input
                            id="course-start"
                            type="date"
                            name="startDate"
                            value={courseInfo.startDate || ""}
                            onChange={handleChange}
                            className={`${inputClass} max-sm:px-2.5`}
                        />
                    </Field>

                    <Field id="course-end" label="End date" required>
                        <input
                            id="course-end"
                            type="date"
                            name="endDate"
                            value={courseInfo.endDate || ""}
                            onChange={handleChange}
                            className={`${inputClass} max-sm:px-2.5`}
                        />
                    </Field>
                </>
            )}

            {showBranchField && (
                <Field
                    id="course-branches"
                    label="Branches"
                    required
                    className="col-span-2"
                    hint="Pick “All cities” for every branch, or a city to add all of its branches."
                >
                    <ReactSelect
                        inputId="course-branches"
                        isMulti
                        name="branches"
                        options={branchSelectOptions}
                        value={selectedBranchOptions}
                        onChange={handleBranchesChange}
                        className="text-base sm:text-sm"
                        placeholder="Select cities or branches"
                        closeMenuOnSelect={false}
                        isDisabled={branchListStatus === "loading"}
                        noOptionsMessage={() => "No branches available"}
                        styles={selectStyles}
                    />
                </Field>
            )}

            <Field id="course-level" label="Level" required>
                <SelectInput
                    id="course-level"
                    name="level"
                    value={courseInfo?.level || ""}
                    onChange={handleChange}
                >
                    <option value="">Select</option>
                    <option value="beginner">Beginner</option>
                    <option value="intermediate">Intermediate</option>
                    <option value="advanced">Advanced</option>
                </SelectInput>
            </Field>

            <Field id="course-certification" label="Certification" required>
                <SelectInput
                    id="course-certification"
                    name="certification"
                    value={courseInfo?.certification || ""}
                    onChange={handleChange}
                >
                    <option value="">Select</option>
                    <option value="certification">Yes</option>
                    <option value="non-certification">No</option>
                </SelectInput>
            </Field>

            <Field
                id="course-term"
                label="Level duration (months)"
                className="max-sm:col-span-2"
                hint="How long this level runs. This is separate from the payment plan."
            >
                <input
                    id="course-term"
                    type="number"
                    inputMode="numeric"
                    name="termMonths"
                    min="1"
                    value={courseInfo?.termMonths ?? 6}
                    onChange={handleChange}
                    className={inputClass}
                />
            </Field>

            <Field
                id="course-languages"
                label="Teaching languages"
                className="max-sm:col-span-2"
                hint="Shown to students on the website. Defaults to English."
            >
                <ReactSelect
                    inputId="course-languages"
                    isMulti
                    name="languages"
                    options={LANGUAGE_OPTIONS}
                    value={toLanguageOptions(courseInfo?.languages)}
                    onChange={handleLanguagesChange}
                    className="text-base sm:text-sm"
                    placeholder="Select languages"
                    closeMenuOnSelect={false}
                    styles={selectStyles}
                />
            </Field>
        </div>
    );
};

export default CourseInfoForm;
