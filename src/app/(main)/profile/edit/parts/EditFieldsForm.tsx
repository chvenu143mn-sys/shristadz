import { suggestUsernames } from "@/features/auth/onboarding/suggestions";
import type { UsernameAvailability } from "@/hooks/useUsernameAvailability";

export type Draft = {
  name: string;
  username: string;
  bio: string;
};

const BIO_MAX = 150;

type EditFieldsFormProps = {
  draft: Draft;
  set: <K extends keyof Draft>(key: K, value: Draft[K]) => void;
  dirty: boolean;
  onSave: () => void;
  availability: UsernameAvailability;
};

export function EditFieldsForm({ draft, set, dirty, onSave, availability }: EditFieldsFormProps) {
  const suggestions = availability.taken ? suggestUsernames(draft.username) : [];

  return (
    <form
      className="pf-edit-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (dirty) onSave();
      }}
    >
      <div className="pf-edit-field">
        <label htmlFor="edit-name" className="pf-edit-label">
          Name
        </label>
        <input
          id="edit-name"
          value={draft.name}
          onChange={(e) => set("name", e.target.value)}
          maxLength={50}
          autoComplete="name"
          className="pf-edit-input"
        />
      </div>

      <div className="pf-edit-field">
        <label htmlFor="edit-username" className="pf-edit-label">
          Username
        </label>
        <input
          id="edit-username"
          value={draft.username}
          onChange={(e) => set("username", e.target.value.replace(/\s/g, "").toLowerCase())}
          maxLength={24}
          autoComplete="username"
          spellCheck={false}
          className="pf-edit-input"
        />
        {availability.message && (
          <div
            className={
              availability.checking
                ? "pf-edit-hint"
                : availability.taken
                  ? "pf-edit-hint pf-edit-hint--danger"
                  : availability.available === true && draft.username.trim() !== ""
                    ? "pf-edit-hint pf-edit-hint--ok"
                    : "pf-edit-hint"
            }
            role="status"
            aria-live="polite"
          >
            {availability.checking ? "Checking availability…" : availability.message}
          </div>
        )}
        {suggestions.length > 0 && (
          <div className="pf-edit-sugRow">
            {suggestions.map((s) => (
              <button
                key={s}
                type="button"
                className="pf-edit-sugChip"
                onClick={() => set("username", s)}
              >
                @{s}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="pf-edit-field">
        <label htmlFor="edit-bio" className="pf-edit-label">
          Bio
        </label>
        <textarea
          id="edit-bio"
          value={draft.bio}
          onChange={(e) => set("bio", e.target.value.slice(0, BIO_MAX))}
          rows={4}
          maxLength={BIO_MAX}
          className="pf-edit-textarea"
        />
        <div
          className={draft.bio.length >= BIO_MAX ? "pf-edit-counter pf-edit-counter--warn" : "pf-edit-counter"}
          aria-live="polite"
        >
          {draft.bio.length}/{BIO_MAX}
        </div>
      </div>

    </form>
  );
}
