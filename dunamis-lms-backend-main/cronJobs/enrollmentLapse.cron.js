const { scheduleWithHeartbeat } = require("../utils/cronHeartbeat");
const { LAPSE_JOB, runEnrollmentLapse } = require("../services/enrollmentLapse");

// 09:00 IST daily, after the 08:00 installment reminders.
scheduleWithHeartbeat(LAPSE_JOB, "30 3 * * *", async () => {
  const actions = await runEnrollmentLapse();
  const count = (kind) => actions.filter((action) => action.action === kind).length;
  console.log(
    `[EnrollmentLapse] away ${count("away")}, seats released ${count("release")}, plans ended ${count("ended")}, back ${count("back")}`
  );
});
