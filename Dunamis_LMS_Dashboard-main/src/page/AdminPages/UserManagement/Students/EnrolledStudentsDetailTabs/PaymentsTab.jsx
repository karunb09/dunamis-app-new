import { useState, useMemo } from "react";
import { installmentSummary } from "../../../../../utils/installmentLabel";
import { FiClock } from "react-icons/fi";
import DataTable from "../../../../../components/Table";
import ListToolbar from "../../../../../components/filters/ListToolbar";
import RecordCashModal from "../../../Financials/RecordCashModal";
import TransactionTimeline from "../../../Financials/TransactionTimeline";
import { getPendingInstallments } from "../../../../../utils/feeStatus";
import Swal from "sweetalert2";
import { toast } from "react-hot-toast";
import { extendDueDate } from "../../../../../api/studentLifecycleApi";

const SORT_OPTIONS = [
    { value: "dateDesc", label: "Date (Newest First)" },
    { value: "dateAsc", label: "Date (Oldest First)" },
    { value: "amountDesc", label: "Amount (High to Low)" },
    { value: "amountAsc", label: "Amount (Low to High)" },
];

const STATUS_OPTIONS = ["Paid", "Pending", "Failed"];
const PAYMENT_TYPE_OPTIONS = ["Full Payment", "Installment"];
const FILTER_FIELDS = [
    { key: "status", label: "Fee status", options: STATUS_OPTIONS },
    { key: "paymentType", label: "Payment type", options: PAYMENT_TYPE_OPTIONS },
];

const formatInr = (value) => `₹${Number(value || 0).toLocaleString("en-IN")}`;

