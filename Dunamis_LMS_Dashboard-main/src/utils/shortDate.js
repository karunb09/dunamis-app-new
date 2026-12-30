import dayjs from "dayjs";

// "28 Nov" this year, "28 Nov 2025" for any other: short enough for a phone row.
export const formatShortDate = (date) =>
  date ? dayjs(date).format(dayjs(date).isSame(dayjs(), "year") ? "D MMM" : "D MMM YYYY") : "";
