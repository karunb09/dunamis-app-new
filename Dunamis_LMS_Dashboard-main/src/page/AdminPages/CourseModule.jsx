import React from "react";
import { FiChevronDown } from "react-icons/fi";

const CourseModule = ({ module, defaultOpen }) => {
    const lessons = module.lessons || [];
    return (
        <details open={defaultOpen} className="group rounded-2xl bg-[#fbf8f4]">
            <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 px-3.5 py-2.5 [&::-webkit-details-marker]:hidden">
                <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-gray-950">{module.title}</span>
                    <span className="block text-xs text-gray-500">
                        {[module.duration, `${lessons.length} ${lessons.length === 1 ? "lesson" : "lessons"}`].filter(Boolean).join(" · ")}
                    </span>
                </span>
                <FiChevronDown className="shrink-0 text-gray-400 transition-transform group-open:rotate-180" />
            </summary>
            {lessons.length > 0 && (
                <ol className="space-y-3 px-3.5 pb-3.5">
                    {lessons.map((lesson) => (
                        <li key={lesson._id} className="border-l-2 border-orange-200 pl-3">
                            <p className="text-sm font-medium text-gray-900">{lesson.title}</p>
                            {(lesson.topics || []).map((topic) => (
                                <p key={topic._id} className="mt-1 text-sm text-gray-600">
                                    <span className="font-medium text-gray-800">{topic.title}</span>
                                    {topic.description ? `: ${topic.description}` : ""}
                                </p>
                            ))}
                        </li>
                    ))}
                </ol>
            )}
        </details>
    );
};

export default CourseModule;
