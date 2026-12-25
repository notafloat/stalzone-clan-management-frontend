export type Theme = "light" | "dark";

export const THEME_STORAGE_KEY = "theme";

/** What a phone paints around the page: the same as `surface` in `globals.css`. */
export const THEME_COLORS: Record<Theme, string> = {
  light: "#fff8f8",
  dark: "#181214",
};

/** The colours of `globals.css` made anew from another one. */
export type ColorScheme = {
  /** The colour they are made from, such as "#3f6bff". */
  seed: string;
  css: string;
  /** In place of `THEME_COLORS`. */
  surface: Record<Theme, string>;
};

/** Holds a `ColorScheme`, or nothing for the site's own colours. */
export const COLOR_SCHEME_STORAGE_KEY = "color-scheme";
export const COLOR_SCHEME_STYLE_ID = "color-scheme";

/** What `globals.css` is made from: acid pink. */
export const DEFAULT_SEED = "#ff1fa5";

/** Dark until the user chooses the light theme. */
export const THEME_SCRIPT = `(function () {
  var root = document.documentElement;
  var theme, scheme;
  try {
    theme = localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});
    scheme = JSON.parse(localStorage.getItem(${JSON.stringify(COLOR_SCHEME_STORAGE_KEY)}));
  } catch (error) {}
  if (theme !== "light") theme = "dark";
  root.dataset.theme = theme;
  var surface = ${JSON.stringify(THEME_COLORS)};
  if (scheme && scheme.css && scheme.surface) {
    var style = document.createElement("style");
    style.id = ${JSON.stringify(COLOR_SCHEME_STYLE_ID)};
    style.textContent = scheme.css;
    document.head.append(style);
    root.dataset.seed = scheme.seed;
    surface = scheme.surface;
  }
  var color = document.createElement("meta");
  color.name = "theme-color";
  color.content = surface[theme];
  document.head.append(color);
})();`;