const PaymentsTab = ({ student, onRefresh }) => {
    const [searchTerm, setSearchTerm] = useState("");
    const [sortOption, setSortOption] = useState("dateDesc");
    const [filters, setFilters] = useState({ status: "", paymentType: "" });
    const [cashDue, setCashDue] = useState(null);
    const [extendingId, setExtendingId] = useState(null);
    const [timelineId, setTimelineId] = useState(null);

    const studentName = `${student?.userId?.name?.firstName || ""} ${student?.userId?.name?.lastName || ""}`.trim();

    // Everything this student still owes — the source for cash recording.
    const pendingInstallments = useMemo(() => getPendingInstallments(student), [student]);

    // Compensation for missed classes — pushes one installment's due date out.
    // Never pulls it earlier; the server refuses that.
    const handleExtendDueDate = async (due) => {
        const { isConfirmed, value } = await Swal.fire({
            title: "Extend this due date",
            html: `<p class="text-sm text-slate-600">${due.course?.name || "Course"} · currently due ${new Date(
                due.dueDate
            ).toLocaleDateString("en-IN")}</p>`,
            input: "number",
            inputLabel: "Days to extend by",
            inputValue: 7,
            inputAttributes: { min: 1, max: 365 },
            showCancelButton: true,
            confirmButtonText: "Extend",
            confirmButtonColor: "#FF6B35",
            inputValidator: (v) => (Number(v) > 0 ? undefined : "Enter at least 1 day"),
        });
        if (!isConfirmed) return;

        const { value: reason } = await Swal.fire({
            title: "Why?",
            input: "text",
            inputPlaceholder: "e.g. instructor was unwell for two weeks",
            showCancelButton: true,
            confirmButtonColor: "#FF6B35",
        });

        setExtendingId(due.payment?._id);
        try {
            const result = await extendDueDate({
                studentId: student?._id,
                paymentId: due.payment?._id,
                days: Number(value),
                reason: (reason || "").trim() || undefined,
            });
            toast.success(result.message);
            onRefresh?.();
        } catch (err) {
            toast.error(err.message);
        } finally {
            setExtendingId(null);
        }
    };

    // Transform payments data from API response
    const transformedPayments = (student?.payments || []).map((payment) => {
        // Format date
        const paidDate = payment.paidAt
            ? new Date(payment.paidAt).toLocaleString('en-US', {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
                hour: 'numeric',
                minute: '2-digit',
                hour12: true
            })
            : "-";

        // courseId is already populated in your API response!
        const courseName = payment.courseId?.name && payment.courseId?.code
            ? `${payment.courseId.name} (${payment.courseId.code})`
            : "Unknown Course";

        const discountAmount = Number(payment.transactionRef?.discountAmount || 0);
        const referralCode = payment.transactionRef?.referralCode || null;

        return {
            _id: payment._id,
            // PaymentTransaction id — opens the full lifecycle trail.
            transactionRef: payment.transactionRef?._id || payment.transactionRef || null,
            course: courseName,
            sessionType: payment.sessionType || "-",
            amount: `₹${payment.amount?.toLocaleString('en-IN') || 0}`,
            amountRaw: payment.amount || 0,
            discount: discountAmount > 0
                ? `₹${discountAmount.toLocaleString('en-IN')}${referralCode ? ` (${referralCode})` : ""}`
                : "-",
            dateTime: paidDate,
            dateRaw: payment.paidAt ? new Date(payment.paidAt) : new Date(0),
            paymentType: payment.paymentType || "Full Payment",
            paymentMode: payment.paymentMode || "Online",
            transactionId:
                payment.transactionId ||
                payment.cashfreePaymentId ||
                payment.cashfreeOrderId ||
                payment.razorpayPaymentId ||
                payment.razorpayOrderId ||
                "-",
            status: payment.feeStatus || "Paid",
            // Guard on the payment type, not installmentNo — a Full payment
            // carries installmentNo 1, and would otherwise fall through to the
            // running-course period label and read as a month.
            installmentInfo:
                payment.paymentType === "Installment" ? installmentSummary(payment) : "-",
            // Why the schedule moved (a break, a pause, an extension) or why the
            // balance was closed without payment.
            note: [
                ...(payment.dueDateAdjustments || []).map((adjustment) => adjustment.reason),
                payment.writtenOffAt ? `Written off: ${payment.writtenOffReason || "no reason given"}` : null,
            ]
                .filter(Boolean)
                .join(" · "),
        };
    });

    // Apply filters
    let filteredPayments = transformedPayments.filter((p) => {
        const matchesSearch =
            p.course?.toLowerCase().includes(searchTerm.toLowerCase()) ||
            p.sessionType?.toLowerCase().includes(searchTerm.toLowerCase()) ||
            p.transactionId?.toLowerCase().includes(searchTerm.toLowerCase()) ||
            p.paymentType?.toLowerCase().includes(searchTerm.toLowerCase());

        const matchesStatus = !filters.status || p.status === filters.status;
        const matchesPaymentType = !filters.paymentType || p.paymentType === filters.paymentType;

        return matchesSearch && matchesStatus && matchesPaymentType;
    });

    // Apply sorting
    filteredPayments = [...filteredPayments].sort((a, b) => {
        switch (sortOption) {
            case "dateDesc":
                return b.dateRaw - a.dateRaw;
            case "dateAsc":
                return a.dateRaw - b.dateRaw;
            case "amountDesc":
                return b.amountRaw - a.amountRaw;
            case "amountAsc":
                return a.amountRaw - b.amountRaw;
            default:
                return 0;
        }
    });

    const paymentColumns = [
        { Header: "Course", accessor: "course" },
        { Header: "Session Type", accessor: "sessionType" },
        { Header: "Amount", accessor: "amount" },
        { Header: "Discount", accessor: "discount" },
        { Header: "Time & Date", accessor: "dateTime" },
        { Header: "Payment Type", accessor: "paymentType" },
        {
            Header: "Installment",
            accessor: "installmentInfo",
            render: (value, row) => (
                <div className="min-w-0">
                    <span>{value}</span>
                    {row.note && (
                        <p className="mt-0.5 max-w-xs text-[11px] leading-4 text-orange-700">{row.note}</p>
                    )}
                </div>
            ),
        },
        { Header: "Payment Mode", accessor: "paymentMode" },
        { Header: "Transaction ID", accessor: "transactionId" },
        {
            Header: "Fee Status",
            accessor: "status",
            render: (value) => (
                <span className={`flex items-center gap-1 text-sm font-medium ${value === "Paid" ? "text-green-600" : "text-yellow-500"
                    }`}>
                    <span className={`w-2 h-2 rounded-full ${value === "Paid" ? "bg-green-500" : "bg-yellow-400"
                        }`}></span>
                    {value}
                </span>
            ),
        },
        {
            Header: "",
            accessor: "transactionRef",
            render: (value) =>
                value ? (
                    <button
                        type="button"
                        onClick={() => setTimelineId(value)}
                        title="View audit trail"
                        className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
                    >
                        <FiClock /> Trail
                    </button>
                ) : (
                    <span className="text-xs text-slate-400">—</span>
                ),
        },
    ];

    const exportPaymentsToCSV = () => {
        if (!filteredPayments?.length) {
            alert("No payments to export.");
            return;
        }

        const studentName = `${student?.userId?.name?.firstName || ''} ${student?.userId?.name?.lastName || ''}`.trim();

        const headers = [
            "Course",
            "Session Type",
            "Amount",
            "Discount",
            "Time & Date",
            "Payment Type",
            "Installment",
            "Payment Mode",
            "Transaction ID",
            "Status"
        ];

        const rows = filteredPayments.map((p) => [
            p.course,
            p.sessionType,
            p.amount,
            p.discount,
            p.dateTime,
            p.paymentType,
            p.installmentInfo,
            p.paymentMode,
            p.transactionId,
            p.status
        ]);

        const csvContent = [
            headers.join(","),
            ...rows.map((r) => r.map((v) => `"${v}"`).join(","))
        ].join("\n");

        const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.setAttribute("download", `invoice-${studentName || 'student'}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    return (
        <div className="space-y-4">
            {pendingInstallments.length > 0 && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
                    <div className="mb-3 flex items-center justify-between gap-3">
                        <h3 className="text-sm font-semibold text-amber-900">
                            Outstanding fees ({pendingInstallments.length})
                        </h3>
                        <p className="text-xs text-amber-700">
                            Total {formatInr(pendingInstallments.reduce((sum, d) => sum + Number(d.amountDue || 0), 0))}
                        </p>
                    </div>
                    <div className="space-y-2">
                        {pendingInstallments.map((due) => (
                            <div
                                key={`${due.courseId}-${due.slotId}-${due.installmentNo}`}
                                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-3"
                            >
                                <div className="min-w-0">
                                    <p className="text-sm font-medium text-slate-800">
                                        {due.course?.name || "Course"}
                                    </p>
                                    <p className="text-xs text-slate-500">
                                        {installmentSummary({ ...due, installmentNo: due.installmentNo + 1 })} ·{" "}
                                        {due.isOverdue ? (
                                            <span className="font-medium text-rose-600">
                                                overdue since {new Date(due.dueDate).toLocaleDateString("en-IN")}
                                            </span>
                                        ) : (
                                            `due ${new Date(due.dueDate).toLocaleDateString("en-IN")}`
                                        )}
                                    </p>
                                </div>
                                <div className="flex items-center gap-3">
                                    <p className="text-sm font-semibold text-slate-900">
                                        {formatInr(due.amountDue)}
                                    </p>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setCashDue({
                                                ...due,
                                                studentId: student?._id,
                                                student: {
                                                    name: studentName,
                                                    email: student?.userId?.email,
                                                },
                                            })
                                        }
                                        className="rounded-2xl bg-[#FF6B35] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#fd5a1f]"
                                    >
                                        Record cash
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleExtendDueDate(due)}
                                        disabled={extendingId === due.payment?._id}
                                        className="rounded-2xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 transition hover:border-orange-200 hover:text-orange-600 disabled:opacity-50"
                                    >
                                        Extend due date
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            <div>
                <ListToolbar
                    nouns={["payment", "payments"]}
                    count={filteredPayments.length}
                    search={searchTerm}
                    onSearchChange={setSearchTerm}
                    sortOptions={SORT_OPTIONS}
                    sort={sortOption}
                    onSortChange={setSortOption}
                    fields={FILTER_FIELDS}
                    filters={filters}
                    onFiltersChange={(changed) => setFilters((prev) => ({ ...prev, ...changed }))}
                />
            </div>

            <div className="border rounded-2xl p-4 bg-white shadow-xs">
                <div className="flex justify-between items-center mb-4">
                    <h3 className="text-sm font-medium">
                        Payment History ({filteredPayments.length} {filteredPayments.length === 1 ? 'payment' : 'payments'})
                    </h3>
                    <button
                        className="text-xs px-3 py-1 rounded-full border bg-gray-50 hover:bg-gray-100"
                        onClick={exportPaymentsToCSV}
                    >
                        Export as CSV
                    </button>
                </div>
                <DataTable columns={paymentColumns} data={filteredPayments || []} selectable={false} />
            </div>

            <RecordCashModal
                open={Boolean(cashDue)}
                due={cashDue}
                onClose={() => setCashDue(null)}
                onRecorded={() => onRefresh?.()}
            />

            <TransactionTimeline
                open={Boolean(timelineId)}
                transactionId={timelineId}
                onClose={() => setTimelineId(null)}
            />
        </div>
    );
};

export default PaymentsTab;
