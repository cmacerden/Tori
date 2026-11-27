"use client";

import { useState } from "react";

export function PasswordField() {
  const [visible, setVisible] = useState(false);
  return <div className="password-field">
    <input id="password" name="password" type={visible ? "text" : "password"} placeholder="Enter your password" autoComplete="current-password" required maxLength={128} />
    <button className="password-toggle" type="button" aria-label={visible ? "Hide password" : "Show password"} aria-pressed={visible} onClick={() => setVisible(!visible)}>
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
        <circle cx="12" cy="12" r="3" />
        {visible && <path d="M3 3l18 18" />}
      </svg>
    </button>
  </div>;
}



