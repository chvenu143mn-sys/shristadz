/**
 * Creator trust thresholds and their copy.
 *
 * Main app only: the admin drawer reads the same numbers from
 * `admin_creator_trust`'s payload, so this module is never copied into
 * `apps/admin` (the lib-fork rule).
 */

export const AUTO_PUBLISH_APPROVALS = 10;
export const STRIKE_WINDOW_DAYS = 90;
export const STRIKES_BEFORE_HOLD = 3;
export const HOLD_DAYS = 90;

export const TRUST_COPY = {
  eligible:
    "You're eligible for auto-publish. When the site-wide switch is on, new uploads that pass the automated risk scan and finish transcoding publish without a human reviewer — unless a re-upload match, suspension, or active upload hold applies.",
  progress: (n: number) =>
    `${n} of ${AUTO_PUBLISH_APPROVALS} consecutive approvals since your last strike.`,
  decay: `A strike stops counting toward a hold ${STRIKE_WINDOW_DAYS} days after it is recorded. It still resets your approval streak, and only new approvals rebuild it.`,
};
