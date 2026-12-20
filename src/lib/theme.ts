export type Theme = "light" | "dark";

export const THEME_STORAGE_KEY = "theme";

/** What a phone paints around the page: the same as `surface` in `globals.css`. */
export const THEME_COLORS: Record<Theme, string> = {
  light: "#fafaf3",
  dark: "#13140e",
};

/** Dark until the user chooses the light theme. */
export const THEME_SCRIPT = `(function () {
  var theme;
  try {
    theme = localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});
  } catch (error) {}
  if (theme !== "light") theme = "dark";
  document.documentElement.dataset.theme = theme;
  var color = document.createElement("meta");
  color.name = "theme-color";
  color.content = ${JSON.stringify(THEME_COLORS)}[theme];
  document.head.append(color);
})();`;
