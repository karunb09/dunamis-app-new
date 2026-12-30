import React, { useState, useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { FiPlus, FiX } from "react-icons/fi";
import { fetchContentById } from "../../../redux/Content/ContentSlice";
import CourseModule from "../CourseModule";
import Field from "./Field";
import { inputClass } from "./formStyles";

const CourseContentForm = ({ content, setContent }) => {
    const [objective, setObjective] = useState("");
    const [objectives, setObjectives] = useState([]);
    const dispatch = useDispatch();

    const selectedCourseId = Array.isArray(content?.content) && content.content.length > 0
        ? content.content[0]?._id || content.content[0]
        : null;

    useEffect(() => {
        if (selectedCourseId) {
            dispatch(fetchContentById(selectedCourseId));
        }
    }, [dispatch, selectedCourseId]);

    const {
        content: fetchedContent,
        loading,
        error,
    } = useSelector((state) => state.content);

    useEffect(() => {
        setObjectives(Array.isArray(content?.objectives) ? content.objectives : []);
    }, [content?.objectives]);

    useEffect(() => {
        if (selectedCourseId && fetchedContent?._id === selectedCourseId) {
            setContent((prev) => ({
                ...prev,
                content: [fetchedContent._id],
            }));
        }
    }, [fetchedContent, selectedCourseId, setContent]);

    // Add new objective
    const handleAddObjective = () => {
        if (objective.trim() !== "") {
            const newObjectives = [...objectives, objective.trim()];
            setObjectives(newObjectives);
            setObjective("");
            setContent((prev) => ({
                ...prev,
                objectives: newObjectives,
            }));
        }
    };

    // Remove specific objective
    const handleDeleteObjective = (index) => {
        const newObjectives = objectives.filter((_, i) => i !== index);
        setObjectives(newObjectives);
        setContent((prev) => ({
            ...prev,
            objectives: newObjectives,
        }));
    };

    // Allow "Enter" key to add objective
    const handleKeyDown = (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            handleAddObjective();
        }
    };

    if (loading) return <p className="py-8 text-center text-sm text-slate-500">Loading…</p>;
    if (error) return <p className="py-8 text-center text-sm text-rose-600">Error: {error}</p>;

    const modules = selectedCourseId && fetchedContent?._id === selectedCourseId ? fetchedContent.modules || [] : [];

    return (
        <div className="space-y-6">
            <div>
                <Field id="course-objective" label="Learning objectives">
                    <div className="flex items-start gap-2">
                        <textarea
                            id="course-objective"
                            value={objective}
                            onChange={(e) => setObjective(e.target.value)}
                            onKeyDown={handleKeyDown}
                            placeholder="Add one thing learners will be able to do"
                            maxLength={200}
                            rows={2}
                            className={`${inputClass} min-w-0 flex-1 resize-none`}
                        />
                        <button
                            type="button"
                            onClick={handleAddObjective}
                            disabled={!objective.trim()}
                            className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-2xl bg-gray-950 px-4 text-sm font-semibold text-white transition hover:bg-orange-600 active:scale-[0.97] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
                        >
                            <FiPlus size={16} /> Add
                        </button>
                    </div>
                </Field>

                {objectives.length > 0 && (
                    <ul className="mt-3 divide-y divide-slate-100 rounded-2xl bg-[#fbf8f4] pl-3.5 pr-1">
                        {objectives.map((obj, index) => (
                            <li key={index} className="flex items-center gap-2 text-sm text-slate-700">
                                <span className="min-w-0 flex-1 py-2.5">{obj}</span>
                                <button
                                    type="button"
                                    onClick={() => handleDeleteObjective(index)}
                                    className="flex h-11 w-11 shrink-0 items-center justify-center text-slate-400 transition hover:text-rose-600"
                                    aria-label={`Remove objective ${index + 1}`}
                                >
                                    <FiX size={16} />
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </div>

            <div>
                <h3 className="mb-1.5 text-sm font-medium text-slate-700">Curriculum</h3>
                {modules.length > 0 ? (
                    <div className="space-y-2">
                        {modules.map((module, index) => (
                            <CourseModule key={module._id} module={module} defaultOpen={index === 0} />
                        ))}
                    </div>
                ) : (
                    <p className="rounded-2xl border border-dashed border-slate-200 px-4 py-8 text-center text-sm text-slate-500">
                        {selectedCourseId ? "No modules in this course's content yet." : "Pick a course name on the Info tab first."}
                    </p>
                )}
            </div>
        </div>
    );
};

export default CourseContentForm;
