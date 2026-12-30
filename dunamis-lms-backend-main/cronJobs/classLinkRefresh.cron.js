const { scheduleWithHeartbeat } = require("../utils/cronHeartbeat");
const { JOB_NAME, askForNewClassLinks } = require("../services/classLinkRefresh");

// 9:30 AM IST = 04:00 UTC
scheduleWithHeartbeat(JOB_NAME, "0 4 * * *", () => askForNewClassLinks());

module.exports = { askForNewClassLinks };
