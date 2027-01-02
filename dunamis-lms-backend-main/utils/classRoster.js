const mongoose = require("mongoose");
const Slot = require("../model/slot.model");
const ClassRoster = require("../model/classRoster.model");
const Teacher = require("../model/teacher.model");
const { getMaxStudents } = require("./slotCapacity");

// How many weeks of dated slots to keep generated ahead of today.
const ROLLING_WEEKS = 3;

// Members who hold a seat in the class. Only "active" ones are written into the
// dated slots, so a slot's own head count misses the paused ones.
const SEATED_STATUSES = ["active", "paused"];

const startOfDay = (value) => {
  const date = new Date(value || new Date());
  date.setHours(0, 0, 0, 0);
  return date;
};

const endOfDay = (value) => {
  const date = new Date(value || new Date());
  date.setHours(23, 59, 59, 999);
  return date;
};

// Parses "HH:MM" (24h) or "H:MM AM/PM" into minutes past midnight.
const parseTimeMinutes = (value) => {
  const raw = String(value || "").trim();
  if (!raw) return 0;
  const meridiem = raw.match(/(am|pm)/i);
  const [h, m] = raw
    .replace(/\s*(am|pm)/i, "")
    .split(":")
    .map((n) => parseInt(n, 10) || 0);
  let hours = h;
  if (meridiem) {
    const isPM = /pm/i.test(meridiem[0]);
    if (isPM && hours < 12) hours += 12;
    if (!isPM && hours === 12) hours = 0;
  }
  return hours * 60 + m;
};

const slotStartAt = (slot) =>
  new Date(startOfDay(slot.date).getTime() + parseTimeMinutes(slot.startTime) * 60000);

// A slot that has already started must never gain new roster members — a
// student enrolling in the evening should not appear in the morning's class.
const hasSlotStarted = (slot, now = new Date()) => slotStartAt(slot) < now;

const rollingRange = (from = new Date()) => ({
  rangeStart: startOfDay(from),
  rangeEnd: endOfDay(new Date(startOfDay(from).getTime() + ROLLING_WEEKS * 7 * 86400000)),
});

// The class schedule for a new roster. Dated slots are regenerated whenever the
// instructor's week is re-saved, so the one picked at checkout can be gone by
// the time payment lands; the recurring entry it came from is the fallback.
// Without it the roster was created with blank times and every later save of it
// (e.g. setting the join link) failed validation.
const resolveClassSchedule = async (transaction) => {
  const slot = transaction.slotId
    ? await Slot.findById(transaction.slotId)
        .select("sessionType recurringDays startTime endTime branchId maxStudents")
        .lean()
    : null;
  if (slot?.startTime && slot?.endTime) return slot;

  const teacher = await Teacher.findOne(
    { "weeklyAvailability._id": transaction.parentAvailabilityId },
    { "weeklyAvailability.$": 1 }
  ).lean();
  const entry = teacher?.weeklyAvailability?.[0];
  if (!entry) return null;
  return {
    sessionType: entry.sessionType,
    recurringDays: entry.days,
    startTime: entry.startTime,
    endTime: entry.endTime,
    branchId: entry.branchId || null,
    maxStudents: entry.maxStudents,
  };
};

