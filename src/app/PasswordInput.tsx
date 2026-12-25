"use client";

import { useState, type CSSProperties, type InputHTMLAttributes } from "react";
import { Eye, EyeOff } from "lucide-react";

// Campo password con il pulsante per vedere cosa si sta scrivendo.
export function PasswordInput({ style, ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { style?: CSSProperties }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <input {...props} type={visible ? "text" : "password"} style={{ ...style, paddingRight: 46 }} />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Nascondi la password" : "Mostra la password"}
        aria-pressed={visible}
        className="absolute top-0 right-0 flex items-center justify-center"
        style={{ width: 44, height: "100%", color: "var(--ink-soft)" }}
      >
        {visible ? <EyeOff size={17} /> : <Eye size={17} />}
      </button>
    </div>
  );
}
