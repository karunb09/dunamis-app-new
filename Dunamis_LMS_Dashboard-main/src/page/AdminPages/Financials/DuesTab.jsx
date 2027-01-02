import React, { useEffect, useState } from "react";
import dayjs from "dayjs";
import { useDispatch, useSelector } from "react-redux";
import { toast } from "react-hot-toast";
import { FiCopy, FiDollarSign } from "react-icons/fi";
import { fetchAllBranches } from "../../../redux/Branch/branchSlice";
import { useDues } from "../../../hooks/usePayments";
import RecordCashModal from "./RecordCashModal";
import DataTable from "../../../components/Table";
import Pagination from "../../../components/Pagination";
import RowActionsMenu from "../../../components/RowActionsMenu";
import BarRow from "../../../components/insights/BarRow";
import ExportMenu from "../../../components/ExportMenu";
import useFinanceExport from "./useFinanceExport";
import { installmentSummary } from "../../../utils/installmentLabel";
import { BUCKET_META, formatInr, studentName } from "./financeFormat";
import { Pill, EmptyBox, ErrorBox, TableSkeleton, StudentCell, CourseCell } from "./financeUi";
import { useMyScope } from "../../../hooks/useOrg";
import usePersistedState from "../../../hooks/usePersistedState";
import { sessionStateKey } from "../../../utils/authSession";

const LIMIT = 50;
const BUCKET_ORDER = ["0-7", "8-30", "30+"];

const inputClass =
  "rounded-2xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 focus:border-orange-400 focus:outline-hidden focus:ring-2 focus:ring-orange-100";

const dateCell = (value) => (
  <span className="text-slate-600">{value ? dayjs(value).format("D MMM YYYY") : "—"}</span>
);

const awayExportColumns = [
  { header: "Student", value: (r) => studentName(r.student), width: 24 },
  { header: "Email", value: (r) => r.student?.email, width: 26 },
  { header: "Phone", value: (r) => r.student?.phone },
  { header: "Course", value: (r) => r.course?.name, width: 26 },
  { header: "Fee to rejoin", value: (r) => r.amountDue },
  { header: "Unpaid since", value: (r) => (r.dueDate ? dayjs(r.dueDate).format("YYYY-MM-DD") : "") },
  { header: "Away since", value: (r) => (r.awayAt ? dayjs(r.awayAt).format("YYYY-MM-DD") : "") },
  {
    header: "Seat released on",
    value: (r) => (r.seatReleaseAt ? dayjs(r.seatReleaseAt).format("YYYY-MM-DD") : ""),
  },
  { header: "Mode", value: (r) => r.deliveryMode || "" },
  { header: "Branch", value: (r) => r.branch?.branchName || "Online" },
];

const VIEWS = [
  { key: "owed", label: "Owed" },
  { key: "away", label: "Away learners" },
];

const exportColumns = [
  { header: "Student", value: (r) => studentName(r.student), width: 24 },
  { header: "Email", value: (r) => r.student?.email, width: 26 },
  { header: "Phone", value: (r) => r.student?.phone },
  { header: "Course", value: (r) => r.course?.name, width: 26 },
  { header: "Installment", value: (r) => r.installmentNo },
  { header: "Of", value: (r) => (r.courseType === "running" ? "" : r.installmentTotal) },
  { header: "Amount due", value: (r) => r.amountDue },
  { header: "Due date", value: (r) => (r.dueDate ? dayjs(r.dueDate).format("YYYY-MM-DD") : "") },
  { header: "Days late", value: (r) => r.daysLate },
  { header: "Age bucket", value: (r) => BUCKET_META[r.bucket]?.label || r.bucket },
  {
    header: "Last reminded",
    value: (r) => (r.lastRemindedAt ? dayjs(r.lastRemindedAt).format("YYYY-MM-DD") : ""),
  },
  { header: "Mode", value: (r) => r.deliveryMode || "" },
  { header: "Branch", value: (r) => r.branch?.branchName || "Online" },
];

