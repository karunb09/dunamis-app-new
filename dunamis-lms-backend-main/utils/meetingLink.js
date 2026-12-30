// A class at a branch, or of an offline course, is taught in person and never
// has a join link. Needs the course's `mode` to be loaded.
const isOfflineClass = ({ branchId, course } = {}) =>
  Boolean(branchId) || course?.mode === "offline";

// A one-off room change lives on the dated Slot; the standing room lives on
// the weekly ClassRoster, so it survives slot regeneration.
const resolveSlotJoinLink = (slot, roster) =>
  isOfflineClass({ branchId: slot?.branchId, course: slot?.courseId })
    ? ""
    : (slot?.meetingLinkOverride || roster?.meetingLink || "").trim();

module.exports = { isOfflineClass, resolveSlotJoinLink };
