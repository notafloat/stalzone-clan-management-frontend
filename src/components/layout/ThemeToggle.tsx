"use client";

import { Icon } from "@/components/ui/Icon";
import { DARK_MODE, LIGHT_MODE } from "@/components/ui/icons";
import { ICON_BUTTON } from "@/components/ui/styles";
import { chooseTheme, useTheme } from "@/lib/use-theme";

/** What choosing the other theme is called, and its icon. */
export function useOtherTheme() {
  const isDark = useTheme() !== "light";
  return {
    label: isDark ? "Светлая тема" : "Тёмная тема",
    icon: isDark ? LIGHT_MODE : DARK_MODE,
    choose: () => chooseTheme(isDark ? "light" : "dark"),
  };
}

/** In the compact window class it's in the account's menu instead. */
export function ThemeToggle() {
  const { label, icon, choose } = useOtherTheme();
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={choose}
      className={`${ICON_BUTTON} size-10 max-medium:hidden`}
    >
      <Icon path={icon} />
    </button>
  );
}
