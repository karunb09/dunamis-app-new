const { scheduleWithHeartbeat } = require("../utils/cronHeartbeat");
const { sendJoinLinkReminders } = require("../services/classJoinReminder");

// Every 5 minutes. intervalHours is fractional so the ops page flags this as
// overdue in minutes, not a day like the nightly jobs.
scheduleWithHeartbeat("classJoinLinkReminder", "*/5 * * * *", () => sendJoinLinkReminders(), {
  intervalHours: 0.25,
});

module.exports = { sendJoinLinkReminders };
