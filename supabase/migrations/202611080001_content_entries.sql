-- 202611080001 — Content entries (headless CMS for user-facing text)
--
-- Enables editing every user-facing string from the admin app without a
-- redeploy. Layout/styling/components/logic/authorization deliberately stay in
-- code; this table only carries text/media references.
--
-- Read model: public SELECT (anon + authenticated) so server and client can
-- fetch copy at runtime. Write model: admin app (service-role client) only —
-- no RLS write policy for end users, and no anon writes.

create table if not exists public.content_entries (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key ~ '^[a-z0-9][a-z0-9._-]{2,120}$'),
  value text not null default '',
  description text,
  updated_at timestamptz not null default now()
);

alter table public.content_entries enable row level security;

drop policy if exists content_entries_read_all on public.content_entries;
create policy content_entries_read_all on public.content_entries
  for select to anon, authenticated
  using (true);

-- Seed: the first converted surfaces (consent + cookie policy).
insert into public.content_entries (key, value, description) values
  ('consent.dialog.title', 'Your privacy choices', 'Consent dialog heading'),
  ('consent.dialog.intro', 'We use cookies and similar tools to run Getnayi and understand how it is used. Choose what you allow — you can change this any time in Settings.', 'Consent dialog intro'),
  ('consent.necessary.signin.title', 'Sign-in & security', 'Necessary category title'),
  ('consent.necessary.signin.reason', 'Keeps you signed in and blocks fake accounts.', 'Necessary category reason'),
  ('consent.necessary.choices.title', 'Remembering your choices', 'Necessary category title'),
  ('consent.necessary.choices.reason', 'Stores exactly the cookie choices you make here.', 'Necessary category reason'),
  ('consent.necessary.running.title', 'Keeping the app running', 'Necessary category title'),
  ('consent.necessary.running.reason', 'Supports essential page functionality and video playback. Your viewing history is saved to your account.', 'Necessary category reason'),
  ('consent.necessary.locked', 'Strictly necessary — always on', 'Locked necessary label'),
  ('consent.pref.analytics', 'Analytics', 'Analytics purpose label'),
  ('consent.pref.replay', 'Session replay', 'Replay purpose label'),
  ('consent.actions.accept_all', 'Accept all', 'Primary banner action'),
  ('consent.actions.save_choices', 'Save choices', 'Banner action'),
  ('consent.actions.reject_all', 'Reject all', 'Banner action'),
  ('consent.fine.settings', 'Settings', 'Footer link'),
  ('consent.fine.privacy_policy', 'Privacy policy', 'Footer link'),
  ('consent.fine.separator', '·', 'Footer link separator'),
  ('consent.close.label', 'Close', 'Close button aria-label'),
  ('consent.notice.guest', 'Your choice could not be saved permanently on this device. It applies only for this session.', 'Storage-failure notice (guest)'),
  ('consent.notice.authenticated', 'Your choice was saved to your account, but could not be stored on this device.', 'Storage-failure notice (signed-in)'),
  ('consent.notice.failed', 'Your choice could not be saved. Optional tracking remains disabled.', 'Storage-failure notice (both failed)'),
  ('consent.error.save', 'Could not record your choices. Please try again.', 'Save error'),
  ('cookiepolicy.title', 'Cookie Policy', 'Cookie Policy page H1'),
  ('cookiepolicy.subtitle', 'Your choices apply immediately and, when you''re signed in, are stored on your account.', 'Cookie Policy subtitle'),
  ('cookiepolicy.pending_version_note', 'A published Cookie & Tracking Policy version will be shown here when approved.', 'Cookie Policy version note'),
  ('cookiepolicy.category.essential.name', 'Strictly necessary', 'Category name'),
  ('cookiepolicy.category.essential.desc', 'Required for the app to work. Always on.', 'Category description'),
  ('cookiepolicy.category.analytics.name', 'Analytics', 'Category name'),
  ('cookiepolicy.category.analytics.desc', 'Usage statistics that show what needs improving. Set only after you allow analytics.', 'Category description'),
  ('cookiepolicy.category.replay.name', 'Session replay', 'Category name'),
  ('cookiepolicy.category.replay.desc', 'Recorded sessions that help us fix bugs. Set only after you allow session replay. Session replay is currently disabled app-wide; you will be notified if this changes.', 'Category description'),
  ('cookiepolicy.category.local.name', 'Local storage (consent)', 'Category name'),
  ('cookiepolicy.category.local.desc', 'Stored in your browser only — never sent to a third party.', 'Category description'),
  ('cookiepolicy.disabled_tag', 'Disabled', 'Disabled tag'),
  ('cookiepolicy.other_storage.title', 'Other browser storage', 'Section heading'),
  ('cookiepolicy.other_storage.intro', 'Getnayi also stores certain preferences and application information in your browser, such as recent searches, installation status and consent preferences. These technologies are separate from HTTP cookies. Their use depends on their purpose and applicable privacy requirements.', 'Section intro'),
  ('cookiepolicy.export', 'Export Settings', 'Export button'),
  ('cookiepolicy.faq.title', 'Frequently Asked Questions', 'FAQ heading'),
  ('cookiepolicy.questions.title', 'Questions?', 'Contact heading'),
  ('cookiepolicy.questions.body', 'Contact privacy@getnayi.com for cookie-related inquiries.', 'Contact body')
on conflict (key) do nothing;
