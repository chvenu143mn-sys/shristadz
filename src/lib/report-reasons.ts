export const REPORT_REASONS = [
  { id: "spam", label: "Spam" },
  { id: "inappropriate", label: "Inappropriate content" },
  { id: "harassment", label: "Harassment or bullying" },
  { id: "hate_speech", label: "Hate speech" },
  { id: "violence", label: "Violence or dangerous content" },
  { id: "sexual", label: "Sexual content" },
  { id: "misinformation", label: "Misinformation" },
  { id: "scam", label: "Scam or fraud" },
  { id: "copyright", label: "Copyright violation" },
  { id: "impersonation", label: "Impersonation" },
  { id: "spam", label: "Spam" },
  { id: "self_harm", label: "Self-harm or suicide" },
  { id: "illegal", label: "Illegal activities" },
  { id: "copyright", label: "Copyright violation" },
  { id: "other", label: "Other" },
] as const;

export type ReportReasonId = typeof REPORT_REASONS[number]["id"];

export function getReportReasonLabel(id: string): string {
  return REPORT_REASONS.find((r) => r.id === id)?.label ?? "Report";
}