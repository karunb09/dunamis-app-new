import React, { useState } from "react";
import { useDispatch } from "react-redux";
import dayjs from "dayjs";
import toast from "react-hot-toast";
import { FiCalendar, FiCopy, FiExternalLink, FiSlash } from "react-icons/fi";
import { updateBookingStatus } from "../../../../redux/DemoBooking/DemoBookingSlice";
import { panelButton } from "../../../../components/ContactButtons";
import PersonPanel from "../../../../components/PersonPanel";
import ChipGroup from "../../../../components/filters/ChipGroup";
import Field from "../../CourseForms/Field";
import { inputClass } from "../../CourseForms/formStyles";
import {
    DEMO_STATUS_OPTIONS,
    ENROLLMENT_STATUS_OPTIONS,
    FOLLOW_UP_OPTIONS,
    courseOf,
    demoDate,
    demoTime,
    instructorOf,
    isValidLink,
    learnerOf,
    modeOf,
} from "./demoBooking";

// One demo booking: who, when, and everything the team updates after the demo.
// Edits stay in `changes` until Save, so one tap can't mark someone enrolled or email a link.
const DemoBookingPanel = ({ booking, open, onClose, onReschedule, onCancelDemo }) => {
    const dispatch = useDispatch();
    const [edits, setEdits] = useState({});
    const [saving, setSaving] = useState(false);

    const valueOf = (key) => edits[key] ?? booking[key] ?? "";
    const set = (key) => (value) => setEdits((prev) => ({ ...prev, [key]: value }));
    const mode = modeOf(booking);
    const branch = booking.slotId?.branchId?.branchName;
    const cancelled = booking.demoStatus === "Cancelled";
    const savedLink = booking.meetingLink || "";

    // A status picked just before cancelling must not bring the demo back.
    const changes = Object.fromEntries(
        Object.entries(edits)
            .map(([key, value]) => [key, value.trim()])
            .filter(([key, value]) => value !== (booking[key] ?? "") && !(cancelled && key === "demoStatus"))
    );

    const save = async () => {
        if (!isValidLink(changes.meetingLink)) {
            toast.error("Enter a valid https:// link");
            return;
        }
        setSaving(true);
        try {
            await dispatch(updateBookingStatus({ id: booking._id, updatedData: changes })).unwrap();
            toast.success("Demo updated");
            onClose();
        } catch (err) {
            toast.error(typeof err === "string" ? err : err?.message || "Could not save this demo");
        } finally {
            setSaving(false);
        }
    };

    const copyLink = () => {
        navigator.clipboard.writeText(savedLink)
            .then(() => toast.success("Link copied"))
            .catch(() => toast.error("Could not copy the link"));
    };

    return (
        <PersonPanel
            open={open}
            onClose={onClose}
            person={learnerOf(booking)}
            subtitle={courseOf(booking)?.name || "No course"}
            facts={[
                { label: "Demo", value: [demoDate(booking, { weekday: "short" }), demoTime(booking)].filter(Boolean).join(" · ") },
                { label: "Instructor", value: instructorOf(booking) },
                { label: "Mode", value: [mode, branch].filter(Boolean).join(" · "), className: "capitalize" },
                { label: "Applied on", value: booking.createdAt && dayjs(booking.createdAt).format("D MMM YYYY") },
            ]}
            dirty={Object.keys(changes).length > 0}
            saving={saving}
            onSave={save}
        >
            {cancelled ? (
                <p className="rounded-2xl bg-slate-50 px-3.5 py-3 text-sm text-slate-600">
                    Cancelled{booking.cancelledAt ? ` on ${dayjs(booking.cancelledAt).format("D MMM YYYY")}` : ""}.
                    {booking.cancelReason ? ` Reason: ${booking.cancelReason}` : ""}
                </p>
            ) : (
                <div className="flex gap-2.5">
                    <button type="button" onClick={onReschedule} className={panelButton}>
                        <FiCalendar size={15} /> Reschedule
                    </button>
                    <button
                        type="button"
                        onClick={onCancelDemo}
                        className="inline-flex h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-2xl border border-rose-200 bg-white px-3 text-sm font-semibold text-rose-600 transition hover:bg-rose-50"
                    >
                        <FiSlash size={15} /> Cancel demo
                    </button>
                </div>
            )}

            <div>
                <p className="mb-1.5 text-sm font-semibold text-slate-900">Instructor feedback</p>
                <p className={`whitespace-pre-line rounded-2xl bg-[#fbf8f4] px-3.5 py-3 text-sm ${booking.teacherFeedback ? "text-slate-700" : "text-slate-500"}`}>
                    {booking.teacherFeedback || "No feedback yet."}
                </p>
            </div>

            {!cancelled && (
                <ChipGroup required label="Demo status" options={DEMO_STATUS_OPTIONS} value={valueOf("demoStatus")} onChange={set("demoStatus")} />
            )}
            <ChipGroup required label="Enrollment" options={ENROLLMENT_STATUS_OPTIONS} value={valueOf("enrollmentStatus")} onChange={set("enrollmentStatus")} />
            <ChipGroup required label="Follow-up" options={FOLLOW_UP_OPTIONS} value={valueOf("followUp")} onChange={set("followUp")} />

            <Field id="demo-response" label="Response">
                <textarea
                    id="demo-response"
                    rows={3}
                    value={valueOf("response")}
                    onChange={(e) => set("response")(e.target.value)}
                    placeholder="What did the learner say?"
                    className={inputClass}
                />
            </Field>

            {(mode !== "offline" || savedLink) && (
                <Field id="demo-link" label="Class link" hint="The learner gets an email when you save a new link.">
                    <input
                        id="demo-link"
                        type="url"
                        value={valueOf("meetingLink")}
                        onChange={(e) => set("meetingLink")(e.target.value)}
                        placeholder="https://meet.google.com/…"
                        className={inputClass}
                    />
                    {savedLink && (
                        <div className="mt-2.5 flex gap-2.5">
                            <a href={savedLink} target="_blank" rel="noreferrer" className={panelButton}>
                                <FiExternalLink size={15} /> Join
                            </a>
                            <button type="button" onClick={copyLink} className={panelButton}>
                                <FiCopy size={15} /> Copy link
                            </button>
                        </div>
                    )}
                </Field>
            )}
        </PersonPanel>
    );
};

export default DemoBookingPanel;
