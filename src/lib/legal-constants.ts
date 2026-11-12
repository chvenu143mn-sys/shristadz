// Client-safe legal constants (no "server-only" guard — imported by both
// server actions and client signup forms).

/** India DPDP Act, 2023: under 13 cannot sign up (s.9 child + COPPA floor). */
export const MIN_SIGNUP_AGE = 13;
/** India DPDP Act, 2023: under 18 is a child, requires guardian consent. */
export const ADULT_AGE = 18;
