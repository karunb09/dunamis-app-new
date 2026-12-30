import React, { useState } from "react";

const initialsOf = (name = "") =>
  name.split(" ").filter(Boolean).slice(0, 2).map((part) => part[0].toUpperCase()).join("") || "?";

// The person's photo, or their initials when there is none. `className` sets the size and corners.
const PersonAvatar = ({ src, name, className = "" }) => {
  const [failedSrc, setFailedSrc] = useState("");

  return src && src !== failedSrc ? (
    <img
      src={src}
      alt=""
      loading="lazy"
      onError={() => setFailedSrc(src)}
      className={`shrink-0 bg-slate-100 object-cover object-top ${className}`}
    />
  ) : (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center bg-linear-to-br from-[#FFD9C7] to-[#FFF1EB] font-bold text-[#FF6B35] ${className}`}
    >
      {initialsOf(name)}
    </span>
  );
};

export default PersonAvatar;
