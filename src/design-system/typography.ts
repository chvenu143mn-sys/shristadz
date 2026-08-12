type FontSizeConfig = [string, { lineHeight: string; fontWeight?: string }];

export const typography = {
  fontFamily: {
    // SYSTEM FONTS ONLY (S1 Premium): no web fonts
    sans: [
      "-apple-system",           // macOS/iOS system font
      "BlinkMacSystemFont",      // Chrome on macOS
      "\"SF Pro Text\"",         // Apple SF Pro fallback
      "\"Segoe UI\"",            // Windows 10+
      "\"Helvetica Neue\"",      // macOS
      "Arial",                   // Fallback
      "sans-serif",              // Generic fallback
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

