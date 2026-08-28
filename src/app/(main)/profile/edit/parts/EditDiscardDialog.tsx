type EditDiscardDialogProps = {
  open: boolean;
  onCancel: () => void;
  onDiscard: () => void;
};

export function EditDiscardDialog({ open, onCancel, onDiscard }: EditDiscardDialogProps) {
  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="discard-title"
      className="pf-edit-discardBackdrop"
      onClick={onCancel}
    >
      <div className="pf-edit-discardSheet" onClick={(e) => e.stopPropagation()}>
        <h2 id="discard-title" className="pf-edit-discardTitle">
          Discard changes?
        </h2>
        <p className="pf-edit-discardText">
          Your edits haven’t been saved. If you leave now, they’ll be lost.
        </p>
        <div className="pf-edit-discardActions">
          <button type="button" onClick={onCancel} className="pf-edit-secondaryBtn">
            Keep editing
          </button>
          <button type="button" onClick={onDiscard} className="pf-edit-primaryBtn">
            Discard
          </button>
        </div>
      </div>
    </div>
  );
}
