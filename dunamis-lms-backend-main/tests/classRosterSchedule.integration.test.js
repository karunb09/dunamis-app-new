"use strict";

// A learner paid for an online Drums class whose dated slot had been
// regenerated away between checkout and payment. The roster was created with
// blank times, and setting the class's join link then failed with "End Time is
// required." New rosters now take their schedule from the recurring entry.
//
// Run with:  npm run test:integration

const { test, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");

const { startMemoryMongo, stopMemoryMongo, clearCollections } = require("./helpers/db");

const mongoose = require("mongoose");
const ClassRoster = require("../model/classRoster.model");
const Teacher = require("../model/teacher.model");
const { registerRosterMembership } = require("../utils/classRoster");

const oid = () => new mongoose.Types.ObjectId();

before(startMemoryMongo);
after(stopMemoryMongo);
beforeEach(clearCollections);

async function teacherWithClass() {
  const entryId = oid();
  const teacher = await Teacher.create({
    userId: oid(),
    teacherDetail: oid(),
    weeklyAvailability: [
      {
        _id: entryId,
        days: ["monday", "thursday"],
        startTime: "19:00",
        endTime: "20:00",
        sessionType: "standard",
        slotType: "enrolled",
        courseId: oid(),
      },
    ],
  });
  return { teacher, entryId };
}

const paymentFor = ({ teacher, entryId }) => ({
  _id: oid(),
  studentId: oid(),
  teacherId: teacher._id,
  courseId: teacher.weeklyAvailability[0].courseId,
  parentAvailabilityId: entryId,
  slotId: oid(), // the dated slot picked at checkout, since regenerated away
  sessionType: "standard",
  deliveryMode: "online",
});

test("a roster whose picked slot is gone takes its schedule from the recurring class", async () => {
  const setup = await teacherWithClass();

  await registerRosterMembership(paymentFor(setup));

  const roster = await ClassRoster.findOne({ parentAvailabilityId: setup.entryId });
  assert.equal(roster.startTime, "19:00");
  assert.equal(roster.endTime, "20:00");
  assert.deepEqual(roster.recurringDays, ["monday", "thursday"]);
  assert.equal(roster.students.length, 1);

  roster.meetingLink = "https://meet.example.com/drums";
  await roster.save();
});

test("a class that no longer exists is refused instead of making a blank roster", async () => {
  const payment = paymentFor({ teacher: { _id: oid(), weeklyAvailability: [{}] }, entryId: oid() });

  await assert.rejects(() => registerRosterMembership(payment), /no longer on the instructor's schedule/);
  assert.equal(await ClassRoster.countDocuments(), 0);
});

test("a renewal into an existing roster still goes through when the class data is gone", async () => {
  const setup = await teacherWithClass();
  const first = paymentFor(setup);
  await registerRosterMembership(first);
  await Teacher.updateOne({ _id: setup.teacher._id }, { $set: { weeklyAvailability: [] } });

  const roster = await registerRosterMembership({ ...first, _id: oid(), slotId: oid() });

  assert.equal(roster.students.length, 1);
  assert.equal(roster.startTime, "19:00");
});
