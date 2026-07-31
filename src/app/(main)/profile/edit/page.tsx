"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, Camera } from "lucide-react";
import { creators } from "@/features/feed";
import { useToast } from "@/components/ui/Toast";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { cn } from "@/utils/cn";

const me = creators.maya;
const BIO_MAX = 150;

const initialWebsite = me.socialLinks.find((l) => l.label === "Website")?.url ?? "";

type Draft = {
  name: string;
  username: string;
  bio: string;
  website: string;
};

const initialDraft: Draft = {
  name: me.displayName,
  username: me.username,
  bio: me.bio,
  website: initialWebsite,
};

export default function EditProfilePage() {
  const router = useRouter();
  const { toast } = useToast();
  const [draft, setDraft] = useState<Draft>(initialDraft);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const dirty = useMemo(
    () =>
      draft.name !== initialDraft.name ||
      draft.username !== initialDraft.username ||
      draft.bio !== initialDraft.bio ||
      draft.website !== initialDraft.website,
    [draft]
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

  const save = () => {
    toast("Profile updated");
    router.back();
  };

  const fieldClass = cn(
    "mt-1.5 w-full rounded-rmd border border-line bg-surface px-3 py-2.5 text-body text-ink",
    "placeholder:text-ink-3 focus:border-line-strong focus:outline-none transition-colors duration-state ease-calm"
  );

  return (
    <main className="min-h-[100dvh] pb-[calc(76px+env(safe-area-inset-bottom))]">
      <header
        className="sticky top-0 z-30 flex items-center gap-1 bg-bg/85 px-2 py-2.5 backdrop-blur-xl"
        style={{ paddingTop: "calc(10px + env(safe-area-inset-top))" }}
      >
        <button
          type="button"
          onClick={requestClose}
          aria-label="Back"
          className="flex h-9 w-9 items-center justify-center rounded-full text-ink-2 transition-colors duration-state ease-calm hover:bg-white/8 hover:text-ink active:scale-95"
        >
          <ChevronLeft size={22} strokeWidth={1.75} />
        </button>
        <h1 className="ml-1 text-headline">Edit profile</h1>
        <div className="ml-auto">
          <Button size="sm" onClick={save} disabled={!dirty}>
            Save
          </Button>
        </div>
      </header>

      <div className="px-4 pt-4">
        <div className="flex items-center gap-4">
          <div className="relative">
            <Avatar src={me.avatarUrl} alt={me.displayName} size={72} />
            <button
              type="button"
              aria-label="Change photo"
              onClick={() => toast("Photo picker")}
              className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full bg-surface-2 ring-2 ring-bg text-ink transition-colors duration-state ease-calm hover:bg-white/12 active:scale-95"
            >
              <Camera size={14} strokeWidth={2} />
            </button>
          </div>
          <button
            type="button"
            onClick={() => toast("Photo picker")}
            className="text-caption font-semibold text-accent transition-opacity duration-state ease-calm hover:opacity-80 active:opacity-60"
          >
            Change photo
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
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center"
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
              Your edits haven’t been saved. If you leave now, they’ll be lost.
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
