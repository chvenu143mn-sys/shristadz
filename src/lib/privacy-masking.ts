// Shared sensitive-field masking attributes for session-replay SDKs.
//
// These attributes are applied to authentication/security inputs so neither
// PostHog nor Microsoft Clarity can capture the typed value or the element's
// content. They are the SDK-defined privacy hooks:
//   - PostHog: data-ph-no-capture (element + descendants excluded from capture)
//   - Clarity: data-clarity-mask (mask element + descendants; never unmask)
//
// Never add data-clarity-unmask / data-ph-* capture re-enablers here or on any
// authentication surface.
export const MASK_SENSITIVE_FIELDS = {
  "data-ph-no-capture": "",
  "data-clarity-mask": "",
} as const;
