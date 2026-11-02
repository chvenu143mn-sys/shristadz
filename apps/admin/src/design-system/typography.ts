type FontSizeConfig = [string, { lineHeight: string; letterSpacing?: string; fontWeight?: string }];

// FONT INVARIANT: Geist Sans premium  -  next/font/google Geist variable --font-geist-sans via src/app/layout.tsx → sans[0]==var(--font-geist-sans). Keep in sync with main app src/design-system/typography.ts
export const typography = {
  fontFamily: {
    sans: [
      "var(--font-geist-sans)",
      "ui-sans-serif",
      "system-ui",
      "-apple-system",
      "BlinkMacSystemFont",
      "'Segoe UI'",
      "Roboto",
      "Helvetica",
      "Arial",
      "sans-serif",
    ],
  },
  fontSize: {
    micro: ["12px", { lineHeight: "1.3", fontWeight: "600" }],
    caption: ["12.5px", { lineHeight: "1.4", fontWeight: "500" }],
    label: ["13px", { lineHeight: "1.4", fontWeight: "600" }],
    body: ["14px", { lineHeight: "1.45", fontWeight: "500" }],
    headline: ["15px", { lineHeight: "1.4", fontWeight: "700" }],
    title: ["17px", { lineHeight: "1.35", fontWeight: "700" }],
    display: ["24px", { lineHeight: "1.2", fontWeight: "700" }],
  } as Record<string, FontSizeConfig>,
};
