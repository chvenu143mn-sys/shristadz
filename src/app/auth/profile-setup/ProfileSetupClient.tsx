"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { User, AtSign } from "lucide-react";
import { AuthBrand, Field } from "@/features/auth/AuthShared";
import { useUsernameAvailability } from "@/hooks/useUsernameAvailability";
import { completeGoogleProfile } from "@/lib/supabase/actions";
import { resolvePostAuthDestination } from "@/lib/supabase/flow-actions";
import { USERNAME_PATTERN } from "@/lib/validate";

export function ProfileSetupClient() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [errors, setErrors] = useState<{ name?: string; username?: string; form?: string }>({});
  const [loading, setLoading] = useState(false);
  const availability = useUsernameAvailability(username);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (!name.trim()) next.name = "Enter your name.";
    if (!username.trim()) next.username = "Choose a username.";
    else if (!USERNAME_PATTERN.test(username.trim().toLowerCase())) next.username = "Lowercase, numbers, underscores only (3-30 chars).";
    else if (availability.taken) next.username = availability.message || "That username is already taken.";
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setLoading(true);
    const fd = new FormData();
    fd.set("name", name.trim());
    fd.set("username", username.trim().toLowerCase());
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

  return (
    <main className="au-root">
      <div className="au-outer">
        <div className="au-shell">
          <div className="au-header">
            <AuthBrand />
            <h1 className="au-title">Finish setting up your profile</h1>
            <p className="au-sub">Choose the name and username you want to use on Getnayi.</p>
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
