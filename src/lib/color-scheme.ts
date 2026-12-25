import {
  argbFromHex,
  Hct,
  hexFromArgb,
  TonalPalette,
} from "@material/material-color-utilities";
import type { ColorScheme } from "./theme";

type PaletteName =
  "primary" | "secondary" | "tertiary" | "neutral" | "neutralVariant";

/** The palette of each role, and its tones in the dark and the light theme. */
const ROLES: Record<string, [PaletteName, number, number]> = {
  primary: ["primary", 80, 40],
  "on-primary": ["primary", 20, 100],
  "primary-container": ["primary", 30, 90],
  "on-primary-container": ["primary", 90, 30],
  secondary: ["secondary", 80, 40],
  "on-secondary": ["secondary", 20, 100],
  "secondary-container": ["secondary", 30, 90],
  "on-secondary-container": ["secondary", 90, 30],
  tertiary: ["tertiary", 80, 40],
  "on-tertiary": ["tertiary", 20, 100],
  "tertiary-container": ["tertiary", 30, 90],
  "on-tertiary-container": ["tertiary", 90, 30],
  surface: ["neutral", 6, 98],
  "surface-container-lowest": ["neutral", 4, 100],
  "surface-container-low": ["neutral", 10, 96],
  "surface-container": ["neutral", 12, 94],
  "surface-container-high": ["neutral", 17, 92],
  "surface-container-highest": ["neutral", 22, 90],
  "on-surface": ["neutral", 90, 10],
  "on-surface-variant": ["neutralVariant", 80, 30],
  outline: ["neutralVariant", 60, 47],
  "outline-variant": ["neutralVariant", 30, 80],
  "inverse-surface": ["neutral", 90, 20],
  "inverse-on-surface": ["neutral", 20, 95],
  "inverse-primary": ["primary", 40, 80],
};

/**
 * The colour roles made from one colour, the way those in `globals.css` are made from
 * `DEFAULT_SEED`. The colours that mean something (ranks, statuses, charts) aren't among them.
 *
 * Import this module only when a colour is chosen: the library takes about 20 KB.
 */
export function createColorScheme(seed: string): ColorScheme {
  const { hue, chroma, tone } = Hct.fromInt(argbFromHex(seed));
  // A grey seed makes a grey scheme.
  const palette = (atHue: number, maxChroma: number) =>
    TonalPalette.fromHueAndChroma(atHue, Math.min(maxChroma, chroma));
  const palettes: Record<PaletteName, TonalPalette> = {
    primary: palette(hue, chroma),
    secondary: palette(hue, 16),
    tertiary: palette((hue + 60) % 360, 24),
    neutral: palette(hue, 5),
    neutralVariant: palette(hue, 8),
  };
  // On dark, most colours are brightest below the usual tone of 80, and pale at it. Below 65 it
  // would be hard to read.
  const vivid = Math.min(80, Math.max(65, tone));
  const colorOf = (role: string, theme: "dark" | "light") => {
    const [name, dark, light] = ROLES[role];
    const usual = theme === "dark" ? dark : light;
    const isVivid = name === "primary" && usual === 80;
    return hexFromArgb(palettes[name].tone(isVivid ? vivid : usual));
  };
  // The clan's badge: the colour itself in both themes, as the usual tone of 90 leaves little of
  // most. Tones 50 apart are always readable.
  const badge = Math.min(90, Math.max(30, tone));
  const badgeText = badge < 50 ? 100 : Math.min(10, badge - 50);
  const fixed = `--md-sys-color-primary-fixed:${hexFromArgb(palettes.primary.tone(badge))};--md-sys-color-on-primary-fixed:${hexFromArgb(palettes.primary.tone(badgeText))}`;
  const declarations = (theme: "dark" | "light") =>
    Object.keys(ROLES)
      .map((role) => `--md-sys-color-${role}:${colorOf(role, theme)}`)
      .join(";");

  return {
    seed,
    // Twice `:root`, to win over `globals.css` wherever the browser has put that.
    css: `:root:root{${declarations("dark")};${fixed}}:root:root[data-theme="light"]{${declarations("light")}}`,
    surface: {
      dark: colorOf("surface", "dark"),
      light: colorOf("surface", "light"),
    },
  };
}
