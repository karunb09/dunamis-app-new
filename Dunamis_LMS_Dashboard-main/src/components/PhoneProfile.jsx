import React from "react";
import { FiInfo } from "react-icons/fi";
import ContactButtons from "./ContactButtons";
import FactList from "./FactList";
import SectionSelect from "./SectionSelect";
import PersonAvatar from "./cards/PersonAvatar";

// Top of a person's profile below md: who they are, how to reach them, and a dropdown for the
// sections. `facts` fill the extra "About" section; the wide layout shows them in its header.
const PhoneProfile = ({ name, photo, subtitle, action, phone, email, facts, sections, section, onSectionChange }) => (
  <div className="space-y-3 md:hidden">
    <div className="space-y-4 rounded-3xl bg-white p-4 shadow-xs ring-1 ring-slate-200/70">
      <div className="flex items-center gap-3">
        <PersonAvatar src={photo} name={name} className="h-14 w-14 rounded-2xl text-base" />
        <div className="min-w-0 flex-1">
          <h1 className="text-lg font-bold leading-6 text-slate-900 wrap-anywhere max-[359px]:text-base">{name}</h1>
          <p className="text-sm text-slate-500">{subtitle}</p>
        </div>
        {action}
      </div>
      <ContactButtons phone={phone} email={email} />
    </div>

    <SectionSelect
      sections={[...sections, { id: "about", label: "About", icon: FiInfo }]}
      value={section}
      onChange={onSectionChange}
    />

    {section === "about" && (
      <FactList
        facts={[...facts, { label: "Phone", value: phone }, { label: "Email", value: email }]}
        className="rounded-3xl bg-white px-4 pb-1.5 pt-4 shadow-xs ring-1 ring-slate-200/70"
      />
    )}
  </div>
);

export default PhoneProfile;
