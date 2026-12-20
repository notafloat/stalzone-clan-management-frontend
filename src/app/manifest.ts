import type { MetadataRoute } from "next";
import { THEME_COLORS } from "@/lib/theme";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Панель клана [MOZG] Zero Braincells",
    short_name: "MOZG",
    description:
      "Состав, журнал, отряды, КВ, карты и аукцион клана [MOZG] Zero Braincells в STALCRAFT",
    start_url: "/clan",
    scope: "/",
    display: "standalone",
    lang: "ru",
    background_color: THEME_COLORS.dark,
    theme_color: THEME_COLORS.dark,
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
