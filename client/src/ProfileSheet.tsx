import { useEffect, useId, useState, type FormEvent } from "react";
import "./ProfileSheet.css";

interface Props {
  open: boolean;
  name: string;
  rating: number;
  onClose: () => void;
  onSave: (name: string) => void;
}

export function ProfileSheet({ open, name, rating, onClose, onSave }: Props) {
  const titleId = useId();
  const [draft, setDraft] = useState(name);

  useEffect(() => {
    if (open) setDraft(name);
  }, [open, name]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = draft.trim().slice(0, 20);
    if (!trimmed) return;
    onSave(trimmed);
  }

  return (
    <div className="profile-backdrop" onMouseDown={onClose}>
      <form
        className="profile-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onMouseDown={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
      >
        <h2 id={titleId}>Profile</h2>
        <p className="profile-copy">This name is shown to opponents when you create, join, or queue.</p>
        <p className="profile-rating">Elo · {rating}</p>
        <label className="field">
          <span>Display name</span>
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Your name"
            maxLength={20}
            autoComplete="nickname"
            autoFocus
          />
        </label>
        <div className="profile-actions">
          <button type="button" className="profile-cancel" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="profile-save" disabled={!draft.trim()}>
            Save profile
          </button>
        </div>
      </form>
    </div>
  );
}
