"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, X } from "lucide-react";
import { USERNAME_MAX_LENGTH, USERNAME_MIN_LENGTH, USERNAME_PATTERN } from "@/lib/validate";
import { useDebouncedValue } from "@/hooks";
import { suggestUsernames } from "./suggestions";

type UsernameStatus = {
  checking: boolean;
  available: boolean | null;
  message: string;
  taken: boolean;
};

const IDLE: UsernameStatus = { checking: false, available: null, message: "", taken: false };

export default function UsernameScreen({
  currentUsername,
  onComplete,
}: {
  currentUsername: string | null;
  onComplete: (username: string) => void;
}) {
  const [username, setUsername] = useState(currentUsername ?? "");
  const debounced = useDebouncedValue(username.trim(), 300);
  const [status, setStatus] = useState<UsernameStatus>(IDLE);
  const seq = useRef(0);

  useEffect(() => {
    const value = debounced;
    if (value.length === 0) {
      setStatus(IDLE);
      return;
    }
    if (value.length < USERNAME_MIN_LENGTH) {
      setStatus({ checking: false, available: false, message: `At least ${USERNAME_MIN_LENGTH} characters.`, taken: false });
      return;
    }
    if (value.length > USERNAME_MAX_LENGTH) {
      setStatus({ checking: false, available: false, message: `Up to ${USERNAME_MAX_LENGTH} characters.`, taken: false });
      return;
    }
    if (!USERNAME_PATTERN.test(value)) {
      setStatus({ checking: false, available: false, message: "Lowercase, numbers, underscores only.", taken: false });
      return;
    }
    if (currentUsername && value === currentUsername) {
      setStatus({ checking: false, available: true, message: "Available!", taken: false });
      return;
    }
    setStatus({ checking: true, available: null, message: "", taken: false });
    const current = ++seq.current;
    const controller = new AbortController();
    fetch(`/api/username/availability?username=${encodeURIComponent(value)}`, { signal: controller.signal })
      .then((r) => r.json())
      .then((d) => {
        if (current !== seq.current) return;
        setStatus({
          checking: false,
          available: d.available ?? false,
          message: d.reason ?? (d.available ? "Available!" : "Already taken"),
          taken: d.available === false,
        });
      })
      .catch((err) => {
        if (current !== seq.current || (err as { name?: string })?.name === "AbortError") return;
        setStatus({ checking: false, available: false, message: "Unable to check.", taken: false });
      });
    return () => controller.abort();
  }, [debounced, currentUsername]);

  const suggestions = status.taken ? suggestUsernames(username) : [];

  const canSubmit = status.available === true;
  const submit = useCallback(() => {
    if (canSubmit) onComplete(username.trim());
  }, [canSubmit, onComplete, username]);

  const ok = status.available === true && !status.checking;
  const danger = status.taken;

  return (
    <section className="au-onbScreen" data-testid="ob-username">
      <div className="au-onbHead">
        <h1 className="au-onbTitle">Claim your handle</h1>
        <p className="au-onbSub">
          How creators and brands tag you. Your profile lives at getnayi.com/u/username — you can
          change it later in Settings.
        </p>
      </div>
      <div className="au-onbField">
        <div className={danger ? "au-onbFieldRow au-onbFieldRow--danger" : ok ? "au-onbFieldRow au-onbFieldRow--ok" : "au-onbFieldRow"}>
          <span className="au-onbFieldAt">@</span>
          <input
            className="au-onbFieldInput"
            type="text"
            inputMode="text"
            autoCapitalize="off"
            autoComplete="off"
            spellCheck={false}
            value={username}
            onChange={(e) => setUsername(e.target.value.toLowerCase())}
            placeholder="yourname"
            maxLength={USERNAME_MAX_LENGTH}
            minLength={USERNAME_MIN_LENGTH}
            aria-label="Username"
          />
          {ok ? (
            <span className="au-onbFieldOk" aria-hidden="true">
              <Check size={11} strokeWidth={3} />
            </span>
          ) : danger ? (
            <span className="au-onbFieldX" aria-hidden="true">
              <X size={11} strokeWidth={3} />
            </span>
          ) : null}
        </div>
        <div className={danger ? "au-onbHint au-onbHint--danger" : "au-onbHint"} role={danger || (!ok && status.available === false && status.message) ? "alert" : undefined}>
          {status.message ||
            `${USERNAME_MIN_LENGTH}–${USERNAME_MAX_LENGTH} characters, lowercase letters, numbers and underscores.`}
        </div>
      </div>
      {suggestions.length > 0 ? (
        <div className="au-onbSugRow">
          {suggestions.map((s) => (
            <button key={s} type="button" className="au-onbSugChip" onClick={() => setUsername(s)}>
              @{s}
            </button>
          ))}
        </div>
      ) : null}
      <div style={{ flex: 1 }} />
      <button type="button" className="au-onbCta" onClick={submit} disabled={!canSubmit}>
        Continue
      </button>
      <p className="au-onbMicro">Required — profiles need a handle</p>
    </section>
  );
}
