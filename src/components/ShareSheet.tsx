"use client";

import {
  Link2,
  MessageCircle,
  Send,
  Twitter,
  Instagram,
  Mail,
  MoreHorizontal,
  X,
  Bookmark,
  EyeOff,
  Flag,
  Search,
} from "lucide-react";
import { Sheet } from "@/components/ui/Sheet";
import { Avatar } from "@/components/ui/Avatar";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/utils/cn";

const recentContacts = [
  { name: "Priya", avatarUrl: "" },
  { name: "Aarav", avatarUrl: "" },
  { name: "Meera", avatarUrl: "" },
  { name: "Kabir", avatarUrl: "" },
  { name: "Ananya", avatarUrl: "" },
];

type ShareSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  url: string;
};

type ShareTarget = {
  id: string;
  label: string;
  icon: React.ReactNode;
  build: (url: string, title: string) => string | null;
};

const shareTargets: ShareTarget[] = [
  {
    id: "copy",
    label: "Copy Link",
    icon: <Link2 size={22} strokeWidth={1.75} />,
    build: () => null,
  },
  {
    id: "whatsapp",
    label: "WhatsApp",
    icon: <MessageCircle size={22} strokeWidth={1.75} />,
    build: (url, title) => `https://wa.me/?text=${encodeURIComponent(`${title} ${url}`)}`,
  },
  {
    id: "telegram",
    label: "Telegram",
    icon: <Send size={22} strokeWidth={1.75} />,
    build: (url, title) =>
      `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(title)}`,
  },
  {
    id: "twitter",
    label: "Twitter/X",
    icon: <Twitter size={22} strokeWidth={1.75} />,
    build: (url, title) =>
      `https://twitter.com/intent/tweet?url=${encodeURIComponent(url)}&text=${encodeURIComponent(title)}`,
  },
  {
    id: "instagram",
    label: "Instagram",
    icon: <Instagram size={22} strokeWidth={1.75} />,
    build: () => null,
  },
  {
    id: "messages",
    label: "Messages",
    icon: <MessageCircle size={22} strokeWidth={1.75} />,
    build: (url, title) => `sms:?&body=${encodeURIComponent(`${title} ${url}`)}`,
  },
  {
    id: "email",
    label: "Email",
    icon: <Mail size={22} strokeWidth={1.75} />,
    build: (url, title) =>
      `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(url)}`,
  },
  {
    id: "more",
    label: "More",
    icon: <MoreHorizontal size={22} strokeWidth={1.75} />,
    build: () => null,
  },
];

export function ShareSheet({ open, onOpenChange, title, url }: ShareSheetProps) {
  const { toast } = useToast();

  const copyLink = async () => {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(url);
        toast("Link copied");
      } else {
        toast("Copy unavailable");
      }
    } catch {
      toast("Copy unavailable");
    }
    onOpenChange(false);
  };

  const nativeShare = async () => {
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({ title, url });
      } else {
        await copyLink();
        return;
      }
    } catch {
      return;
    }
    onOpenChange(false);
  };

  const onPick = (target: ShareTarget) => {
    if (target.id === "copy") {
      void copyLink();
      return;
    }
    if (target.id === "more") {
      void nativeShare();
      return;
    }
    if (target.id === "instagram") {
      void copyLink();
      return;
    }
    const href = target.build(url, title);
    if (href) {
      window.open(href, "_blank", "noopener,noreferrer");
    }
    onOpenChange(false);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <div className="px-5 pb-6 pt-1">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-headline">Share</h2>
          <button
            type="button"
            aria-label="Close"
            onClick={() => onOpenChange(false)}
            className="flex h-8 w-8 items-center justify-center rounded-full text-ink-3 transition-colors duration-state ease-calm hover:bg-white/8 hover:text-ink"
          >
            <X size={17} strokeWidth={1.75} />
          </button>
        </div>

        <div className="mb-4">
          <p className="mb-2.5 text-caption font-medium tracking-wide text-ink-3">Send to</p>
          <div className="no-scrollbar -mx-5 flex gap-4 overflow-x-auto px-5">
            {recentContacts.map((c) => (
              <button
                key={c.name}
                type="button"
                onClick={() => copyLink()}
                className="flex flex-shrink-0 flex-col items-center gap-1.5 transition-transform duration-state ease-calm active:scale-90"
              >
                <Avatar src={c.avatarUrl || undefined} alt={c.name} size={52} />
                <span className="text-micro text-ink-2">{c.name}</span>
              </button>
            ))}
            <button
              type="button"
              onClick={() => void nativeShare()}
              className="flex flex-shrink-0 flex-col items-center gap-1.5 transition-transform duration-state ease-calm active:scale-90"
            >
              <span className="flex h-[52px] w-[52px] items-center justify-center rounded-full border-2 border-line text-ink-2">
                <Search size={20} strokeWidth={1.75} />
              </span>
              <span className="text-micro text-ink-2">More</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-x-2 gap-y-5">
          {shareTargets.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onPick(t)}
              className="group flex flex-col items-center gap-1.5"
            >
              <span
                className={cn(
                  "flex h-14 w-14 items-center justify-center rounded-full bg-surface-2 text-ink-2",
                  "transition-colors duration-state ease-calm group-hover:bg-white/12 group-hover:text-ink group-active:scale-90"
                )}
              >
                {t.icon}
              </span>
              <span className="text-micro text-ink-3 transition-colors duration-state ease-calm group-hover:text-ink-2">
                {t.label}
              </span>
            </button>
          ))}
        </div>

        <div className="mt-5 border-t border-line pt-2">
          <button
            type="button"
            onClick={() => {
              toast("Video saved");
              onOpenChange(false);
            }}
            className="flex w-full items-center gap-3 rounded-rmd px-2 py-3 text-left text-body text-ink transition-colors duration-state ease-calm hover:bg-white/5"
          >
            <Bookmark size={18} strokeWidth={1.75} className="text-ink-2" />
            Save Video
          </button>
          <button
            type="button"
            onClick={() => {
              toast("We'll show fewer videos like this");
              onOpenChange(false);
            }}
            className="flex w-full items-center gap-3 rounded-rmd px-2 py-3 text-left text-body text-ink transition-colors duration-state ease-calm hover:bg-white/5"
          >
            <EyeOff size={18} strokeWidth={1.75} className="text-ink-2" />
            Not Interested
          </button>
          <button
            type="button"
            onClick={() => {
              toast("Report coming soon");
              onOpenChange(false);
            }}
            className="flex w-full items-center gap-3 rounded-rmd px-2 py-3 text-left text-body transition-colors duration-state ease-calm hover:bg-white/5"
          >
            <Flag size={18} strokeWidth={1.75} className="text-like" />
            <span className="text-like">Report</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => onOpenChange(false)}
          className="mt-4 w-full rounded-full bg-surface-2 py-3 text-label text-ink transition-colors duration-state ease-calm hover:bg-white/12 active:scale-[0.98]"
        >
          Cancel
        </button>
      </div>
    </Sheet>
  );
}
