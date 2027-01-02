const mongoose = require("mongoose");

const webhookEventSchema = new mongoose.Schema(
  {
    idempotencyKey: { type: String, default: null },
    type: { type: String, default: null },
    eventTime: { type: Date, default: null },
    paymentStatus: { type: String, default: null },
    receivedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

// Append-only lifecycle trail: one entry per thing that happened to this
// payment, from the student's first intent through to fulfillment. Never
// mutated or pruned — it is the audit record when money and access disagree.
const transactionEventSchema = new mongoose.Schema(
  {
    type: { type: String, required: true },
    at: { type: Date, default: Date.now },
    actor: {
      type: String,
      enum: ["student", "admin", "system", "gateway"],
      default: "system",
    },
    actorUserId: { type: mongoose.Schema.Types.ObjectId, ref: "user", default: null },
    // Transaction status immediately after the event.
    status: { type: String, default: null },
    amount: { type: Number, default: null },
    detail: { type: String, default: null },
    meta: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { _id: false }
);

const paymentTransactionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
      required: true,
      index: true,
    },
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "student",
      required: true,
      index: true,
    },
    courseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "course",
      required: true,
      index: true,
    },
    teacherId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "teacher",
      required: true,
    },
    slotId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Slot",
      required: true,
      index: true,
    },
    parentAvailabilityId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    branchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Branch",
      default: null,
    },
    deliveryMode: {
      type: String,
      enum: ["online", "offline", null],
      default: null,
    },
    sessionType: {
      type: String,
      enum: ["standard", "premium"],
      required: true,
    },
    planType: {
      type: String,
      enum: ["monthly", "full"],
      required: true,
    },
    paymentType: {
      type: String,
      enum: ["Installment", "Full"],
      required: true,
    },
    // Chosen fixed-duration plan in months (3 / 6 / 12). Null for legacy
    // transactions that predate tenure plans.
    planMonths: { type: Number, default: null },
    // Named promotional offer bought instead of a tenure plan. The name is
    // snapshotted because the offer may be renamed or deleted after purchase.
    customPlanId: { type: mongoose.Schema.Types.ObjectId, default: null },
    customPlanName: { type: String, default: null },
    // Freelancer partner code entered by the student at payment.
    referralCode: { type: String, uppercase: true, trim: true, default: null },
    // Pre-discount amount, set only when a referral discount changed the charge.
    originalAmount: { type: Number, default: null },
    discountAmount: { type: Number, default: 0 },
    // Amount Cashfree actually captured. May be less than `amount` when a
    // Cashfree-side merchant offer/promo applied at checkout; the order is
    // still PAID for the full `amount`. Set at confirmation for reconciliation.
    gatewayCapturedAmount: { type: Number, default: null },
    // amount - gatewayCapturedAmount when a gateway offer reduced the capture.
    gatewayOfferDiscount: { type: Number, default: 0 },
    installmentNo: { type: Number, default: 1 },
    installmentTotal: { type: Number, default: 1 },
    installmentAmount: { type: Number, default: null },
    // Snapshotted from the course so the dues engine never re-reads it. A
    // running course keeps billing month-to-month past its tenure.
    courseType: { type: String, enum: ["fixed", "running"], default: "fixed" },
    // One level's length (6 months). Independent of the billing cycle — kept
    // for the "N of 6" display that switches on once levels are enforced.
    termMonths: { type: Number, default: null },
    termStartAt: { type: Date, default: null },
    dueDate: { type: Date, default: null },
    // Set when the installment is paid after class access was cut. A running
    // course back from 30+ days away restarts billing on the payment day
    // (billingRestart); a shorter gap moves the due date by the days classes
    // were off; a fixed course skips the months that went by unpaid.
    billingRestart: { type: Boolean, default: false },
    rejoin: {
      type: new mongoose.Schema(
        {
          kind: { type: String, enum: ["restart", "shift", "skip"], required: true },
          daysLate: { type: Number, default: 0 },
          daysOff: { type: Number, default: 0 },
          skippedInstallments: { type: Number, default: 0 },
          missedDueDate: { type: Date, default: null },
          reason: { type: String, default: "" },
        },
        { _id: false }
      ),
      default: null,
    },
    amount: { type: Number, required: true, min: 1 },
    currency: { type: String, enum: ["INR"], default: "INR" },
    gateway: { type: String, enum: ["cashfree", "manual"], default: "cashfree" },
    merchantOrderId: { type: String, required: true, unique: true, index: true },
    cashfreeCfOrderId: { type: String, default: null },
    paymentSessionId: { type: String, default: null },
    cashfreePaymentId: { type: String, default: null, index: true },
    cashfreeOrderStatus: { type: String, default: null },
    cashfreePaymentStatus: { type: String, default: null },
    paymentMode: { type: String, default: null },
    bankReference: { type: String, default: null },
    // Cash-at-centre collection: who took the money and what they wrote on the
    // receipt book. Only set for gateway: "manual" rows.
    collectedByUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
      default: null,
    },
    recordNote: { type: String, default: null },
    status: {
      type: String,
      enum: [
        "created",
        "pending",
        "paid",
        "paid_pending_fulfillment",
        "fulfilled",
        "failed",
        "dropped",
        "expired",
        "refunded",
      ],
      default: "created",
      index: true,
    },
    feeStatus: { type: String, enum: ["Due", "Paid"], default: "Due" },
    idempotencyKey: { type: String, default: null },
    requestFingerprint: { type: String, default: null },
    webhookEventKeys: [{ type: String }],
    webhookEvents: [webhookEventSchema],
    events: [transactionEventSchema],
    gatewayResponse: { type: mongoose.Schema.Types.Mixed, default: null },
    lastError: { type: String, default: null },
    verifiedAt: { type: Date, default: null },
    paidAt: { type: Date, default: null },
    failedAt: { type: Date, default: null },
    // Student got course access + payment record, but the class seat may still
    // be missing. Distinguishes "paid and got nothing" from "paid, no seat".
    coreFulfilledAt: { type: Date, default: null },
    fulfilledAt: { type: Date, default: null },
    notificationsSentAt: { type: Date, default: null },
    expiresAt: { type: Date, default: null },
    reconciledAt: { type: Date, default: null },
    reconcileAttempts: { type: Number, default: 0 },
    reconcileLastStatus: { type: String, default: null },
  },
  { timestamps: true }
);

paymentTransactionSchema.index({
  studentId: 1,
  courseId: 1,
  slotId: 1,
  sessionType: 1,
  paymentType: 1,
  installmentNo: 1,
  status: 1,
});
paymentTransactionSchema.index({ paidAt: -1 });

module.exports = mongoose.model("PaymentTransaction", paymentTransactionSchema);
