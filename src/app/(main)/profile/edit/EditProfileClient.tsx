"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/lib/ui/Toast";
import { apiErrorMessage } from "@/lib/api-error";
import { resizeAvatarFile } from "@/lib/image";
import { EditTopbar } from "./parts/EditTopbar";
import { EditAvatarPicker } from "./parts/EditAvatarPicker";
import { EditFieldsForm } from "./parts/EditFieldsForm";
import { EditDiscardDialog } from "./parts/EditDiscardDialog";
import { useUsernameAvailability } from "@/hooks/useUsernameAvailability";
import type { Draft } from "./parts/EditFieldsForm";
import "@/features/profile/profile.css";

type Me = {
  id: string;
  username: string;
  name: string | null;
  image: string | null;
  bio: string | null;
} | null;

const emptyDraft: Draft = { name: "", username: "", bio: "" };

export function EditProfileClient() {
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
    const controller = new AbortController();
    fetch("/api/me", { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((u) => {
        if (controller.signal.aborted) return;
        setMe(u ?? null);
        if (u) {
          const d: Draft = {
            name: u.name ?? u.username,
            username: u.username,
            bio: u.bio ?? "",
          };
          setInitial(d);
          setDraft(d);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setMe(null);
      });
    return () => controller.abort();
  }, []);

  const dirty = useMemo(
    () =>
      draft.name !== initial.name ||
      draft.username !== initial.username ||
      draft.bio !== initial.bio,
    [draft, initial]
  );

  const availability = useUsernameAvailability(draft.username, initial.username);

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
    if (availability.taken) {
      toast(availability.message || "Username already taken, pick another", "error");
      return;
    }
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
        // experimental.staleTimes.dynamic (15s) can serve the previous history
        // entry from the client router cache on router.back(), which would show
        // the OLD name/username/bio. Refresh first so the back navigation is
        // served by a freshly rendered profile.
        router.refresh();
        router.back();
      } else {
        const j = await res.json().catch(() => null);
        toast(apiErrorMessage(j?.error, "Could not update profile"), "error");
      }
    } catch {
      toast("Could not update profile", "error");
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
        // Drop the client router cache so the profile the user goes back to is
        // re-rendered with the new avatar rather than the pre-upload snapshot.
        router.refresh();
      } else {
        toast(apiErrorMessage(j?.error, "Could not update photo"), "error");
      }
    } catch {
      toast("Could not update photo", "error");
    } finally {
      setPhotoUploading(false);
      if (photoInputRef.current) photoInputRef.current.value = "";
    }
  };

  useEffect(() => {
    if (me === null) router.replace("/login");
  }, [me, router]);

  if (me === undefined) return <main className="pf-edit-root" />;
  if (me === null) {
    return null;
  }

  return (
    <main className="pf-edit-root">
      <EditTopbar onBack={requestClose} onSave={save} dirty={dirty} saving={saving} />

      <div className="pf-edit-body">
        <EditAvatarPicker
          photoInputRef={photoInputRef}
          image={me.image}
          name={me.name ?? me.username}
          photoUploading={photoUploading}
          onFileChosen={changePhoto}
        />

        <EditFieldsForm
          draft={draft}
          set={set}
          dirty={dirty}
          onSave={save}
          availability={availability}
        />
      </div>

      <EditDiscardDialog
        open={confirmDiscard}
        onCancel={() => setConfirmDiscard(false)}
        onDiscard={() => {
          setConfirmDiscard(false);
          router.back();
        }}
      />
    </main>
  );
}
