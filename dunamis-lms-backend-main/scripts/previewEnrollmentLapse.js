/**
 * Trial run of the daily enrollment-lapse job (services/enrollmentLapse.js):
 * who would go "away" (fee unpaid 30 days: off the class list, seat held),
 * whose seat would be released (30 days after that) and whose fixed plan has
 * "ended" unpaid (closed at once), without writing or sending anything.
 *
 * The clocks count from the later of the missed due date and the day the job
 * first ran, so learners already overdue at launch get the full 30 + 30 days.
 * Before the job has ever run, the launch day is taken as today.
 *
 * Read-only. Run from dunamis-lms-backend-main/:
 *   node scripts/previewEnrollmentLapse.js            # what happens today
 *   node scripts/previewEnrollmentLapse.js --in=30    # who goes away in 30 days
 * Seat releases only show for learners already away (a trial run marks no one).
 */

require("dotenv").config();
const mongoose = require("mongoose");

require("../model/user.model");
require("../model/course.model");
const { lapseLiveSince, runEnrollmentLapse } = require("../services/enrollmentLapse");

const DAY_MS = 86400000;
const day = (value) =>
  value ? new Date(value).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) : "—";

(async () => {
  const inDays = Number((process.argv.find((arg) => arg.startsWith("--in=")) || "--in=0").slice(5));
  await mongoose.connect(process.env.MONGODB_URL);

  const liveSince = (await lapseLiveSince()) || new Date();
  const now = new Date(Date.now() + inDays * DAY_MS);
  const actions = await runEnrollmentLapse({ now, liveSince, dryRun: true });

  console.log(`Job live since ${day(liveSince)}; as of ${day(now)}: ${actions.length} change(s).`);
  for (const action of actions) {
    console.log(
      [
        action.action.padEnd(7),
        action.name,
        action.courseName,
        `due ${day(action.dueDate)}`,
        `${action.daysLate} days late`,
        `Rs. ${action.amount}`,
        action.seatReleaseAt ? `seat held until ${day(action.seatReleaseAt)}` : "",
      ]
        .filter(Boolean)
        .join(" | ")
    );
  }

  await mongoose.disconnect();
})().catch(async (error) => {
  console.error(error);
  await mongoose.disconnect();
  process.exit(1);
});
