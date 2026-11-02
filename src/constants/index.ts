// Offline fallback only. The live category list is the DB (`Category`), read
// through GET /api/categories  -  the brand application form hydrates from that
// response. This list exists so the form has choices on the very first paint,
// before the fetch resolves, and must never be treated as the source of truth.
export const CATEGORIES_FALLBACK = [
  { id: "tech", label: "Tech" },
  { id: "home", label: "Home" },
  { id: "fashion", label: "Fashion" },
  { id: "beauty", label: "Beauty" },
  { id: "fitness", label: "Fitness" },
  { id: "food", label: "Food" },
  { id: "travel", label: "Travel" },
] as const;
