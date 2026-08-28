export type Draft = {
  name: string;
  username: string;
  bio: string;
  website: string;
};

const BIO_MAX = 150;

type EditFieldsFormProps = {
  draft: Draft;
  set: <K extends keyof Draft>(key: K, value: Draft[K]) => void;
  dirty: boolean;
  onSave: () => void;
};

export function EditFieldsForm({ draft, set, dirty, onSave }: EditFieldsFormProps) {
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

      <div className="pf-edit-field">
        <label htmlFor="edit-website" className="pf-edit-label">
          Website
        </label>
        <input
          id="edit-website"
          value={draft.website}
          onChange={(e) => set("website", e.target.value)}
          type="url"
          inputMode="url"
          placeholder="https://"
          autoComplete="url"
          spellCheck={false}
          className="pf-edit-input"
        />
      </div>
    </form>
  );
}