// Upserts the recurring-class roster for a fulfilled transaction and adds the
// student as an active member. Throws if the class is at capacity so the caller
// can route the payment to manual fulfillment. Returns null when the enrollment
// has no recurring class (no parentAvailabilityId).
const registerRosterMembership = async (transaction) => {
  // Installment 2 onwards carries the first payment's class reference, which goes
  // out of date when the week is rebuilt or the learner is moved. It continues
  // the seat they already hold; following the reference opened a copy of the class.
  if (Number(transaction.installmentNo) > 1) {
    const currentRoster = await ClassRoster.findOne({
      courseId: transaction.courseId,
      status: "active",
      students: {
        $elemMatch: { studentId: transaction.studentId, status: { $in: ["active", "paused"] } },
      },
    });
    if (currentRoster) return currentRoster;
  }

  const parentAvailabilityId = transaction.parentAvailabilityId;
  if (!parentAvailabilityId) return null;

  const slot = await resolveClassSchedule(transaction);
  // Only a new roster needs the schedule; renewals into an existing one don't.
  if (!slot && !(await ClassRoster.exists({ parentAvailabilityId }))) {
    throw new Error("Selected class is no longer on the instructor's schedule. Payment requires manual fulfillment.");
  }

  const sessionType = transaction.sessionType || slot?.sessionType || "standard";
  const branchId = transaction.branchId || slot?.branchId || null;
  const maxStudents =
    slot?.maxStudents ||
    getMaxStudents({ slotType: "enrolled", sessionType, branchId });

  const roster = await ClassRoster.findOneAndUpdate(
    { parentAvailabilityId },
    {
      $setOnInsert: {
        teacherId: transaction.teacherId,
        courseId: transaction.courseId,
        parentAvailabilityId,
        branchId: transaction.branchId || slot?.branchId || null,
        deliveryMode: transaction.deliveryMode || null,
        sessionType,
        recurringDays: slot?.recurringDays || [],
        startTime: slot?.startTime || "",
        endTime: slot?.endTime || "",
        maxStudents,
        status: "active",
      },
    },
    { returnDocument: "after", upsert: true }
  );

  const alreadyActive = (roster.students || []).some(
    (member) =>
      String(member.studentId) === String(transaction.studentId) &&
      member.status === "active"
  );
  if (alreadyActive) return roster;

  // A paused or away member is off the slot lists but still holds a seat, so
  // they count here — otherwise their seat is sold while they're gone. A
  // returning member is reactivated before this runs (services/enrollmentLapse.js).
  const seatedCount = (roster.students || []).filter((member) =>
    SEATED_STATUSES.includes(member.status)
  ).length;
  if (seatedCount >= roster.maxStudents) {
    throw new Error("Selected class is full. Payment requires manual fulfillment.");
  }

  // Someone who left this class and bought it again still has their old row.
  await ClassRoster.updateOne(
    {
      _id: roster._id,
      students: { $elemMatch: { studentId: transaction.studentId, status: "removed" } },
    },
    {
      $set: {
        "students.$.status": "active",
        "students.$.transactionRef": transaction._id,
        "students.$.enrolledAt": new Date(),
      },
    }
  );

  await ClassRoster.updateOne(
    { _id: roster._id, "students.studentId": { $ne: transaction.studentId } },
    {
      $push: {
        students: {
          studentId: transaction.studentId,
          transactionRef: transaction._id,
          status: "active",
          enrolledAt: new Date(),
        },
      },
    }
  );

  return ClassRoster.findById(roster._id);
};

// Seats held by paused members, per recurring class (parentAvailabilityId).
// Add to a dated slot's head count to see whether the class is really full.
const heldSeatCounts = async (parentAvailabilityIds, { exceptStudentId = null } = {}) => {
  const ids = [...new Set((parentAvailabilityIds || []).filter(Boolean).map(String))];
  if (!ids.length) return new Map();

  const rosters = await ClassRoster.find({
    parentAvailabilityId: { $in: ids.map((id) => new mongoose.Types.ObjectId(id)) },
    status: "active",
    "students.status": "paused",
  })
    .select("parentAvailabilityId students.studentId students.status")
    .lean();

  return new Map(
    rosters.map((roster) => [
      String(roster.parentAvailabilityId),
      roster.students.filter(
        (member) =>
          member.status === "paused" && String(member.studentId) !== String(exceptStudentId)
      ).length,
    ])
  );
};

// Soft-removes a student's active membership from one teacher's roster for a
// course, so a later reassignment can move them elsewhere. Returns the roster
// doc found, or null when the enrollment predates ClassRoster (caller must
// fall back to a direct Slot.students pull).
const removeRosterMembership = async ({ studentId, courseId, teacherId }) =>
  setRosterMemberStatus({ studentId, courseId, teacherId, status: "removed" });

