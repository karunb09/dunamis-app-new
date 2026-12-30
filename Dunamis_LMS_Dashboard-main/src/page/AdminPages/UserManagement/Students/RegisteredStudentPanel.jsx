import React, { useState } from "react";
import dayjs from "dayjs";
import toast from "react-hot-toast";
import { FiLock } from "react-icons/fi";
import PersonPanel from "../../../../components/PersonPanel";
import ChipGroup from "../../../../components/filters/ChipGroup";
import { useUpdateStudent } from "../../../../hooks/useStudents";
import { formatLastLogin } from "../../../../utils/lastLogin";
import Field from "../../CourseForms/Field";
import { inputClass } from "../../CourseForms/formStyles";

const RegisteredStudentPanel = ({ student, followUpFields, followUpOptions, open, onClose }) => {
    const update = useUpdateStudent();
    const [edits, setEdits] = useState({});

    const saved = { ...student.followUps, response: student.response };
    const set = (key) => (value) => setEdits((prev) => ({ ...prev, [key]: value }));
    const changes = Object.fromEntries(
        Object.entries(edits)
            .map(([key, value]) => [key, value.trim()])
            .filter(([key, value]) => value !== saved[key])
    );

    const save = async () => {
        try {
            await update.mutateAsync({ id: student._id, payload: { followUps: changes } });
            toast.success("Follow-up updated");
            onClose();
        } catch {
            // useUpdateStudent already shows the error; the panel stays open with the edits.
        }
    };

    return (
        <PersonPanel
            open={open}
            onClose={onClose}
            person={{ name: student.name, image: student.photo, email: student.email, phone: student.phone }}
            subtitle={student.accountStatus === "active" ? "Active account" : "Inactive account"}
            facts={[
                { label: "Registered", value: student.registeredAt && dayjs(student.registeredAt).format("D MMM YYYY") },
                { label: "Last login", value: formatLastLogin(student.lastLoginAt) },
            ]}
            dirty={Object.keys(changes).length > 0}
            saving={update.isPending}
            onSave={save}
        >
            {followUpFields.map(({ key, label }) =>
                saved[key] === "completed" ? (
                    <div key={key} className="flex items-center justify-between gap-3">
                        <p className="text-sm font-semibold text-slate-900">{label}</p>
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200">
                            <FiLock size={12} /> Completed
                        </span>
                    </div>
                ) : (
                    <ChipGroup
                        key={key}
                        required
                        label={label}
                        options={followUpOptions}
                        value={edits[key] ?? saved[key]}
                        onChange={set(key)}
                    />
                )
            )}
            <p className="text-xs text-slate-500">A completed follow-up can&apos;t be reopened.</p>

            <Field id="student-response" label="Response">
                <textarea
                    id="student-response"
                    rows={3}
                    value={edits.response ?? saved.response}
                    onChange={(e) => set("response")(e.target.value)}
                    placeholder="What did the learner say?"
                    className={inputClass}
                />
            </Field>
        </PersonPanel>
    );
};

export default RegisteredStudentPanel;
