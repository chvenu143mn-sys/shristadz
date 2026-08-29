import { ShoppingBag, Link2, Handshake } from "lucide-react";
import type { Disclosure } from "./types";

export const categories = [
  { id: "tech", label: "Tech" },
  { id: "home", label: "Home" },
  { id: "fashion", label: "Fashion" },
  { id: "beauty", label: "Beauty" },
  { id: "fitness", label: "Fitness" },
  { id: "food", label: "Food" },
  { id: "travel", label: "Travel" },
];

export const disclosureOptions: {
  id: Disclosure;
  label: string;
  desc: string;
  icon: typeof ShoppingBag;
}[] = [
  { id: "SELF_PURCHASED", label: "I bought this myself", desc: "No brand involvement", icon: ShoppingBag },
  { id: "AFFILIATE", label: "Affiliate link", desc: "You earn commission on purchases", icon: Link2 },
  { id: "PAID_PARTNERSHIP", label: "Paid partnership", desc: "A brand paid or gifted you", icon: Handshake },
];
