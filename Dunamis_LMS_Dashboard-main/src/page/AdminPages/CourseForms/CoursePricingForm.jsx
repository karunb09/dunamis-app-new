import React, { useEffect, useMemo, useState } from "react";
import Swal from "sweetalert2";
import { FiPlus, FiTrash2, FiX } from "react-icons/fi";
import Field from "./Field";
import Switch from "./Switch";
import { inputClass } from "./formStyles";

// Fixed-duration plans the learner can choose from.
const TENURE_OPTIONS = [1, 3, 6, 12];
const DEFAULT_PRIMARY_MONTHS = 6;
const DEFAULT_DISCOUNT = "10";

const SESSION_ROWS = [
    {
        type: "standard",
        label: "Group",
        helper: "Standard classes, up to 4 learners",
    },
    {
        type: "premium",
        label: "Individual",
        helper: "Premium one-on-one classes",
    },
];

const toNumber = (value) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
};

const toCurrency = (value) =>
    `₹${Math.round(toNumber(value)).toLocaleString("en-IN")}`;

const normalizeDiscount = (value) =>
    value === "" || value === null || value === undefined
        ? DEFAULT_DISCOUNT
        : String(value);

// total payable for the whole tenure after discount
const planFullPayment = (plan = {}) => {
    const gross = toNumber(plan.monthlyFee) * toNumber(plan.months);
    const discountAmount = Math.round((gross * toNumber(plan.discount)) / 100);
    return Math.max(gross - discountAmount, 0);
};

// Build the three tenure plan rows for a session from either the new
// tenurePlans array or (for legacy courses) the single duration fields.
const buildPlans = (session = {}) => {
    const incoming = Array.isArray(session.tenurePlans) ? session.tenurePlans : [];
    const legacyDuration = Number(session.totalInstallments ?? session.installments);

    return TENURE_OPTIONS.map((months) => {
        const match = incoming.find((p) => Number(p.months) === months);
        if (match) {
            return {
                months,
                enabled: true,
                monthlyFee: match.monthlyFee != null ? String(match.monthlyFee || "") : "",
                discount: normalizeDiscount(match.discount),
            };
        }

        // Legacy fallback: seed the matching tenure from the old single-duration fields.
        if (
            incoming.length === 0 &&
            legacyDuration === months &&
            toNumber(session.monthlyFee) > 0
        ) {
            return {
                months,
                enabled: true,
                monthlyFee: session.monthlyFee,
                discount: normalizeDiscount(session.discount),
            };
        }

        return { months, enabled: false, monthlyFee: "", discount: DEFAULT_DISCOUNT };
    });
};

const activePlans = (plans = []) =>
    plans.filter((plan) => plan.enabled && toNumber(plan.monthlyFee) > 0);

let offerUidSeq = 0;
const nextOfferUid = () => `offer-${Date.now()}-${(offerUidSeq += 1)}`;

// Custom offer rows stay as raw strings all the way through the state
// round-trip — coercing here would rewrite what the admin is mid-way through
// typing (a trailing "." or a leading "0"). AddCoursePage converts on save.
const buildCustomPlans = (session = {}) => {
    const incoming = Array.isArray(session.customPlans) ? session.customPlans : [];
    return incoming.map((plan = {}) => ({
        uid: plan.uid || plan._id || nextOfferUid(),
        ...(plan._id ? { _id: plan._id } : {}),
        name: plan.name ?? "",
        description: plan.description ?? "",
        fullPayment: plan.fullPayment != null ? String(plan.fullPayment) : "",
        originalPrice: plan.originalPrice != null ? String(plan.originalPrice) : "",
        durationMonths:
            plan.durationMonths != null ? String(plan.durationMonths) : "",
        perks: Array.isArray(plan.perks) ? plan.perks : [],
        perkDraft: plan.perkDraft ?? "",
        isActive: plan.isActive ?? true,
    }));
};

const activeOffers = (offers = []) =>
    offers.filter((offer) => offer.isActive && toNumber(offer.fullPayment) > 0);

const primaryPlan = (plans = []) => {
    const active = activePlans(plans);
    return (
        active.find((plan) => plan.months === DEFAULT_PRIMARY_MONTHS) ||
        active[0] ||
        null
    );
};

