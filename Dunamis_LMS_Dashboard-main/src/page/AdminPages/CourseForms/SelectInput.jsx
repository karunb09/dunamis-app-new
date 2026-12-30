import React from "react";
import { FiChevronDown } from "react-icons/fi";
import { inputClass } from "./formStyles";

const SelectInput = (props) => (
    <div className="relative">
        <select {...props} className={`${inputClass} appearance-none truncate pr-7 max-sm:pl-2.5 max-sm:pr-5`} />
        <FiChevronDown size={14} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
    </div>
);

export default SelectInput;
