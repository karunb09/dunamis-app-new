"use strict";

// The reminder sent 15 minutes before class. The load-bearing claim: a learner
// never receives the Meet link itself, because a learner whose access is
// paused could keep joining from the email. Run with:  npm run test:integration

const { test, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");

process.env.MAIL_HOST = "";

const { startMemoryMongo, stopMemoryMongo, clearCollections } = require("./helpers/db");

const mongoose = require("mongoose");
const ClassRoster = require("../model/classRoster.model");
const Course = require("../model/course.model");
const DemoBooking = require("../model/demoBooking.model");
const Slot = require("../model/slot.model");
const Student = require("../model/student.model");
const Teacher = require("../model/teacher.model");
const User = require("../model/user.model");
const notifications = require("../utils/notificationService");
const { setClassMeetingLink, setSlotMeetingLink, getMyClasses } = require("../controller/slot.controller");
const { sendJoinLinkReminders } = require("../services/classJoinReminder");

const LINK = "https://meet.google.com/abc-defg-hij";
const DAY_MS = 24 * 3600000;
const oid = () => new mongoose.Types.ObjectId();
let seq = 0;

const original = { ...notifications };
let emails;
let notices;
let events;

// 6:45 PM IST; the class starts at 7:00 PM.
const day = new Date();
day.setHours(0, 0, 0, 0);
const now = new Date(Date.UTC(day.getFullYear(), day.getMonth(), day.getDate(), 13, 15));

const makeUser = (firstName, accountType) => {
  seq += 1;
  return User.create({
    name: { firstName, lastName: "Test" },
    password: "x",
    mobileNo: 9300000000 + seq,
    email: `${firstName.toLowerCase()}@test.com`,
    accountType,
  });
};

const makeStudent = async (firstName, course, daysLate = null, installmentTotal = 6) => {
  const user = await makeUser(firstName, "student");
  const student = await Student.create({
    userId: user._id,
    enrolledCourses: [{ courseId: course._id, status: "in-progress" }],
    payments:
      daysLate === null
        ? []
        : [
            {
              courseId: course._id,
              amount: 2500,
              paymentType: "Installment",
              PaymentStatus: "completed",
              monthlyPaymentStatus: "pending",
              installmentNo: 1,
              installmentTotal,
              dueDate: new Date(now.getTime() - daysLate * DAY_MS - 3600000),
            },
          ],
  });
  return { user, student };
};

const makeTeacher = async () => {
  const user = await makeUser("Meera", "teacher");
  return { user, teacher: await Teacher.create({ userId: user._id, teacherDetail: oid() }) };
};

const makeCourse = (fields = {}) => {
  seq += 1;
  return Course.create({ name: "Guitar", code: `GTR-${seq}`, level: "beginner", mode: "online", ...fields });
};

const makeClass = async ({ course, teacher, students, meetingLink = LINK, branchId = null }) => {
  const parentAvailabilityId = oid();
  const roster = await ClassRoster.create({
    teacherId: teacher._id,
    courseId: course._id,
    branchId,
    parentAvailabilityId,
    sessionType: "standard",
    recurringDays: ["monday", "thursday"],
    startTime: "19:00",
    endTime: "20:00",
    meetingLink,
    students: students.map(({ student }) => ({ studentId: student._id })),
  });
  const slot = await Slot.create({
    courseId: course._id,
    createdBy: teacher._id,
    branchId,
    date: day,
    startTime: "19:00",
    endTime: "20:00",
    slotType: "enrolled",
    sessionType: "standard",
    students: students.map(({ student }) => student._id),
    parentAvailabilityId,
  });
  return { roster, slot };
};

const mockRes = () => {
  const res = { statusCode: null, body: null };
  res.status = (code) => ((res.statusCode = code), res);
  res.json = (body) => ((res.body = body), res);
  return res;
};

const emailTo = (user) => emails.filter((mail) => mail.recipients.includes(user.email));
const noticeTo = (user) =>
  notices.filter((notice) => notice.userIds.some((id) => String(id) === String(user._id)));

before(async () => {
  await startMemoryMongo();
  notifications.sendEmails = async (mail) => void emails.push(mail);
  notifications.createDashboardNotice = async (notice) => void notices.push(notice);
  notifications.notifyEvent = async (event) => void events.push(event);
});

after(async () => {
  Object.assign(notifications, original);
  await stopMemoryMongo();
});

beforeEach(async () => {
  await clearCollections();
  emails = [];
  notices = [];
  events = [];
});

test("paid and in-grace learners are sent to their dashboard, never the Meet link", async () => {
  const { teacher } = await makeTeacher();
  const course = await makeCourse();
  const paid = await makeStudent("Asha", course);
  const inGrace = await makeStudent("Ravi", course, 7);
  const { slot } = await makeClass({ course, teacher, students: [paid, inGrace] });

  await sendJoinLinkReminders(now);

  for (const { user } of [paid, inGrace]) {
    const [mail] = emailTo(user);
    assert.equal(mail.subject, "Your Guitar class starts in 15 minutes");
    assert.match(mail.html, /href="https:\/\/dunamisindia\.co\.in\/student"/);
    assert.match(mail.html, /7:00 PM – 8:00 PM/);
    assert.match(noticeTo(user)[0].message, /Join the Class/);
  }
  assert.equal(JSON.stringify({ emails, notices }).includes("meet.google.com"), false);
  assert.ok((await Slot.findById(slot._id)).joinLinkNotifiedAt);

  await sendJoinLinkReminders(now);
  assert.equal(emails.length, 2, "a class is only reminded once");
});

test("a learner whose plan ended unpaid is not reminded: there is nothing to join or pay", async () => {
  const { teacher } = await makeTeacher();
  const course = await makeCourse();
  const paid = await makeStudent("Asha", course);
  const ended = await makeStudent("Kiran", course, 65, 2);
  await makeClass({ course, teacher, students: [paid, ended] });

  await sendJoinLinkReminders(now);

  assert.equal(emailTo(paid.user).length, 1);
  assert.deepEqual([emailTo(ended.user).length, noticeTo(ended.user).length], [0, 0]);
});

test("a learner whose access is paused is asked to pay instead", async () => {
  const { teacher } = await makeTeacher();
  const course = await makeCourse();
  const paid = await makeStudent("Asha", course);
  const locked = await makeStudent("Kiran", course, 8);
  await makeClass({ course, teacher, students: [paid, locked] });

  await sendJoinLinkReminders(now);

  const [mail] = emailTo(locked.user);
  assert.equal(mail.subject, "Pay your fee to join your Guitar class");
  assert.match(mail.html, /href="https:\/\/dunamisindia\.co\.in\/student\/fees"/);
  assert.equal(noticeTo(locked.user).length, 1);
  assert.equal(noticeTo(locked.user)[0].title, "Pay your fee to join your class");
  assert.equal(noticeTo(paid.user)[0].title, "Your class starts in 15 minutes");
  assert.equal(JSON.stringify({ emails, notices }).includes("meet.google.com"), false);
});

test("an online class with no link still nudges its instructor", async () => {
  const { user, teacher } = await makeTeacher();
  const course = await makeCourse();
  await makeClass({ course, teacher, students: [await makeStudent("Asha", course)], meetingLink: "" });

  await sendJoinLinkReminders(now);

  assert.equal(events.length, 1);
  assert.equal(String(events[0].instructorUser._id), String(user._id));
  assert.equal(emails.length, 0);
});

test("offline classes send nothing, with or without a saved link", async () => {
  const { teacher } = await makeTeacher();
  const online = await makeCourse();
  const offline = await makeCourse({ mode: "offline" });
  const student = await makeStudent("Asha", offline);
  await makeClass({ course: offline, teacher, students: [student], meetingLink: "" });
  await makeClass({ course: offline, teacher, students: [student] });
  await makeClass({ course: online, teacher, students: [student], branchId: oid() });

  await sendJoinLinkReminders(now);

  assert.deepEqual([emails.length, notices.length, events.length], [0, 0, 0]);
});

test("a demo guest has no login, so still gets the link", async () => {
  const { teacher } = await makeTeacher();
  const course = await makeCourse();
  const slot = await Slot.create({
    courseId: course._id,
    createdBy: teacher._id,
    date: day,
    startTime: "19:00",
    endTime: "19:20",
    slotType: "demo",
    sessionType: "standard",
  });
  await DemoBooking.create({
    courseId: course._id,
    teacherId: teacher._id,
    slotId: slot._id,
    categoryId: oid(),
    subCategoryId: oid(),
    meetingLink: LINK,
    lead: { firstName: "Guest", lastName: "One", email: "guest@test.com", mobile: "9876543210" },
  });

  await sendJoinLinkReminders(now);

  assert.equal(emails.length, 1);
  assert.ok(emails[0].html.includes(LINK));
});

test("a link can't be saved on an offline class, only cleared", async () => {
  const { teacher } = await makeTeacher();
  const course = await makeCourse({ mode: "offline" });
  const student = await makeStudent("Asha", course);
  const { roster, slot } = await makeClass({ course, teacher, students: [student] });
  const user = { accountType: "teacher", roleId: String(teacher._id), userId: String(teacher.userId) };

  const saveClass = async (meetingLink) => {
    const res = mockRes();
    await setClassMeetingLink(
      { params: { parentAvailabilityId: String(roster.parentAvailabilityId) }, body: { meetingLink }, user },
      res
    );
    return res;
  };
  const saveSlot = async (meetingLink) => {
    const res = mockRes();
    await setSlotMeetingLink({ params: { id: String(slot._id) }, body: { meetingLink }, user }, res);
    return res;
  };

  assert.equal((await saveClass("https://meet.google.com/new")).statusCode, 400);
  assert.equal((await saveSlot("https://meet.google.com/new")).statusCode, 400);
  assert.equal((await ClassRoster.findById(roster._id)).meetingLink, LINK);

  assert.equal((await saveClass("")).statusCode, 200);
  assert.equal((await saveSlot("")).statusCode, 200);
  const cleared = await ClassRoster.findById(roster._id);
  assert.equal(cleared.meetingLink, "");
  assert.equal(String(cleared.courseId), String(course._id));
});

test("the instructor's link panel lists online classes only", async () => {
  const { teacher } = await makeTeacher();
  const online = await makeCourse();
  const offline = await makeCourse({ mode: "offline" });
  const student = await makeStudent("Asha", online);
  const { roster } = await makeClass({ course: online, teacher, students: [student] });
  await makeClass({ course: offline, teacher, students: [student] });
  await makeClass({ course: online, teacher, students: [student], branchId: oid() });

  const res = mockRes();
  await getMyClasses({ user: { accountType: "teacher", roleId: String(teacher._id) }, query: {} }, res);

  assert.deepEqual(
    res.body.classes.map((cls) => String(cls.parentAvailabilityId)),
    [String(roster.parentAvailabilityId)]
  );
});