const DuesTab = () => {
  const dispatch = useDispatch();
  const [page, setPage] = useState(1);
  const [view, setView] = usePersistedState(sessionStateKey("financeDuesView"), "owed");
  const away = view === "away";
  const [bucket, setBucket] = usePersistedState(sessionStateKey("financeDuesBucket"), "");
  const [deliveryMode, setDeliveryMode] = usePersistedState(sessionStateKey("financeDuesMode"), "");
  const [branchId, setBranchId] = usePersistedState(sessionStateKey("financeDuesBranch"), "");
  const [cashRow, setCashRow] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);

  const allBranches = useSelector((state) => state.branch?.branches) || [];
  const { data: myScope } = useMyScope();
  const branches = myScope?.scoped ? myScope.branches : allBranches;

  useEffect(() => {
    if (!allBranches.length) dispatch(fetchAllBranches());
  }, [dispatch, allBranches.length]);

  const params = {
    page,
    limit: LIMIT,
    view: away ? "away" : undefined,
    bucket: (!away && bucket) || undefined,
    deliveryMode: deliveryMode || undefined,
    branchId: branchId || undefined,
  };
  const { data, isLoading, isError, error, refetch } = useDues(params);

  // The dues aggregation projects `_id: 0` — DataTable keys selection off
  // `_id`, so surface the installment's own id under that name.
  const rows = (data?.rows || []).map((row) => ({ ...row, _id: row.paymentId }));
  const selectedRows = rows.filter((row) => selectedIds.includes(row._id));

  const { exporting, exportAll, exportSelected } = useFinanceExport({
    scope: "dues",
    sheetName: away ? "Away learners" : "Dues",
    fileNamePrefix: away ? "dunamis-away-learners" : "dunamis-dues",
    params,
    columns: away ? awayExportColumns : exportColumns,
  });
  const totals = data?.totals || { amount: 0, count: 0, students: 0, maxDaysLate: 0 };
  const agingByBucket = Object.fromEntries((data?.aging || []).map((a) => [a.bucket, a]));
  const agingMax = Math.max(...(data?.aging || []).map((a) => a.amount), 1);

  const actionsColumn = {
    key: "_actions",
    header: "",
    render: (_value, row) => (
      <RowActionsMenu
        items={[
          {
            label: away ? "Record cash (rejoins batch)" : "Record cash payment",
            icon: <FiDollarSign />,
            onClick: () => setCashRow(row),
          },
          {
            label: "Copy student email",
            icon: <FiCopy />,
            onClick: () => {
              navigator.clipboard.writeText(row.student?.email || "");
              toast.success("Email copied");
            },
          },
          ...(row.student?.phone
            ? [
                {
                  label: "Copy phone",
                  icon: <FiCopy />,
                  onClick: () => {
                    navigator.clipboard.writeText(String(row.student.phone));
                    toast.success("Phone copied");
                  },
                },
              ]
            : []),
        ]}
      />
    ),
  };

  const awayColumns = [
    { key: "student", header: "Student", render: (value) => <StudentCell value={value} /> },
    { key: "course", header: "Course", render: (value) => <CourseCell value={value} /> },
    {
      key: "amountDue",
      header: "Fee to rejoin",
      render: (value) => <span className="font-semibold text-slate-800">{formatInr(value)}</span>,
    },
    { key: "dueDate", header: "Unpaid since", render: dateCell },
    { key: "awayAt", header: "Away since", render: dateCell },
    {
      key: "seatReleaseAt",
      header: "Seat released on",
      render: (value) => {
        const daysLeft = value ? dayjs(value).diff(dayjs(), "day") : null;
        return (
          <span className={daysLeft !== null && daysLeft <= 7 ? "font-semibold text-rose-600" : "text-slate-600"}>
            {value ? dayjs(value).format("D MMM YYYY") : "—"}
            {daysLeft !== null && daysLeft >= 0 ? (
              <span className="block text-xs font-normal text-slate-400">in {daysLeft} days</span>
            ) : null}
          </span>
        );
      },
    },
    {
      key: "deliveryMode",
      header: "Mode",
      render: (value) => <span className="capitalize text-slate-600">{value || "—"}</span>,
    },
    {
      key: "branch",
      header: "Branch",
      render: (value) => <span className="text-slate-600">{value?.branchName || "Online"}</span>,
    },
    actionsColumn,
  ];

  const columns = [
    { key: "student", header: "Student", render: (value) => <StudentCell value={value} /> },
    { key: "course", header: "Course", render: (value) => <CourseCell value={value} /> },
    {
      key: "installmentNo",
      header: "Installment",
      render: (value, row) => (
        <span className="text-slate-600">{installmentSummary(row)}</span>
      ),
    },
    {
      key: "amountDue",
      header: "Amount due",
      render: (value) => <span className="font-semibold text-slate-800">{formatInr(value)}</span>,
    },
    {
      key: "dueDate",
      header: "Due",
      render: (value) => <span className="text-slate-600">{dayjs(value).format("D MMM YYYY")}</span>,
    },
    {
      key: "daysLate",
      header: "Days late",
      render: (value) => (
        <span className={value > 30 ? "font-semibold text-rose-600" : "text-slate-600"}>{value}</span>
      ),
    },
    {
      key: "bucket",
      header: "Age",
      render: (value) => {
        const meta = BUCKET_META[value] || { label: value, tone: "slate" };
        return <Pill tone={meta.tone}>{meta.label}</Pill>;
      },
    },
    {
      key: "lastRemindedAt",
      header: "Last reminded",
      render: (value) => (
        <span className="text-xs text-slate-500">
          {value ? dayjs(value).format("D MMM YYYY") : "—"}
        </span>
      ),
    },
    {
      key: "deliveryMode",
      header: "Mode",
      render: (value) => <span className="capitalize text-slate-600">{value || "—"}</span>,
    },
    {
      key: "branch",
      header: "Branch",
      render: (value) => <span className="text-slate-600">{value?.branchName || "Online"}</span>,
    },
    actionsColumn,
  ];

  const switchView = (next) => {
    setView(next);
    setPage(1);
    setSelectedIds([]);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Dues view">
        {VIEWS.map((option) => (
          <button
            key={option.key}
            type="button"
            role="tab"
            aria-selected={view === option.key}
            onClick={() => switchView(option.key)}
            className={`rounded-2xl border px-4 py-2.5 text-sm font-medium transition ${
              view === option.key
                ? "border-orange-300 bg-orange-50 text-orange-700"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      {away ? (
        <>
          <p className="rounded-2xl bg-orange-50 px-4 py-3 text-sm leading-6 text-orange-800 ring-1 ring-orange-200">
            Learners whose fee has gone unpaid for 30 days. They're off the class list and their
            seat is held for 30 more days. Paying online or in cash puts them back in their batch,
            and missed months aren't charged. Their fees aren't counted in the Owed total.
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Learners away</p>
              <p className="text-lg font-semibold text-slate-900">{totals.students || 0}</p>
              <p className="text-xs text-slate-400">{totals.count || 0} course(s)</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Fees to win back</p>
              <p className="text-lg font-semibold text-slate-900">{formatInr(totals.amount)}</p>
              <p className="text-xs text-slate-400">one month each</p>
            </div>
          </div>
        </>
      ) : (
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Total receivable</p>
          <p className="text-lg font-semibold text-slate-900">{formatInr(totals.amount)}</p>
          <p className="text-xs text-slate-400">as of today</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Students owing</p>
          <p className="text-lg font-semibold text-slate-900">{totals.students || 0}</p>
          <p className="text-xs text-slate-400">{totals.count || 0} installment(s)</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Oldest</p>
          <p className="text-lg font-semibold text-slate-900">{totals.maxDaysLate || 0} days</p>
          <p className="text-xs text-slate-400">past due</p>
        </div>
      </div>
      )}

      {!away && (data?.aging || []).length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">Aging</p>
          {BUCKET_ORDER.filter((b) => agingByBucket[b]).map((b) => (
            <BarRow
              key={b}
              label={BUCKET_META[b].label}
              value={agingByBucket[b].amount}
              displayValue={formatInr(agingByBucket[b].amount)}
              max={agingMax}
              tone={b === "0-7" ? "amber" : "rose"}
            />
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {!away && (
        <select
          value={bucket}
          onChange={(e) => {
            setBucket(e.target.value);
            setPage(1);
          }}
          className={inputClass}
        >
          <option value="">All ages</option>
          {BUCKET_ORDER.map((b) => (
            <option key={b} value={b}>
              {BUCKET_META[b].label}
            </option>
          ))}
        </select>
        )}
        <select
          value={deliveryMode}
          onChange={(e) => {
            setDeliveryMode(e.target.value);
            // A branch only means something for offline dues.
            if (e.target.value !== "offline") setBranchId("");
            setPage(1);
          }}
          className={inputClass}
        >
          <option value="">All modes</option>
          <option value="online">Online</option>
          <option value="offline">Offline</option>
        </select>
        <select
          value={branchId}
          disabled={deliveryMode !== "offline"}
          onChange={(e) => {
            setBranchId(e.target.value);
            setPage(1);
          }}
          className={`${inputClass} disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400`}
          title={deliveryMode === "offline" ? "" : "Select Offline mode to filter by branch"}
        >
          <option value="">All branches</option>
          {branches.map((branch) => (
            <option key={branch._id} value={branch._id}>
              {branch.branchName}
            </option>
          ))}
        </select>
        <ExportMenu
          onExportAll={exportAll}
          onExportSelected={() => exportSelected(selectedRows)}
          totalCount={data?.total || 0}
          selectedCount={selectedRows.length}
          exporting={exporting}
        />
      </div>

      {isLoading ? (
        <TableSkeleton />
      ) : isError ? (
        <ErrorBox message={error?.message} onRetry={refetch} />
      ) : rows.length === 0 ? (
        <EmptyBox text={away ? "Nothing here yet — nobody is away." : "Nothing here yet — nobody is overdue."} />
      ) : (
        <>
          <DataTable
            key={view}
            data={rows}
            columns={away ? awayColumns : columns}
            itemsPerPage={rows.length}
            onSelectionChange={setSelectedIds}
            totalCount={data.total}
            rangeOffset={(data.page - 1) * data.limit}
          />
          {data.pages > 1 && (
            <Pagination currentPage={data.page} totalPages={data.pages} onPageChange={setPage} />
          )}
        </>
      )}

      <RecordCashModal
        open={Boolean(cashRow)}
        due={cashRow}
        onClose={() => setCashRow(null)}
        onRecorded={() => refetch()}
      />
    </div>
  );
};

export default DuesTab;
