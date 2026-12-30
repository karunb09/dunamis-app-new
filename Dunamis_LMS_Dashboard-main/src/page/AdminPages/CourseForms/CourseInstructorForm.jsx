import React, { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import Select from "react-select";
import { fetchTeachers } from "../../../redux/Intructor/teacherSlice";
import Field from "./Field";
import { selectStyles } from "./formStyles";

const InstructorForm = ({ instructors: propInstructors, setInstructors, selectedMode }) => {
    const dispatch = useDispatch();
    const {
        teachers: instructorOptions,
        loading,
        error,
    } = useSelector((state) => state.teachers);

    const [selectedInstructors, setSelectedInstructors] = useState(propInstructors || []);

    useEffect(() => {
        setSelectedInstructors(propInstructors || []);
    }, [propInstructors]);

    useEffect(() => {
        dispatch(fetchTeachers());
    }, [dispatch]);

    const filteredInstructors = selectedMode
        ? instructorOptions?.filter(
            (inst) =>
                inst?.teacherApplication?.mode?.toLowerCase() === selectedMode?.toLowerCase()
                || inst?.teacherApplication?.mode?.toLowerCase() === "hybrid"
        )
        : instructorOptions;

    const formattedOptions = filteredInstructors?.map((option) => ({
        value: option.id,
        label: `${option.user.name.firstName} ${option.user.name.lastName} (${option.teacherApplication?.areaOfExpertise || "N/A"})`,
    })) || [];

    const handleChange = (selectedOptions) => {
        const nextSelections = Array.isArray(selectedOptions) ? selectedOptions : [];
        setSelectedInstructors(nextSelections);
        setInstructors(nextSelections);
    };

    if (loading) return <p className="py-8 text-center text-sm text-slate-500">Loading instructors…</p>;
    if (error) return <p className="py-8 text-center text-sm text-rose-600">Error: {error}</p>;

    return (
        <Field
            id="course-instructors"
            label="Instructors"
            hint={selectedMode ? `Showing instructors who teach ${selectedMode} or in both modes.` : undefined}
        >
            <Select
                inputId="course-instructors"
                isMulti
                options={formattedOptions}
                value={selectedInstructors}
                onChange={handleChange}
                // Removal only via a chip's own ×: Backspace would drop the last (newest) instructor, clear-all drops everyone.
                backspaceRemovesValue={false}
                isClearable={false}
                placeholder="Select instructors"
                className="text-base sm:text-sm"
                styles={selectStyles}
            />
        </Field>
    );
};

export default InstructorForm;
