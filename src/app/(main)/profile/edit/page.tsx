"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, ChevronLeft } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { Avatar } from "@/components/ui/Avatar";
import { resizeAvatarFile } from "@/lib/image";
import "@/features/profile/profile.css";

const BIO_MAX = 150;

type Me = {
  id: string;
  username: string;
  name: string | null;
  image: string | null;
  bio: string | null;
} | null;

type Draft = {
  name: string;
  username: string;
  bio: string;
  website: string;
};

const emptyDraft: Draft = { name: "", username: "", bio: "", website: "" };

export default function EditProfilePage() {
  const router = useRouter();
  const { toast } = useToast();
  const [me, setMe] = useState<Me>(undefined as unknown as Me);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [initial, setInitial] = useState<Draft>(emptyDraft);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [saving, setSaving] = useState(false);
  const [photoUploading, setPhotoUploading] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((u) => {
        if (cancelled) return;
        setMe(u ?? null);
        if (u) {
          const d: Draft = {
            name: u.name ?? u.username,
            username: u.username,
            bio: u.bio ?? "",
            website: "",
          };
          setInitial(d);
          setDraft(d);
        }
      })
      .catch(() => setMe(null));
    return () => {
      cancelled = true;
    };
  }, []);

  const dirty = useMemo(
    () =>
      draft.name !== initial.name ||
      draft.username !== initial.username ||
      draft.bio !== initial.bio,
    [draft, initial]
  );

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  const requestClose = () => {
    if (dirty) {
      setConfirmDiscard(true);
    } else {
      router.back();
    }
  };

  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const res = await fetch("/api/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: draft.name,
          username: draft.username,
          bio: draft.bio,
        }),
      });
      if (res.ok) {
        setInitial({ ...draft });
        toast("Profile updated");
        router.back();
      } else {
        const j = await res.json().catch(() => null);
        toast(j?.error ?? "Could not update profile");
      }
    } catch {
      toast("Could not update profile");
    } finally {
      setSaving(false);
    }
  };

  const changePhoto = async (file: File) => {
    if (photoUploading) return;
    setPhotoUploading(true);
    try {
      const blob = await resizeAvatarFile(file);
      const form = new FormData();
      form.append("file", blob, "avatar.webp");
      const res = await fetch("/api/me/avatar", { method: "POST", body: form });
      const j = await res.json().catch(() => null);
      if (res.ok && j?.user) {
        setMe((m) => (m ? { ...m, image: j.user.image } : m));
        toast("Photo updated");
      } else {
        toast(j?.error ?? "Could not update photo");
      }
    } catch {
      toast("Could not update photo");
    } finally {
      setPhotoUploading(false);
      if (photoInputRef.current) photoInputRef.current.value = "";
    }
  };

  if (me === undefined) return <main className="pf-edit-root" />;
  if (me === null) {
    if (typeof window !== "undefined") router.replace("/login");
    return null;
  }

  return (
    <main className="pf-edit-root">
      <div className="pf-topbar">
        <div className="pf-topbar-left">
          <button type="button" aria-label="Back" onClick={requestClose} className="pf-backbtn">
            <ChevronLeft size={22} strokeWidth={2} />
          </button>
          <span className="pf-topbar-title">Edit Profile</span>
        </div>
        <div className="pf-topbar-right">
          <button type="button" onClick={save} disabled={!dirty || saving} className="pf-edit-saveBtn">
            Save
          </button>
        </div>
      </div>

      <div className="pf-edit-body">
        <input
          ref={photoInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          style={{ display: "none" }}
          aria-label="Choose profile photo"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) changePhoto(file);
          }}
        />
        <div className="pf-edit-avatarRow">
          <div className="pf-edit-avatarWrap">
            <Avatar src={me.image ?? undefined} alt={me.name ?? me.username} size={72} />
            <button
              type="button"
              aria-label="Change photo"
              disabled={photoUploading}
              onClick={() => photoInputRef.current?.click()}
              className="pf-edit-avatarBtn"
            >
              <Camera size={14} strokeWidth={2} />
            </button>
          </div>
          <button
            type="button"
            disabled={photoUploading}
            onClick={() => photoInputRef.current?.click()}
            className="pf-edit-changeBtn"
          >
            {photoUploading ? "Uploading…" : "Change photo"}
          </button>
        </div>

        <form
          className="pf-edit-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (dirty) save();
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
      </div>

      {confirmDiscard && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="discard-title"
          className="pf-edit-discardBackdrop"
          onClick={() => setConfirmDiscard(false)}
        >
          <div className="pf-edit-discardSheet" onClick={(e) => e.stopPropagation()}>
            <h2 id="discard-title" className="pf-edit-discardTitle">
              Discard changes?
            </h2>
            <p className="pf-edit-discardText">
              Your edits haven’t been saved. If you leave now, they’ll be lost.
            </p>
            <div className="pf-edit-discardActions">
              <button type="button" onClick={() => setConfirmDiscard(false)} className="pf-edit-secondaryBtn">
                Keep editing
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDiscard(false);
                  router.back();
                }}
                className="pf-edit-primaryBtn"
              >
                Discard
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
