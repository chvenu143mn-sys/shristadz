export type NotificationPreferences = {
  likes: boolean;
  comments: boolean;
  followers: boolean;
  mentions: boolean;
  product_updates: boolean;
  price_drops: boolean;
  creator_updates: boolean;
  brand_opportunities: boolean;
  platform_updates: boolean;
  security_alerts: boolean;
  legal_updates_push: boolean;
} | null;

function Toggle({
  checked,
  onChange,
  disabled,
  label,
}: {
  checked: boolean;
  onChange: () => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      disabled={disabled}
      className={`st-toggle ${checked ? "st-toggle--on" : ""}`}
      style={{ opacity: disabled ? 0.5 : 1 }}
    >
      <span className="st-toggle-knob" />
    </button>
  );
}

type ToggleGroupProps = {
  section: {
    label: string;
    fields: Array<{ key: keyof NonNullable<NotificationPreferences>; label: string }>;
  };
  prefs: NotificationPreferences;
  updatePref: (key: keyof NonNullable<NotificationPreferences>, value: boolean) => void;
  saving: boolean;
};

export function ToggleGroup({ section, prefs, updatePref, saving }: ToggleGroupProps) {
  return (
    <div key={section.label} className="st-section" style={{ marginTop: 0 }}>
      <h2 className="st-section-head st-section-head--upper">{section.label}</h2>
      <div className="st-card" style={{ display: "flex", flexDirection: "column" }}>
        {section.fields.map((field) => (
          <div key={field.key} className="st-toggleRow">
            <span className="st-toggleLabel" style={{ flex: 1 }}>
              {field.label}
            </span>
            <Toggle
              checked={prefs?.[field.key] ?? true}
              onChange={() => updatePref(field.key, !(prefs?.[field.key] ?? true))}
              disabled={saving}
              label={field.label}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
