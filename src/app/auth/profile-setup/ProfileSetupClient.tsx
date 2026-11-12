"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { User, AtSign, CalendarDays, Check } from "lucide-react";
import { AuthBrand, Field } from "@/features/auth/AuthShared";
import { useUsernameAvailability } from "@/hooks/useUsernameAvailability";
import { completeGoogleProfile } from "@/lib/supabase/actions";
import { resolvePostAuthDestination } from "@/lib/supabase/flow-actions";
import { USERNAME_PATTERN } from "@/lib/validate";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function ageInYears(birthDay: string, birthMonth: string, birthYear: string): number | null {
  const day = Number(birthDay);
  const month = Number(birthMonth);
  const year = Number(birthYear);
  if (!day || !month || !year) return null;
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
  const now = new Date();
  let age = now.getUTCFullYear() - year;
  const m = now.getUTCMonth() - (month - 1);
  if (m < 0 || (m === 0 && now.getUTCDate() < day)) age--;
  return age;
}

export function ProfileSetupClient() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [birthDay, setBirthDay] = useState("");
  const [birthMonth, setBirthMonth] = useState("");
  const [birthYear, setBirthYear] = useState("");
  const [guardianConsent, setGuardianConsent] = useState(false);
  const [errors, setErrors] = useState<{ name?: string; username?: string; birth?: string; guardian?: string; form?: string }>({});
  const [loading, setLoading] = useState(false);
  const availability = useUsernameAvailability(username);

  const age = ageInYears(birthDay, birthMonth, birthYear);
  const isMinorTeen = age !== null && age >= 13 && age < 18;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (!name.trim()) next.name = "Enter your name.";
    if (!username.trim()) next.username = "Choose a username.";
    else if (!USERNAME_PATTERN.test(username.trim().toLowerCase())) next.username = "Lowercase, numbers, underscores only (3-30 chars).";
    else if (availability.taken) next.username = availability.message || "That username is already taken.";
    if (age === null) next.birth = "Enter your date of birth.";
    else if (age < 13) next.birth = "Getnayi is only for people aged 13 and older.";
    else if (age < 18 && !guardianConsent) next.guardian = "A parent or guardian must consent to your use of Getnayi.";
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setLoading(true);
    const fd = new FormData();
    fd.set("name", name.trim());
    fd.set("username", username.trim().toLowerCase());
    fd.set("birthDay", birthDay);
    fd.set("birthMonth", birthMonth);
    fd.set("birthYear", birthYear);
    fd.set("guardianConsent", guardianConsent ? "true" : "");
    const result = await completeGoogleProfile({}, fd);
    setLoading(false);
    if (result.error) {
      setErrors({ form: result.error });
      return;
    }
    const destination = await resolvePostAuthDestination(null);
    router.replace(destination);
    router.refresh();
  };

  const currentYear = new Date().getUTCFullYear();

  return (
    <main className="au-root">
      <div className="au-outer">
        <div className="au-shell">
          <div className="au-header">
            <AuthBrand />
            <h1 className="au-title">Finish setting up your profile</h1>
            <p className="au-sub">Choose the name and username you want to use on Getnayi, and confirm your date of birth.</p>
          </div>

          <form onSubmit={submit} noValidate className="au-form">
            <Field
              icon={<User size={20} strokeWidth={1.75} />}
              type="text"
              placeholder="Full name"
              autoComplete="name"
              name="name"
              value={name}
              onChange={(v) => {
                setName(v);
                setErrors((p) => (p.name ? { ...p, name: undefined } : p));
              }}
              error={errors.name}
            />
            <Field
              icon={<AtSign size={20} strokeWidth={1.75} />}
              type="text"
              placeholder="Username"
              autoComplete="username"
              name="username"
              value={username}
              onChange={(v) => {
                setUsername(v.toLowerCase());
                setErrors((p) => (p.username ? { ...p, username: undefined } : p));
              }}
              maxLength={30}
              error={errors.username}
              helper={
                availability.checking
                  ? "Checking availability…"
                  : availability.message ||
                    (username && USERNAME_PATTERN.test(username) ? "Looking good." : "Lowercase, numbers, underscores (3-30 chars)")
              }
              helperTone={
                !errors.username && !availability.checking
                  ? availability.taken
                    ? "danger"
                    : availability.available === true && username.trim() !== ""
                      ? "ok"
                      : undefined
                  : undefined
              }
            />

            <div style={{ marginTop: "12px" }}>
              <span
                style={{
                  display: "block",
                  fontSize: 13,
                  marginBottom: 6,
                  color: "var(--sh-ink2)",
                }}
              >
                Date of birth
              </span>
              <div style={{ display: "flex", gap: 8 }}>
                <select
                  className="au-input"
                  value={birthDay}
                  aria-label="Day"
                  style={{ flex: 1, minWidth: 0 }}
                  onChange={(e) => {
                    setBirthDay(e.target.value);
                    setErrors((p) => (p.birth || p.guardian ? { ...p, birth: undefined, guardian: undefined } : p));
                  }}
                >
                  <option value="">Day</option>
                  {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
                <select
                  className="au-input"
                  value={birthMonth}
                  aria-label="Month"
                  style={{ flex: 1.4, minWidth: 0 }}
                  onChange={(e) => {
                    setBirthMonth(e.target.value);
                    setErrors((p) => (p.birth || p.guardian ? { ...p, birth: undefined, guardian: undefined } : p));
                  }}
                >
                  <option value="">Month</option>
                  {MONTHS.map((m, i) => (
                    <option key={m} value={i + 1}>{m}</option>
                  ))}
                </select>
                <select
                  className="au-input"
                  value={birthYear}
                  aria-label="Year"
                  style={{ flex: 1, minWidth: 0 }}
                  onChange={(e) => {
                    setBirthYear(e.target.value);
                    setErrors((p) => (p.birth || p.guardian ? { ...p, birth: undefined, guardian: undefined } : p));
                  }}
                >
                  <option value="">Year</option>
                  {Array.from({ length: 101 }, (_, i) => currentYear - i).map((y) => (
                    <option key={y} value={y}>{y}</option>
                  ))}
                </select>
              </div>
              {errors.birth && <p className="au-fieldError" role="alert">{errors.birth}</p>}
              {isMinorTeen && (
                <label className="au-checkboxRow" style={{ marginTop: 10 }}>
                  <input
                    type="checkbox"
                    checked={guardianConsent}
                    onChange={(e) => {
                      setGuardianConsent(e.target.checked);
                      if (e.target.checked) setErrors((p) => (p.guardian ? { ...p, guardian: undefined } : p));
                    }}
                    style={{
                      position: "absolute",
                      width: "1px",
                      height: "1px",
                      margin: "-1px",
                      overflow: "hidden",
                      clip: "rect(0,0,0,0)",
                      border: 0,
                      padding: 0,
                    }}
                  />
                  <span
                    aria-hidden="true"
                    className={
                      guardianConsent
                        ? "au-checkboxBox au-checkboxBox--checked"
                        : errors.guardian
                          ? "au-checkboxBox au-checkboxBox--error"
                          : "au-checkboxBox"
                    }
                  >
                    {guardianConsent && <Check size={16} strokeWidth={2} />}
                  </span>
                  <span className="au-checkboxText">
                    My parent or guardian has reviewed Getnayi&apos;s Terms and Privacy Policy and consents to my use of the app.
                  </span>
                </label>
              )}
              {errors.guardian && <p className="au-fieldError" role="alert">{errors.guardian}</p>}
            </div>

            {errors.form && <p className="au-error" role="alert">{errors.form}</p>}
            <button type="submit" className="au-btn au-btn--primary au-btnCenter" disabled={loading}>
              {loading ? "Saving…" : "Save profile"}
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
