"use strict";

// The daily job that asks an instructor for a new Meet link once a learner in
// the class is locked out. The instructor must never learn that fees, or which
// learner, are the reason. Run with:  npm run test:integration

const { test, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");

process.env.MAIL_HOST = "";

const { startMemoryMongo, stopMemoryMongo, clearCollections } = require("./helpers/db");

const mongoose = require("mongoose");
const ClassRoster = require("../model/classRoster.model");
const Course = require("../model/course.model");
const CronRun = require("../model/cronRun.model");
const Student = require("../model/student.model");
const Teacher = require("../model/teacher.model");
const User = require("../model/user.model");
const notifications = require("../utils/notificationService");
const { JOB_NAME, askForNewClassLinks } = require("../services/classLinkRefresh");

const DAY_MS = 24 * 3600000;
const oid = () => new mongoose.Types.ObjectId();
const now = new Date();
const daysFromNow = (days) => new Date(now.getTime() + days * DAY_MS);
let seq = 0;

const original = { ...notifications };
let emails;
let notices;
let teacherUser;
let teacher;
let course;

const makeUser = (firstName, accountType) => {
  seq += 1;
  return User.create({
    name: { firstName, lastName: "Test" },
    password: "x",
    mobileNo: 9400000000 + seq,
    email: `${firstName.toLowerCase()}@test.com`,
    accountType,
  });
};

const makeCourse = (fields = {}) => {
  seq += 1;
  return Course.create({ name: "Drums", code: `DRM-${seq}`, level: "beginner", mode: "online", ...fields });
};

const makeStudent = async (firstName, { dueInDays, owes = course, installmentTotal = 6 }) => {
  const user = await makeUser(firstName, "student");
  return Student.create({
    userId: user._id,
    enrolledCourses: [{ courseId: owes._id, status: "in-progress" }],
    payments: [
      {
        courseId: owes._id,
        amount: 2500,
        paymentType: "Installment",
        PaymentStatus: "completed",
        monthlyPaymentStatus: "pending",
        installmentNo: 1,
        installmentTotal,
        dueDate: daysFromNow(dueInDays),
      },
    ],
  });
};

const makeRoster = (students, fields = {}) =>
  ClassRoster.create({
    teacherId: teacher._id,
    courseId: course._id,
    parentAvailabilityId: oid(),
    sessionType: "standard",
    recurringDays: ["monday", "thursday"],
    startTime: "19:00",
    endTime: "20:00",
    meetingLink: "https://meet.google.com/old-room",
    meetingLinkUpdatedAt: daysFromNow(-90),
    students: students.map((student) => ({ studentId: student._id })),
    ...fields,
  });

// CronRun.createdAt is set by timestamps, so it is written past mongoose.
const jobLiveSince = (date) =>
  CronRun.collection.insertOne({ name: JOB_NAME, createdAt: date, updatedAt: date });

before(async () => {
  await startMemoryMongo();
  notifications.sendEmails = async (mail) => void emails.push(mail);
  notifications.createDashboardNotice = async (notice) => void notices.push(notice);
});

after(async () => {
  Object.assign(notifications, original);
  await stopMemoryMongo();
});

beforeEach(async () => {
  await clearCollections();
  emails = [];
  notices = [];
  await jobLiveSince(daysFromNow(-60));
  teacherUser = await makeUser("Meera", "teacher");
  teacher = await Teacher.create({ userId: teacherUser._id, teacherDetail: oid() });
  course = await makeCourse();
});

test("the instructor is asked once, by notice and email, without the reason", async () => {
  const roster = await makeRoster([
    await makeStudent("Kiran", { dueInDays: -9 }),
    await makeStudent("Farah", { dueInDays: -12 }),
  ]);

  await askForNewClassLinks(now);
  assert.equal(emails.length, 1, "two locked learners in one class are one request");
  assert.equal(notices.length, 1);
  assert.deepEqual(emails[0].recipients, [teacherUser.email]);
  assert.deepEqual(notices[0].userIds.map(String), [String(teacherUser._id)]);
  assert.match(notices[0].message, /your Drums class \(Mon - Thu, 7:00 PM\)/);
  assert.match(emails[0].html, /dashboard\.dunamisindia\.co\.in\/teacher\/courses/);

  const sent = `${emails[0].subject} ${emails[0].html.replace(/<[^>]+>/g, " ")} ${notices[0].title} ${notices[0].message}`;
  assert.doesNotMatch(sent, /\b(fees?|dues?|overdue|pay(ment|ments|ing)?|paid|locked|paused)\b/i);
  assert.doesNotMatch(sent, /Kiran|Farah/);

  await askForNewClassLinks(daysFromNow(1));
  assert.equal(emails.length, 1, "not asked again the next day");
  assert.ok((await ClassRoster.findById(roster._id)).meetingLinkChangeAskedAt);
});

test("a later lock asks again; a link set since the lock does not", async () => {
  const roster = await makeRoster([
    await makeStudent("Kiran", { dueInDays: -9 }),
    await makeStudent("Farah", { dueInDays: 5 }),
  ]);

  await askForNewClassLinks(now);
  assert.equal(emails.length, 1);

  await ClassRoster.updateOne({ _id: roster._id }, { $set: { meetingLinkUpdatedAt: daysFromNow(2) } });
  await askForNewClassLinks(daysFromNow(3));
  assert.equal(emails.length, 1, "Kiran can't know the new link");

  await askForNewClassLinks(daysFromNow(14));
  assert.equal(emails.length, 2, "Farah was locked on day 13, after the new link was saved");
});

test("a learner locked before the job existed may know any link emailed until then", async () => {
  await CronRun.deleteMany({});
  await jobLiveSince(daysFromNow(-1));
  const students = [await makeStudent("Kiran", { dueInDays: -40 })];
  // Set after the lock (day -32), while reminder emails still carried links.
  const roster = await makeRoster(students, { meetingLinkUpdatedAt: daysFromNow(-10) });

  await askForNewClassLinks(now);
  assert.equal(emails.length, 1);

  await ClassRoster.updateOne(
    { _id: roster._id },
    { $set: { meetingLinkUpdatedAt: now, meetingLinkChangeAskedAt: null } }
  );
  await askForNewClassLinks(daysFromNow(1));
  assert.equal(emails.length, 1, "a link set after emails stopped is safe");
});

test("a learner whose plan ended unpaid still holds the link, so a new one is asked for", async () => {
  await makeRoster([await makeStudent("Kiran", { dueInDays: -65, installmentTotal: 2 })]);

  await askForNewClassLinks(now);

  assert.equal(emails.length, 1);
});

test("nobody is asked about classes with no locked learner, no link, or no need for one", async () => {
  const locked = await makeStudent("Kiran", { dueInDays: -30 });
  const other = await makeCourse({ name: "Piano" });
  const offline = await makeCourse({ mode: "offline" });
  const lockedOffline = await makeStudent("Farah", { dueInDays: -30, owes: offline });

  await makeRoster([await makeStudent("Asha", { dueInDays: 10 })]);
  await makeRoster([await makeStudent("Ravi", { dueInDays: -7 })]);
  await makeRoster([locked], { courseId: other._id });
  await makeRoster([locked], { meetingLink: "" });
  await makeRoster([locked], { branchId: oid() });
  await makeRoster([locked], { status: "archived" });
  await makeRoster([lockedOffline], { courseId: offline._id });
  await makeRoster([], { students: [{ studentId: locked._id, status: "removed" }] });

  await askForNewClassLinks(now);

  assert.deepEqual([emails.length, notices.length], [0, 0]);
});
