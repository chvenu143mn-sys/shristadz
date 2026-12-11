// FONT INVARIANT: Bricolage Grotesque (display) + Instrument Sans (body)  -  next/font/google variables
// --font-display / --font-body via src/app/layout.tsx → sans[0]==var(--font-body) → globals.css + feednext.css,
// display[0]==var(--font-display) for headlines. Do NOT revert to system-primary; update DESIGN.md
// Typography invariant + typography.scale.test.ts + AGENTS.md if changing.
type FontSizeConfig = [string, { lineHeight: string; fontWeight?: string }];

export const typography = {
  fontFamily: {
    sans: [
      "var(--font-body)",
      "ui-sans-serif",
      "system-ui",
      "-apple-system",
      "BlinkMacSystemFont",
      "\"Segoe UI\"",
      "Roboto",
      "Helvetica",
      "Arial",
      "sans-serif",
    ],
    display: [
      "var(--font-display)",
      "ui-sans-serif",
      "system-ui",
      "-apple-system",
      "BlinkMacSystemFont",
      "\"Segoe UI\"",
      "Roboto",
      "sans-serif",
    ],
  },
  fontSize: {
    micro: ["12px", { lineHeight: "1.5", fontWeight: "600" }],      // Tags, labels
    label: ["13px", { lineHeight: "1.5", fontWeight: "600" }],      // Button text  
    caption: ["14px", { lineHeight: "1.4", fontWeight: "400" }],    // Meta info
    body: ["15px", { lineHeight: "1.5", fontWeight: "400" }],       // Body copy
    headline: ["16px", { lineHeight: "1.35", fontWeight: "700" }],  // Section headers
    title: ["18px", { lineHeight: "1.25", fontWeight: "700" }],     // Card titles
    display: ["24px", { lineHeight: "1.2", fontWeight: "700" }],    // Hero headlines (max 2 lines)
    displayLg: ["28px", { lineHeight: "1.15", fontWeight: "700" }], // Large hero headlines
  } as Record<string, FontSizeConfig>,
};
