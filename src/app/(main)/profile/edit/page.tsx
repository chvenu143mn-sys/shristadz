"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, Camera } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { resizeAvatarFile } from "@/lib/image";
import { cn } from "@/utils/cn";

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

  const fieldClass = cn(
    "mt-1.5 w-full rounded-rmd border border-line bg-surface px-3 py-2.5 text-body text-ink",
    "placeholder:text-ink-3 focus:border-line-strong focus:outline-none transition-colors duration-state ease-calm"
  );

  if (me === undefined) return <main className="min-h-[100dvh] bg-bg" />;
  if (me === null) {
    if (typeof window !== "undefined") router.replace("/login");
    return null;
  }

  return (
    <main className="min-h-[100dvh] pb-[calc(76px+env(safe-area-inset-bottom))]">
      <header
        className="sticky top-0 z-header flex items-center gap-1 border-b border-line bg-bg px-2 py-2.5"
        style={{ paddingTop: "calc(10px + env(safe-area-inset-top))" }}
      >
        <button
          type="button"
          onClick={requestClose}
          aria-label="Back"
          className="flex h-11 w-11 items-center justify-center rounded-full text-ink-2 transition-colors duration-state ease-calm hover:bg-surface-2 hover:text-ink active:scale-95"
        >
          <ChevronLeft size={22} strokeWidth={1.75} />
        </button>
        <h1 className="ml-1 text-headline">Edit profile</h1>
        <div className="ml-auto">
          <Button size="sm" onClick={save} disabled={!dirty || saving}>
            Save
          </Button>
        </div>
      </header>

      <div className="px-4 pt-4">
        <input
          ref={photoInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          aria-label="Choose profile photo"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) changePhoto(file);
          }}
        />
        <div className="flex items-center gap-4">
          <div className="relative">
            <Avatar src={me.image ?? undefined} alt={me.name ?? me.username} size={72} />
            <button
              type="button"
              aria-label="Change photo"
              disabled={photoUploading}
              onClick={() => photoInputRef.current?.click()}
              className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full bg-surface-2 ring-2 ring-bg text-ink transition-colors duration-state ease-calm hover:bg-surface-2 active:scale-95 disabled:opacity-50"
            >
              <Camera size={14} strokeWidth={2} />
            </button>
          </div>
          <button
            type="button"
            disabled={photoUploading}
            onClick={() => photoInputRef.current?.click()}
            className="text-caption font-semibold text-ink transition-opacity duration-state ease-calm hover:opacity-80 active:opacity-60 disabled:opacity-50"
          >
            {photoUploading ? "Uploading…" : "Change photo"}
          </button>
        </div>

        <form
          className="mt-6 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (dirty) save();
          }}
        >
          <div>
            <label htmlFor="edit-name" className="text-caption font-medium text-ink-2">
              Name
            </label>
            <input
              id="edit-name"
              value={draft.name}
              onChange={(e) => set("name", e.target.value)}
              maxLength={50}
              autoComplete="name"
              className={fieldClass}
            />
          </div>

          <div>
            <label htmlFor="edit-username" className="text-caption font-medium text-ink-2">
              Username
            </label>
            <input
              id="edit-username"
              value={draft.username}
              onChange={(e) => set("username", e.target.value.replace(/\s/g, "").toLowerCase())}
              maxLength={24}
              autoComplete="username"
              spellCheck={false}
              className={fieldClass}
            />
          </div>

          <div>
            <label htmlFor="edit-bio" className="text-caption font-medium text-ink-2">
              Bio
            </label>
            <textarea
              id="edit-bio"
              value={draft.bio}
              onChange={(e) => set("bio", e.target.value.slice(0, BIO_MAX))}
              rows={4}
              maxLength={BIO_MAX}
              className={cn(fieldClass, "resize-none")}
            />
            <div
              className={cn(
                "mt-1 text-right text-micro tabular-nums",
                draft.bio.length >= BIO_MAX ? "text-like" : "text-ink-3"
              )}
              aria-live="polite"
            >
              {draft.bio.length}/{BIO_MAX}
            </div>
          </div>

          <div>
            <label htmlFor="edit-website" className="text-caption font-medium text-ink-2">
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
              className={fieldClass}
            />
          </div>
        </form>
      </div>

      {confirmDiscard && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="discard-title"
          className="fixed inset-0 z-sheet flex items-end justify-center bg-black/60 sm:items-center"
          onClick={() => setConfirmDiscard(false)}
        >
          <div
            className="w-full max-w-sm rounded-t-rlg bg-surface p-5 pb-[calc(20px+env(safe-area-inset-bottom))] sm:rounded-rlg sm:pb-5"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="discard-title" className="text-headline">
              Discard changes?
            </h2>
            <p className="mt-1 text-body text-ink-2">
              Your edits havenâ€™t been saved. If you leave now, theyâ€™ll be lost.
            </p>
            <div className="mt-5 flex gap-2">
              <Button variant="secondary" fullWidth onClick={() => setConfirmDiscard(false)}>
                Keep editing
              </Button>
              <Button
                fullWidth
                onClick={() => {
                  setConfirmDiscard(false);
                  router.back();
                }}
              >
                Discard
              </Button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
