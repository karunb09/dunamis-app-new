import React from "react";
import Swal from "sweetalert2";
import ContactButtons from "./ContactButtons";
import FactList from "./FactList";
import SlideOver from "./SlideOver";
import PersonAvatar from "./cards/PersonAvatar";

// Side panel for one person: contact buttons, facts, then `children` as the fields to edit.
// Nothing is sent until Save; closing with unsaved edits (`dirty`) asks first.
const PersonPanel = ({ open, onClose, person, subtitle, facts, dirty, saving, onSave, children }) => {
  const close = async () => {
    if (saving) return;
    if (dirty) {
      const { isConfirmed } = await Swal.fire({
        title: "Leave without saving?",
        text: `Your changes for ${person.name} will be lost.`,
        width: "min(440px, 92vw)",
        showCancelButton: true,
        confirmButtonText: "Leave",
        confirmButtonColor: "#e11d48",
        cancelButtonText: "Keep editing",
      });
      if (!isConfirmed) return;
    }
    onClose();
  };

  return (
    <SlideOver
      open={open}
      onClose={close}
      footer={
        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={close}
            disabled={saving}
            className="h-11 rounded-2xl border border-slate-200 px-5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            Close
          </button>
          <button
            type="button"
            onClick={onSave}
            disabled={!dirty || saving}
            className="h-11 flex-1 rounded-2xl bg-[#FF6B35] px-5 text-sm font-semibold text-white transition hover:bg-[#fd5a1f] active:scale-[0.97] disabled:opacity-40"
          >
            {saving ? "Saving…" : "Save changes"}
          </button>
        </div>
      }
    >
      <div className="sticky top-0 z-[5] flex items-center gap-3 bg-linear-to-br from-[#FF6B35] to-[#fd5a1f] p-4 pr-14 text-white sm:p-5 sm:pr-14">
        <PersonAvatar src={person.image} name={person.name} className="h-12 w-12 rounded-2xl text-base" />
        <div className="min-w-0">
          <h2 className="truncate font-semibold">{person.name}</h2>
          <p className="truncate text-sm text-white/85">{subtitle}</p>
        </div>
      </div>

      <div className="space-y-5 p-4 sm:p-5">
        <ContactButtons phone={person.phone} email={person.email} />

        <FactList
          facts={[...facts, { label: "Phone", value: person.phone }, { label: "Email", value: person.email }]}
          className="border-b border-slate-100"
        />

        {children}
      </div>
    </SlideOver>
  );
};

export default PersonPanel;
