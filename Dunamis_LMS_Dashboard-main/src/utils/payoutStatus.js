export const payoutStatus = (record) => {
  if (record.payStatus === "Paid") return { tone: "emerald", label: "Paid" };
  if (record.approvedAt) return { tone: "amber", label: "Approved" };
  return { tone: "sky", label: "Draft" };
};
