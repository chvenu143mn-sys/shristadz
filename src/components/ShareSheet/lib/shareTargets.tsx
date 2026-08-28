import { Link2, MessageCircle, Send, AtSign, Mail, Share2 } from "lucide-react";
import { withAttribution as withAttributionLib } from "@/lib/share";

export type ShareTarget = {
  id: string;
  label: string;
  icon: React.ReactNode;
  build: (url: string, title: string, context?: string) => string | null;
};

function withAttribution(url: string, source: string, creatorHandle?: string | null): string {
  return withAttributionLib(url, source, creatorHandle);
}

function waText(title: string, url: string, context?: string): string {
  const parts = context ? [context, "", title, url] : [title, url];
  return parts.join("\n");
}

export function getShareTargets(creatorHandle?: string | null): ShareTarget[] {
  return [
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
      build: (url, title, context) =>
        `https://wa.me/?text=${encodeURIComponent(waText(title, withAttribution(url, "wa", creatorHandle), context))}`,
    },
    {
      id: "telegram",
      label: "Telegram",
      icon: <Send size={22} strokeWidth={1.75} />,
      build: (url, title, context) =>
        `https://t.me/share/url?url=${encodeURIComponent(withAttribution(url, "tg", creatorHandle))}&text=${encodeURIComponent(context ? `${context}\n${title}` : title)}`,
    },
    {
      id: "twitter",
      label: "Twitter/X",
      icon: <AtSign size={22} strokeWidth={1.75} />,
      build: (url, title) =>
        `https://twitter.com/intent/tweet?url=${encodeURIComponent(withAttribution(url, "x", creatorHandle))}&text=${encodeURIComponent(title)}`,
    },
    {
      id: "messages",
      label: "Messages",
      icon: <MessageCircle size={22} strokeWidth={1.75} />,
      build: (url, title, context) =>
        `sms:?&body=${encodeURIComponent(waText(title, withAttribution(url, "sms", creatorHandle), context))}`,
    },
    {
      id: "email",
      label: "Email",
      icon: <Mail size={22} strokeWidth={1.75} />,
      build: (url, title, context) =>
        `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(context ? `${context}\n\n${withAttribution(url, "mail", creatorHandle)}` : withAttribution(url, "mail", creatorHandle))}`,
    },
    {
      id: "more",
      label: "More",
      icon: <Share2 size={22} strokeWidth={1.75} />,
      build: () => null,
    },
  ];
}
