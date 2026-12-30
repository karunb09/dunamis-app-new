import React from "react";
import { FiMail, FiPhone } from "react-icons/fi";

export const panelButton =
  "inline-flex h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50";

const ContactButtons = ({ phone, email }) =>
  (phone || email) && (
    <div className="flex gap-2.5">
      {phone && (
        <a href={`tel:${phone}`} className={panelButton}>
          <FiPhone size={15} /> Call
        </a>
      )}
      {email && (
        <a href={`mailto:${email}`} className={panelButton}>
          <FiMail size={15} /> Email
        </a>
      )}
    </div>
  );

export default ContactButtons;
