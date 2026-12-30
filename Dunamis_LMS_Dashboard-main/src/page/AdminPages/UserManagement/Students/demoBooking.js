import { istDayKey } from "../../../../utils/checkInFormat";
import { formatScheduleTime, to12Hour } from "../../../../utils/formatSchedule";
import { resolveImageUrl } from "../../../../utils/resolveImageUrl";

export const DEMO_STATUS_OPTIONS = ["Booked", "Attended", "Missed", "Rescheduled"];
export const ENROLLMENT_STATUS_OPTIONS = ["Not Enrolled", "Enrolled"];
export const FOLLOW_UP_OPTIONS = ["Pending", "Contacted", "Closed"];

export const DEMO_STATUS_CLASSES = {
    Booked: "bg-sky-50 text-sky-700 ring-1 ring-sky-200",
    Attended: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200",
    Missed: "bg-rose-50 text-rose-700 ring-1 ring-rose-200",
    Rescheduled: "bg-amber-50 text-amber-700 ring-1 ring-amber-200",
    Cancelled: "bg-slate-100 text-slate-600 ring-1 ring-slate-200",
};

const fullName = (name) => `${name?.firstName || ""} ${name?.lastName || ""}`.trim();

export const learnerOf = (booking) => {
    const lead = booking.lead || {};
    const user = booking.studentId?.userId || {};
    const email = lead.email || user.email || "";
    return {
        name: fullName({
            firstName: lead.firstName || user.name?.firstName,
            lastName: lead.lastName || user.name?.lastName,
        }) || email || "Guest student",
        email,
        phone: lead.phone || (user.mobileNo != null ? String(user.mobileNo) : ""),
        image: resolveImageUrl(user.image, ""),
    };
};

export const courseOf = (booking) =>
    booking.courseId ||
    booking.slotId?.courseId ||
    booking.studentId?.enrolledCourses?.find((c) => c.active !== false)?.courseId ||
    null;

export const instructorOf = (booking) =>
    fullName(booking.teacherId?.userId?.name) || booking.teacherId?.userId?.email || "Not assigned";

export const modeOf = (booking) =>
    booking.deliveryMode || courseOf(booking)?.mode || booking.studentId?.mode || "";

// Demo days and times are India time, whatever the viewer's device is set to.
export const demoDayKey = (booking) => (booking.slotId?.date ? istDayKey(new Date(booking.slotId.date)) : "");

export const isUpcoming = (booking) => demoDayKey(booking) >= istDayKey();

export const demoDate = (booking, options = {}) =>
    booking.slotId?.date
        ? new Date(booking.slotId.date).toLocaleDateString("en-IN", {
            timeZone: "Asia/Kolkata",
            day: "numeric",
            month: "short",
            ...options,
        })
        : "Date not set";

export const demoStart = (booking) => [demoDate(booking), to12Hour(booking.slotId?.startTime)].filter(Boolean).join(", ");

export const demoTime = (booking) => formatScheduleTime(booking.slotId);

export const hasFeedback = (booking) => Boolean((booking.teacherFeedback || "").trim());

export const needsFollowUp = (booking) =>
    hasFeedback(booking) && booking.followUp !== "Closed" && booking.enrollmentStatus !== "Enrolled";

export const isValidLink = (link) => !link || /^https:\/\/\S+$/.test(link);