// Moves a member between active / paused / removed. Pausing keeps the seat
// against capacity but stops applyRostersToSlots writing them into future
// slots, which is what takes them off the teacher's register. Leave teacherId out
// when all you have is a payment's: it names the first instructor, not the one a
// moved learner is with now.
const setRosterMemberStatus = async ({
  studentId,
  courseId,
  teacherId,
  status,
  fromStatuses = ["active"],
}) => {
  const roster = await ClassRoster.findOne({
    ...(teacherId ? { teacherId } : {}),
    courseId,
    status: "active",
    students: { $elemMatch: { studentId, status: { $in: fromStatuses } } },
  });
  if (!roster) return null;

  await ClassRoster.updateOne(
    { _id: roster._id, "students.studentId": studentId },
    { $set: { "students.$.status": status } }
  );

  return roster;
};

// Sets each enrolled slot's students from the roster for its recurring class.
// Only touches current/future slots (date >= today) so past attendance is never
// rewritten. The roster is authoritative for enrolled-class membership.
const applyRostersToSlots = async ({ teacherId, rangeStart, rangeEnd }) => {
  if (!teacherId) return { updated: 0 };

  const rosters = await ClassRoster.find({ teacherId })
    .select("parentAvailabilityId students status")
    .lean();
  if (!rosters.length) return { updated: 0 };

  // Archived rosters map to an empty set so archiving still clears future
  // slots; a class with no roster row at all is left alone below.
  const byParent = new Map();
  for (const roster of rosters) {
    const ids =
      roster.status === "active"
        ? (roster.students || [])
            .filter((member) => member.status === "active")
            .map((member) => String(member.studentId))
        : [];
    byParent.set(String(roster.parentAvailabilityId), ids);
  }

  const now = new Date();
  const from = new Date(Math.max(startOfDay(rangeStart).getTime(), startOfDay(now).getTime()));
  const slots = await Slot.find({
    createdBy: teacherId,
    slotType: "enrolled",
    date: { $gte: from, $lte: endOfDay(rangeEnd) },
  }).select("_id parentAvailabilityId students date startTime");

  const ops = [];
  for (const slot of slots) {
    // Skip occurrences that already started today — their roster is frozen.
    if (hasSlotStarted(slot, now)) continue;

    // No roster for this class — legacy slots, admin-enrolled seats and
    // directly-added students would otherwise be silently wiped.
    if (!byParent.has(String(slot.parentAvailabilityId))) continue;

    const desired = byParent.get(String(slot.parentAvailabilityId));
    const current = (slot.students || []).map(String);
    const unchanged =
      desired.length === current.length &&
      desired.every((id) => current.includes(id));
    if (unchanged) continue;

    ops.push({
      updateOne: {
        filter: { _id: slot._id },
        update: {
          $set: {
            students: desired.map((id) => new mongoose.Types.ObjectId(id)),
            currentStudentsCount: desired.length,
          },
        },
      },
    });
  }

  if (ops.length) await Slot.bulkWrite(ops, { ordered: false });
  return { updated: ops.length };
};

// Recurring schedule for a student, derived from roster membership. Used by the
// admin student-detail and student portal views (independent of any one dated slot).
const getStudentSchedules = async (studentId) => {
  const rosters = await ClassRoster.find({
    students: { $elemMatch: { studentId, status: "active" } },
    status: "active",
  })
    .select(
      "teacherId courseId parentAvailabilityId branchId sessionType recurringDays startTime endTime meetingLink"
    )
    .lean();

  return rosters.map((roster) => ({
    teacherId: roster.teacherId,
    courseId: roster.courseId,
    parentAvailabilityId: roster.parentAvailabilityId,
    branchId: roster.branchId,
    sessionType: roster.sessionType,
    recurringDays: roster.recurringDays || [],
    startTime: roster.startTime,
    endTime: roster.endTime,
    meetingLink: roster.meetingLink || "",
  }));
};

module.exports = {
  ROLLING_WEEKS,
  SEATED_STATUSES,
  heldSeatCounts,
  rollingRange,
  hasSlotStarted,
  parseTimeMinutes,
  startOfDay,
  endOfDay,
  registerRosterMembership,
  removeRosterMembership,
  setRosterMemberStatus,
  applyRostersToSlots,
  getStudentSchedules,
};
