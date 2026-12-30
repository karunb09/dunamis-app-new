"use strict";

// Installment 2 onwards carries the class reference of the first payment, which
// goes out of date when the instructor's week is rebuilt or the learner moves.
// Paying used to act on it: it opened a second, sessionless copy of the class,
// or refused the order because the first session no longer existed. An
// installment continues the seat the learner already holds.
//
// Run with:  npm run test:integration

const { test, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");

process.env.MAIL_HOST = "";
process.env.CASHFREE_CLIENT_ID = process.env.CASHFREE_CLIENT_ID || "test-client-id";
process.env.CASHFREE_CLIENT_SECRET = process.env.CASHFREE_CLIENT_SECRET || "test-client-secret";

const { startMemoryMongo, stopMemoryMongo, clearCollections } = require("./helpers/db");

const mongoose = require("mongoose");
const ClassRoster = require("../model/classRoster.model");
const Course = require("../model/course.model");
const PaymentTransaction = require("../model/paymentTransaction.model");
const Slot = require("../model/slot.model");
const Student = require("../model/student.model");
const Teacher = require("../model/teacher.model");
const User = require("../model/user.model");
const cashfree = require("../utils/cashfreeClient");
const { createInstallmentOrder } = require("../controller/studentPayments.controller");
const { addStudentToSlot } = require("../services/enrollmentService");

const DAY_MS = 24 * 3600000;
const oid = () => new mongoose.Types.ObjectId();
const daysFromNow = (days) => new Date(Date.now() + days * DAY_MS);
const realCreateOrder = cashfree.createCashfreeOrder;
let seq = 0;

const makeUser = (accountType) => {
  seq += 1;
  return User.create({
    name: { firstName: "Asha", lastName: "Test" },
    password: "x",
    mobileNo: 9100000000 + seq,
    email: `installment${seq}@test.com`,
    accountType,
  });
};

const classEntry = (courseId, days = ["monday", "thursday"]) => ({
  _id: oid(),
  days,
  startTime: "19:00",
  endTime: "20:00",
  sessionType: "standard",
  slotType: "enrolled",
  courseId,
});

const makeTeacher = async (weeklyAvailability) =>
  Teacher.create({ userId: (await makeUser("teacher"))._id, teacherDetail: oid(), weeklyAvailability });

const makeRoster = (teacher, entry, students) =>
  ClassRoster.create({
    teacherId: teacher._id,
    courseId: entry.courseId,
    parentAvailabilityId: entry._id,
    sessionType: "standard",
    recurringDays: entry.days,
    startTime: entry.startTime,
    endTime: entry.endTime,
    students,
  });

const makeSlot = (teacher, courseId, parentAvailabilityId, fields = {}) =>
  Slot.create({
    courseId,
    createdBy: teacher._id,
    date: daysFromNow(-60),
    startTime: "19:00",
    endTime: "20:00",
    slotType: "enrolled",
    sessionType: "standard",
    maxStudents: 5,
    parentAvailabilityId,
    recurringDays: ["monday", "thursday"],
    ...fields,
  });

// A learner whose first payment names `firstSlot`, booked under an id that is no
// longer on the instructor's week, with installment 2 now due.
const scenario = async ({ slotFields } = {}) => {
  const courseId = oid();
  const entry = classEntry(courseId);
  const teacher = await makeTeacher([entry]);
  seq += 1;
  await Course.create({
    _id: courseId,
    name: "Violin",
    code: `VLN${seq}`,
    mode: "online",
    teacher: [teacher._id],
    price: [
      {
        sessionType: "standard",
        monthlyFee: 2000,
        fullPayment: 12000,
        installments: 6,
        tenurePlans: [{ months: 6, monthlyFee: 2000, fullPayment: 12000, discount: 0, isActive: true }],
      },
    ],
  });
  const oldClassId = oid();
  const firstSlot = await makeSlot(teacher, courseId, oldClassId, slotFields);
  const user = await makeUser("student");
  const student = await Student.create({
    userId: user._id,
    enrolledCourses: [{ courseId, slotId: firstSlot._id, status: "in-progress" }],
    payments: [
      {
        courseId,
        teacherId: teacher._id,
        slotId: firstSlot._id,
        parentAvailabilityId: oldClassId,
        sessionType: "standard",
        deliveryMode: "online",
        amount: 2000,
        installmentAmount: 2000,
        PaymentStatus: "completed",
        paymentType: "Installment",
        planType: "monthly",
        planMonths: 6,
        installmentNo: 1,
        installmentTotal: 6,
        monthlyPaymentStatus: "pending",
        dueDate: daysFromNow(-2),
        paidAt: daysFromNow(-32),
      },
    ],
  });
  return { courseId, entry, teacher, firstSlot, oldClassId, user, student };
};

const order = async ({ user, courseId }) => {
  const res = {};
  res.status = (code) => ((res.statusCode = code), res);
  res.json = (body) => ((res.body = body), res);
  await createInstallmentOrder(
    { user: { accountType: "student", userId: String(user._id) }, body: { courseId: String(courseId) } },
    res
  );
  return res;
};

const payInstallment = async (setup) => {
  const res = await order(setup);
  assert.equal(res.statusCode, 200, res.body?.message);
  const transaction = await PaymentTransaction.findById(res.body.transactionId);
  await addStudentToSlot(transaction);
  return transaction;
};

const activeClassesOf = async (student) =>
  (
    await ClassRoster.find({ students: { $elemMatch: { studentId: student._id, status: "active" } } })
  ).map((roster) => String(roster.parentAvailabilityId));

before(startMemoryMongo);
after(async () => {
  cashfree.createCashfreeOrder = realCreateOrder;
  await stopMemoryMongo();
});
beforeEach(async () => {
  await clearCollections();
  cashfree.createCashfreeOrder = async () => ({
    cf_order_id: 1,
    payment_session_id: "session",
    order_status: "ACTIVE",
    order_expiry_time: daysFromNow(1).toISOString(),
  });
});

test("paying an installment keeps the learner in their class instead of copying it", async () => {
  const setup = await scenario();
  await makeRoster(setup.teacher, setup.entry, [{ studentId: setup.student._id }]);

  const transaction = await payInstallment(setup);

  assert.equal(transaction.installmentNo, 2);
  assert.equal(await ClassRoster.countDocuments(), 1, "no copy of the class");
  assert.deepEqual(await activeClassesOf(setup.student), [String(setup.entry._id)]);
  // Installments are grouped by slotId: changing it would open a second set of dues.
  assert.equal(String(transaction.slotId), String(setup.firstSlot._id));
});

test("a learner moved to another instructor stays there when they pay", async () => {
  const setup = await scenario({ slotFields: { date: daysFromNow(3) } });
  const newEntry = classEntry(setup.courseId, ["tuesday", "friday"]);
  const newTeacher = await makeTeacher([newEntry]);
  await makeRoster(newTeacher, newEntry, [{ studentId: setup.student._id }]);

  await payInstallment(setup);

  assert.deepEqual(await activeClassesOf(setup.student), [String(newEntry._id)]);
  const oldSession = await Slot.findById(setup.firstSlot._id);
  assert.equal(oldSession.students.length, 0, "not put back into the old class's session");
});

test("a seat held for a paused learner is not reopened or copied", async () => {
  const setup = await scenario();
  const roster = await makeRoster(setup.teacher, setup.entry, [
    { studentId: setup.student._id, status: "paused" },
  ]);

  await payInstallment(setup);

  assert.equal(await ClassRoster.countDocuments(), 1);
  assert.equal((await ClassRoster.findById(roster._id)).students[0].status, "paused");
});

test("an installment can be paid after the first session was deleted", async () => {
  const setup = await scenario();
  await makeRoster(setup.teacher, setup.entry, [{ studentId: setup.student._id }]);
  await Slot.deleteOne({ _id: setup.firstSlot._id });

  await payInstallment(setup);

  assert.deepEqual(await activeClassesOf(setup.student), [String(setup.entry._id)]);
});

test("an installment can be paid when the first session has since filled up", async () => {
  const setup = await scenario({ slotFields: { maxStudents: 1, students: [oid()], currentStudentsCount: 1 } });
  await makeRoster(setup.teacher, setup.entry, [{ studentId: setup.student._id }]);

  assert.equal((await order(setup)).statusCode, 200);
});

test("a first payment still joins the class that was chosen", async () => {
  const setup = await scenario();
  const elsewhere = classEntry(setup.courseId, ["tuesday", "friday"]);
  await makeRoster(setup.teacher, elsewhere, [{ studentId: setup.student._id }]);
  const chosen = await makeSlot(setup.teacher, setup.courseId, setup.entry._id, { date: daysFromNow(3) });

  await addStudentToSlot({
    _id: oid(),
    studentId: setup.student._id,
    teacherId: setup.teacher._id,
    courseId: setup.courseId,
    slotId: chosen._id,
    parentAvailabilityId: setup.entry._id,
    sessionType: "standard",
    deliveryMode: "online",
    installmentNo: 1,
  });

  assert.ok((await activeClassesOf(setup.student)).includes(String(setup.entry._id)));
  assert.deepEqual((await Slot.findById(chosen._id)).students.map(String), [String(setup.student._id)]);
});
