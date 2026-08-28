"use client";

import { ChevronLeft } from "lucide-react";

type EditTopbarProps = {
  onBack: () => void;
  onSave: () => void;
  dirty: boolean;
  saving: boolean;
};

export function EditTopbar({ onBack, onSave, dirty, saving }: EditTopbarProps) {
  return (
    <div className="pf-topbar">
      <div className="pf-topbar-left">
        <button type="button" aria-label="Back" onClick={onBack} className="pf-backbtn">
          <ChevronLeft size={22} strokeWidth={2} />
        </button>
        <span className="pf-topbar-title">Edit Profile</span>
      </div>
      <div className="pf-topbar-right">
        <button type="button" onClick={onSave} disabled={!dirty || saving} className="pf-edit-saveBtn">
          Save
        </button>
      </div>
    </div>
  );
}
