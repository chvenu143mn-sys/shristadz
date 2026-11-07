-- 202611080003 — CMS content seed (published values for converted surfaces)
--
-- Mirrors the data applied via the admin API after migration 202611080002.
-- Keys are lowercase-dotted; values are the current shipped copy (fallbacks
-- match in src/lib/use-content.ts consumers). Edit via the admin CMS; this
-- seed only guarantees a baseline.

insert into public.cms_content (key, published_value, description) values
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

insert into public.cms_global_settings (key, value, description) values
  ('site.name', 'Getnayi', 'Website name'),
  ('site.tagline', 'Video-first product discovery', 'Tagline'),
  ('site.copyright', '© Getnayi', 'Footer copyright'),
  ('contact.support_email', 'support@getnayi.com', 'Support email'),
  ('seo.default_title', 'Getnayi — Product Discovery Through Video Reviews', 'Default SEO title'),
  ('seo.default_description', 'Shop what you discover through real product videos.', 'Default SEO description')
on conflict (key) do update set value = excluded.value, updated_at = now();

insert into public.cms_content (key, published_value, description) values
  ('footer.copyright', '© Getnayi', 'Footer copyright'),
  ('footer.terms_label', 'Terms', 'Footer link label'),
  ('footer.privacy_label', 'Privacy', 'Footer link label'),
  ('footer.cookies_label', 'Cookie Settings', 'Footer link label'),
  ('privacy.section.1.heading', 'What we collect', 'Privacy section heading'),
  ('privacy.section.1.para.1', 'Account basics: your email, display name, username, and profile photo if you add one.', 'Privacy paragraph'),
  ('privacy.section.1.para.2', 'Why we ask for your email: we verify it at signup and use it for account security — password resets, two-step verification codes, and important notices about your account.', 'Privacy paragraph'),
  ('privacy.section.1.para.3', 'Your content: videos you upload, product links you attach, likes, comments, and follows.', 'Privacy paragraph'),
  ('privacy.section.1.para.4', 'Usage data: page views, video playback events, and crash diagnostics so we can fix problems.', 'Privacy paragraph'),
  ('privacy.section.2.heading', 'How we use it', 'Privacy section heading'),
  ('privacy.section.2.para.1', 'To run the service: show your feed, attribute your uploads, and personalize what you see.', 'Privacy paragraph'),
  ('privacy.section.2.para.2', 'To keep Getnayi safe: rate limiting, abuse detection, and moderation of reported content.', 'Privacy paragraph'),
  ('privacy.section.2.para.3', 'To protect your account: security emails such as password changes, verification links, and sign-in codes.', 'Privacy paragraph'),
  ('privacy.section.2.para.4', 'We never sell your personal data.', 'Privacy paragraph'),
  ('privacy.section.3.heading', 'Payments', 'Privacy section heading'),
  ('privacy.section.3.para.1', 'Phase 1 has no in-app checkout. Product links take you to external stores, and any purchase you make there is governed by that store''s policies. Payment details never touch our servers.', 'Privacy paragraph'),
  ('privacy.section.4.heading', 'Your choices', 'Privacy section heading'),
  ('privacy.section.4.para.1', 'Delete your account anytime from Settings → Account, or request an export or erasure by emailing privacy@getnayi.com.', 'Privacy paragraph'),
  ('privacy.section.4.para.2', 'Deletion has a 30-day grace window: your profile and content are hidden immediately and permanently removed when the window closes. You can cancel anytime during the window.', 'Privacy paragraph'),
  ('privacy.section.4.para.3', 'Where the law requires it — for security, legal or financial record-keeping — limited records are retained under our retention policy. They no longer identify you personally.', 'Privacy paragraph'),
  ('privacy.section.4.para.4', 'Cookie choices: essential session cookies keep you signed in; analytics cookies are optional.', 'Privacy paragraph')
on conflict (key) do nothing;
