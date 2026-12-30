const ACTIVE = {
  label: "Active",
  className: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200",
  dot: true,
  dotClass: "bg-emerald-500",
};
const INACTIVE = {
  label: "Inactive",
  className: "bg-rose-50 text-rose-700 ring-1 ring-rose-200",
  dot: true,
  dotClass: "bg-rose-500",
};

export const accountBadge = (accountStatus) => (accountStatus === "active" ? ACTIVE : INACTIVE);