// Convert the UI session (with `plans`) into the persisted shape: the new
// `tenurePlans` array plus the legacy top-level fields derived from the primary
// plan, so older consumers and validation keep working.
const toPersistedSession = (session) => {
    const plans = session.plans || buildPlans(session);
    const active = activePlans(plans);
    const primary = primaryPlan(plans);

    return {
        ...session,
        plans,
        customPlans: session.customPlans || buildCustomPlans(session),
        enabled: Boolean(session.enabled),
        monthlyFee: primary ? primary.monthlyFee : "",
        discount: primary ? primary.discount : DEFAULT_DISCOUNT,
        totalInstallments: primary ? primary.months : DEFAULT_PRIMARY_MONTHS,
        installments: primary ? primary.months : DEFAULT_PRIMARY_MONTHS,
        fullPayment: primary ? planFullPayment(primary) : "",
        tenurePlans: plans
            .filter((plan) => plan.enabled)
            .map((plan) => ({
                months: plan.months,
                monthlyFee: toNumber(plan.monthlyFee),
                discount: toNumber(plan.discount),
                fullPayment: planFullPayment(plan),
                isActive: toNumber(plan.monthlyFee) > 0,
            })),
    };
};

const normalizeSession = (session = {}) =>
    toPersistedSession({
        ...session,
        enabled: Boolean(session.enabled),
        plans: buildPlans(session),
        customPlans: buildCustomPlans(session),
    });

const normalizePricing = (pricing) => ({
    standard: normalizeSession(pricing?.standard),
    premium: normalizeSession(pricing?.premium),
});

const count = (number, word) => `${number} ${word}${number === 1 ? "" : "s"}`;

const AffixInput = ({ prefix, suffix, ...props }) => (
    <div className="relative">
        {prefix && (
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-400">
                {prefix}
            </span>
        )}
        <input
            type="number"
            inputMode="numeric"
            step="1"
            className={`${inputClass} font-semibold ${prefix ? "pl-8" : ""} ${suffix ? "pr-8" : ""}`}
            {...props}
        />
        {suffix && (
            <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-400">
                {suffix}
            </span>
        )}
    </div>
);

const Offer = ({ offer, onChange, onDelete, onPerkAdd, onPerkRemove }) => (
    <div
        className={`mt-3 space-y-3 rounded-2xl border p-3 sm:p-4 ${
            offer.isActive ? "border-orange-200 bg-orange-50/40" : "border-slate-200 bg-slate-50"
        }`}
    >
        <div className="-mt-1 mb-1 flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-sm text-slate-600">
                <Switch
                    checked={offer.isActive}
                    onChange={() => onChange("isActive", !offer.isActive)}
                    label="Show this offer to students"
                />
                {offer.isActive ? "Shown to students" : "Hidden from students"}
            </span>
            <button
                type="button"
                onClick={onDelete}
                aria-label={offer.name ? `Delete ${offer.name}` : "Delete offer"}
                className="flex h-11 w-11 items-center justify-center rounded-2xl text-rose-600 transition hover:bg-rose-50"
            >
                <FiTrash2 size={16} />
            </button>
        </div>

        <Field id={`${offer.uid}-name`} label="Offer name" required>
            <input
                id={`${offer.uid}-name`}
                type="text"
                value={offer.name}
                onChange={(event) => onChange("name", event.target.value)}
                className={`${inputClass} font-semibold`}
            />
        </Field>

        <Field id={`${offer.uid}-description`} label="Short description">
            <input
                id={`${offer.uid}-description`}
                type="text"
                value={offer.description}
                placeholder="Optional"
                onChange={(event) => onChange("description", event.target.value)}
                className={inputClass}
            />
        </Field>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Field id={`${offer.uid}-price`} label="Price" required>
                <AffixInput
                    id={`${offer.uid}-price`}
                    prefix="₹"
                    min="1"
                    value={offer.fullPayment}
                    onChange={(event) => onChange("fullPayment", event.target.value)}
                />
            </Field>
            <Field id={`${offer.uid}-original`} label="Old price">
                <AffixInput
                    id={`${offer.uid}-original`}
                    prefix="₹"
                    min="0"
                    value={offer.originalPrice}
                    onChange={(event) => onChange("originalPrice", event.target.value)}
                />
            </Field>
            <Field id={`${offer.uid}-months`} label="Access months" className="max-sm:col-span-2">
                <AffixInput
                    id={`${offer.uid}-months`}
                    min="1"
                    value={offer.durationMonths}
                    onChange={(event) => onChange("durationMonths", event.target.value)}
                />
            </Field>
        </div>

        <Field id={`${offer.uid}-perk`} label="Perks">
            <div className="flex gap-2">
                <input
                    id={`${offer.uid}-perk`}
                    type="text"
                    value={offer.perkDraft}
                    placeholder="e.g. Instrument included"
                    onChange={(event) => onChange("perkDraft", event.target.value)}
                    onKeyDown={(event) => {
                        if (event.key !== "Enter") return;
                        event.preventDefault();
                        onPerkAdd();
                    }}
                    className={`${inputClass} min-w-0 flex-1`}
                />
                <button
                    type="button"
                    onClick={onPerkAdd}
                    className="shrink-0 rounded-2xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                    Add
                </button>
            </div>
            {offer.perks.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                    {offer.perks.map((perk) => (
                        <button
                            key={perk}
                            type="button"
                            onClick={() => onPerkRemove(perk)}
                            aria-label={`Remove ${perk}`}
                            className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-orange-300 bg-orange-50 px-3 text-left text-xs font-medium text-orange-700 transition hover:bg-orange-100"
                        >
                            {perk} <FiX size={12} className="shrink-0" />
                        </button>
                    ))}
                </div>
            )}
        </Field>
    </div>
);

