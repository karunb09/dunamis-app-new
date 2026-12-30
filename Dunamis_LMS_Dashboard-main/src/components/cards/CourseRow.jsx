import React, { useState } from "react";
import { FiBookOpen, FiMapPin, FiUsers } from "react-icons/fi";
import PhoneRow from "./PhoneRow";
import { resolveImageUrl } from "../../utils/resolveImageUrl";

const MODE_TONE = {
  online: "bg-emerald-50 text-emerald-700",
  offline: "bg-orange-50 text-orange-700",
};

const CourseRow = ({ course, fee, menuItems }) => {
  const [imageFailed, setImageFailed] = useState(false);
  const image = resolveImageUrl(course.image, "");

  return (
    <PhoneRow
      to={`/course/${course._id}`}
      title={course.name}
      subtitle={[course.category?.name, course.level].filter(Boolean).join(" · ")}
      menuItems={menuItems}
      media={
        image && !imageFailed ? (
          <img
            src={image}
            alt=""
            loading="lazy"
            onError={() => setImageFailed(true)}
            className="h-16 w-16 shrink-0 rounded-2xl bg-slate-100 object-cover"
          />
        ) : (
          <span className="inline-flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-orange-50 text-orange-500">
            <FiBookOpen size={22} />
          </span>
        )
      }
    >
      {course.mode && (
        <span className={`rounded-full px-2 py-0.5 font-medium capitalize ${MODE_TONE[course.mode] || "bg-slate-100 text-slate-600"}`}>
          {course.mode}
        </span>
      )}
      <span className="inline-flex items-center gap-1">
        <FiUsers size={13} className="shrink-0" aria-label="Students" /> {course.totalStudents || 0}
      </span>
      {course.mode === "offline" && (
        <span className="inline-flex items-center gap-1">
          <FiMapPin size={13} className="shrink-0" aria-label="Centres" /> {course.branchCount || 0}
        </span>
      )}
      <span className="ml-auto whitespace-nowrap font-semibold text-slate-900">
        {fee ? `₹${fee.toLocaleString("en-IN")}/mo` : "No fee set"}
      </span>
    </PhoneRow>
  );
};

export default CourseRow;
