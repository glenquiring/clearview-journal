// Path: src/lib/themes.ts   Change type: NEW
// The palette system. Every color in the app comes from the active theme's
// CSS variables; components never hardcode a color.

import { AreaColor, ThemeName } from "./types";

interface Palette {
  label: string;
  description: string;
  bg: string;
  card: string;
  ink: string;
  sub: string;
  line: string;
  primary: string;
  onPrimary: string;
  accent: string;
  onAccent: string;
  accentSoft: string;
  warn: string;
  warnSoft: string;
  /** Screen header bands and the sidebar, and the text on them. */
  band: string;
  onBand: string;
  /** Area marker colors that are not primary/accent. */
  violet: string;
  amber: string;
  rose: string;
  sky: string;
}

const lightAreas = { violet: "#7A5CC2", amber: "#A66A00", rose: "#B83A5E", sky: "#1C6FA8" };

export const THEMES: Record<ThemeName, Palette> = {
  navy: {
    label: "Navy and teal", description: "ClearView house colors",
    bg: "#F4F6F8", card: "#FFFFFF", ink: "#14263A", sub: "#51606F", line: "#DCE2E8",
    primary: "#1F3A5F", onPrimary: "#FFFFFF", accent: "#0F766E", onAccent: "#FFFFFF",
    accentSoft: "#DDF1EE", warn: "#B42318", warnSoft: "#FCE9E6", band: "#1F3A5F", onBand: "#FFFFFF", ...lightAreas,
  },
  slate: {
    label: "Slate and amber", description: "Neutral with a warm accent",
    bg: "#F3F4F6", card: "#FFFFFF", ink: "#1F2933", sub: "#52606D", line: "#D9DEE3",
    primary: "#323F4B", onPrimary: "#FFFFFF", accent: "#9A4A06", onAccent: "#FFFFFF",
    accentSoft: "#FBEBD5", warn: "#B42318", warnSoft: "#FCE9E6", band: "#323F4B", onBand: "#FFFFFF", ...lightAreas,
  },
  forest: {
    label: "Forest", description: "Deep green and gold",
    bg: "#F3F6F1", card: "#FFFFFF", ink: "#1B2B21", sub: "#4F6156", line: "#D6DED4",
    primary: "#22543D", onPrimary: "#FFFFFF", accent: "#7A5200", onAccent: "#FFFFFF",
    accentSoft: "#F6ECCB", warn: "#B42318", warnSoft: "#FCE9E6", band: "#22543D", onBand: "#FFFFFF", ...lightAreas,
  },
  plum: {
    label: "Plum", description: "Purple and rose",
    bg: "#F7F4F8", card: "#FFFFFF", ink: "#2A1B33", sub: "#5E5066", line: "#E2D9E6",
    primary: "#4A2A5E", onPrimary: "#FFFFFF", accent: "#A1345F", onAccent: "#FFFFFF",
    accentSoft: "#F8DFE9", warn: "#B42318", warnSoft: "#FCE9E6", band: "#4A2A5E", onBand: "#FFFFFF", ...lightAreas,
  },
  contrast: {
    label: "High contrast", description: "Dark, for bright rooms and tired eyes",
    bg: "#0B0F14", card: "#161C24", ink: "#FFFFFF", sub: "#C4CCD6", line: "#3A4653",
    primary: "#FFD23F", onPrimary: "#0B0F14", accent: "#5EEAD4", onAccent: "#0B0F14",
    accentSoft: "#12312E", warn: "#FFB4AA", warnSoft: "#3A1512", band: "#22303F", onBand: "#FFFFFF",
    violet: "#C4B5FD", amber: "#FB923C", rose: "#FDA4AF", sky: "#7DD3FC",
  },
};

export const THEME_NAMES = Object.keys(THEMES) as ThemeName[];
export const AREA_COLORS: AreaColor[] = ["primary", "accent", "violet", "amber", "rose", "sky"];
const THEME_KEY = "cj_theme";

export function isThemeName(value: unknown): value is ThemeName {
  return typeof value === "string" && value in THEMES;
}

/** Theme remembered on this device, so the first paint is already in color. */
export function storedTheme(): ThemeName {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    return isThemeName(saved) ? saved : "navy";
  } catch {
    return "navy";
  }
}

export function applyTheme(name: ThemeName): void {
  const p = THEMES[name];
  const root = document.documentElement.style;
  const vars: Record<string, string> = {
    "--bg": p.bg, "--card": p.card, "--ink": p.ink, "--sub": p.sub, "--line": p.line,
    "--primary": p.primary, "--on-primary": p.onPrimary, "--accent": p.accent,
    "--on-accent": p.onAccent, "--accent-soft": p.accentSoft, "--warn": p.warn,
    "--warn-soft": p.warnSoft, "--band": p.band, "--on-band": p.onBand,
    "--area-primary": p.primary, "--area-accent": p.accent, "--area-violet": p.violet,
    "--area-amber": p.amber, "--area-rose": p.rose, "--area-sky": p.sky,
  };
  for (const [key, value] of Object.entries(vars)) root.setProperty(key, value);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", p.bg);
  try {
    localStorage.setItem(THEME_KEY, name);
  } catch {
    /* private browsing: the theme still applies for this visit */
  }
}

export const areaVar = (color: AreaColor): string => `var(--area-${color})`;