const PricingForm = ({ pricing: propPricing, setPricing }) => {
    const [sessions, setSessions] = useState(() => normalizePricing(propPricing));

    useEffect(() => {
        setSessions(normalizePricing(propPricing));
    }, [propPricing]);

    const summary = useMemo(() => {
        const enabledRows = SESSION_ROWS.filter(
            (row) => sessions[row.type]?.enabled
        );
        const totalPlans = enabledRows.reduce(
            (count, row) => count + activePlans(sessions[row.type]?.plans).length,
            0
        );
        const totalOffers = enabledRows.reduce(
            (count, row) => count + activeOffers(sessions[row.type]?.customPlans).length,
            0
        );
        return { enabledCount: enabledRows.length, totalPlans, totalOffers };
    }, [sessions]);

    const commitSessions = (nextSessions) => {
        setSessions(nextSessions);
        setPricing(nextSessions);
    };

    const handleToggleSession = (type) => {
        const current = sessions[type];
        commitSessions({
            ...sessions,
            [type]: toPersistedSession({ ...current, enabled: !current.enabled }),
        });
    };

    const handlePlanToggle = (type, months) => {
        const current = sessions[type];
        const plans = current.plans.map((plan) =>
            plan.months === months ? { ...plan, enabled: !plan.enabled } : plan
        );
        commitSessions({
            ...sessions,
            [type]: toPersistedSession({ ...current, plans }),
        });
    };

    const handlePlanChange = (type, months, field, value) => {
        const current = sessions[type];
        const plans = current.plans.map((plan) =>
            plan.months === months ? { ...plan, [field]: value } : plan
        );
        commitSessions({
            ...sessions,
            [type]: toPersistedSession({ ...current, plans }),
        });
    };

    const commitOffers = (type, customPlans) => {
        commitSessions({
            ...sessions,
            [type]: toPersistedSession({ ...sessions[type], customPlans }),
        });
    };

    const handleOfferAdd = (type) => {
        commitOffers(type, [
            ...sessions[type].customPlans,
            {
                uid: nextOfferUid(),
                name: "",
                description: "",
                fullPayment: "",
                originalPrice: "",
                durationMonths: "",
                perks: [],
                perkDraft: "",
                isActive: true,
            },
        ]);
    };

    const handleOfferChange = (type, uid, field, value) => {
        commitOffers(
            type,
            sessions[type].customPlans.map((offer) =>
                offer.uid === uid ? { ...offer, [field]: value } : offer
            )
        );
    };

    const handleOfferDelete = async (type, uid) => {
        const offer = sessions[type].customPlans.find((item) => item.uid === uid);
        const result = await Swal.fire({
            title: "Delete this offer?",
            text: offer?.name
                ? `"${offer.name}" will be removed when you save the course. Students who already bought it keep their record.`
                : "This offer will be removed when you save the course.",
            icon: "warning",
            showCancelButton: true,
            confirmButtonColor: "#FF6B35",
            cancelButtonColor: "#64748b",
            confirmButtonText: "Delete offer",
        });
        if (!result.isConfirmed) return;
        commitOffers(
            type,
            sessions[type].customPlans.filter((item) => item.uid !== uid)
        );
    };

    const handlePerkAdd = (type, uid) => {
        const offer = sessions[type].customPlans.find((item) => item.uid === uid);
        const perk = String(offer?.perkDraft || "").trim();
        if (!perk || offer.perks.includes(perk)) return;
        commitOffers(
            type,
            sessions[type].customPlans.map((item) =>
                item.uid === uid
                    ? { ...item, perks: [...item.perks, perk], perkDraft: "" }
                    : item
            )
        );
    };

    const handlePerkRemove = (type, uid, perk) => {
        commitOffers(
            type,
            sessions[type].customPlans.map((item) =>
                item.uid === uid
                    ? { ...item, perks: item.perks.filter((p) => p !== perk) }
                    : item
            )
        );
    };

    return (
        <div className="space-y-4">
            <div>
                <p className="text-sm text-slate-600">
                    Plan total = monthly fee × months, minus the discount. The 6-month plan is the headline price.
                </p>
                <p className="mt-1 text-xs font-semibold text-orange-600">
                    {[
                        count(summary.enabledCount, "class type"),
                        count(summary.totalPlans, "plan"),
                        count(summary.totalOffers, "offer"),
                    ].join(" · ")}
                </p>
            </div>

            <div className="grid items-start gap-3 sm:gap-4 xl:grid-cols-2">
                {SESSION_ROWS.map((row) => {
                    const session = sessions[row.type];
                    const isEnabled = Boolean(session.enabled);

                    return (
                        <article
                            key={row.type}
                            className={`rounded-2xl border transition sm:rounded-3xl ${
                                isEnabled ? "border-orange-200" : "border-slate-200 bg-slate-50"
                            }`}
                        >
                            <div className="flex items-center justify-between gap-3 px-3.5 py-2 sm:px-5 sm:py-3">
                                <div className="min-w-0">
                                    <h3 className="font-semibold text-slate-950 sm:text-lg">{row.label}</h3>
                                    <p className="text-xs text-slate-500 sm:text-sm">{row.helper}</p>
                                </div>
                                <Switch
                                    checked={isEnabled}
                                    onChange={() => handleToggleSession(row.type)}
                                    label={`Offer ${row.label.toLowerCase()} classes`}
                                />
                            </div>

                            {isEnabled && (
                                <>
                                    <ul className="divide-y divide-slate-100 border-t border-slate-100 px-3.5 sm:px-5">
                                        {session.plans.map((plan) => {
                                            const fullPayment = planFullPayment(plan);
                                            const gross = toNumber(plan.monthlyFee) * plan.months;
                                            const fieldId = `${row.type}-${plan.months}`;

                                            return (
                                                <li key={plan.months} className="py-1">
                                                    <div className="flex items-center justify-between gap-3">
                                                        <p className="text-sm font-semibold text-slate-900">
                                                            {count(plan.months, "month")}
                                                        </p>
                                                        <div className="flex items-center gap-2">
                                                            {plan.enabled && fullPayment > 0 && (
                                                                <p className="text-right text-sm font-semibold text-slate-950">
                                                                    {gross > fullPayment && (
                                                                        <span className="mr-1.5 text-xs font-normal text-slate-400 line-through">
                                                                            {toCurrency(gross)}
                                                                        </span>
                                                                    )}
                                                                    {toCurrency(fullPayment)}
                                                                </p>
                                                            )}
                                                            <Switch
                                                                checked={plan.enabled}
                                                                onChange={() => handlePlanToggle(row.type, plan.months)}
                                                                label={`Offer the ${plan.months}-month plan`}
                                                            />
                                                        </div>
                                                    </div>

                                                    {plan.enabled && (
                                                        <div className="grid grid-cols-2 gap-3 pb-3">
                                                            <Field id={`${fieldId}-fee`} label="Monthly fee" required>
                                                                <AffixInput
                                                                    id={`${fieldId}-fee`}
                                                                    prefix="₹"
                                                                    min="1"
                                                                    required
                                                                    value={plan.monthlyFee}
                                                                    onChange={(event) =>
                                                                        handlePlanChange(row.type, plan.months, "monthlyFee", event.target.value)
                                                                    }
                                                                />
                                                            </Field>
                                                            <Field id={`${fieldId}-discount`} label="Discount">
                                                                <AffixInput
                                                                    id={`${fieldId}-discount`}
                                                                    suffix="%"
                                                                    min="0"
                                                                    max="100"
                                                                    value={plan.discount}
                                                                    onChange={(event) =>
                                                                        handlePlanChange(row.type, plan.months, "discount", event.target.value)
                                                                    }
                                                                />
                                                            </Field>
                                                        </div>
                                                    )}
                                                </li>
                                            );
                                        })}
                                    </ul>

                                    <div className="border-t border-slate-100 p-3.5 sm:p-5">
                                        <div className="flex items-center justify-between gap-3">
                                            <div className="min-w-0">
                                                <h4 className="text-sm font-semibold text-slate-900">Special offers</h4>
                                                <p className="text-xs text-slate-500">
                                                    Paid in full, e.g. “Buy 3 months, get 1 free”
                                                </p>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => handleOfferAdd(row.type)}
                                                className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-2xl border border-orange-300 bg-orange-50 px-3.5 text-sm font-semibold text-orange-700 transition hover:bg-orange-100 active:scale-[0.97]"
                                            >
                                                <FiPlus size={16} /> Add offer
                                            </button>
                                        </div>

                                        {session.customPlans.map((offer) => (
                                            <Offer
                                                key={offer.uid}
                                                offer={offer}
                                                onChange={(field, value) => handleOfferChange(row.type, offer.uid, field, value)}
                                                onDelete={() => handleOfferDelete(row.type, offer.uid)}
                                                onPerkAdd={() => handlePerkAdd(row.type, offer.uid)}
                                                onPerkRemove={(perk) => handlePerkRemove(row.type, offer.uid, perk)}
                                            />
                                        ))}
                                    </div>
                                </>
                            )}
                        </article>
                    );
                })}
            </div>
        </div>
    );
};

export default PricingForm;
