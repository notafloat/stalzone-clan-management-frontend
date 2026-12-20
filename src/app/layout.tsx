import type { Metadata } from "next";
import { Google_Sans, JetBrains_Mono } from "next/font/google";
import { THEME_SCRIPT } from "@/lib/theme";
import "./globals.css";

const googleSans = Google_Sans({
  variable: "--font-google-sans",
  subsets: ["latin", "cyrillic"],
  // Next has no metrics for Google Sans, so it can't build an adjusted
  // fallback and warns on every build.
  adjustFontFallback: false,
  fallback: ["system-ui", "sans-serif"],
});

const jetBrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin", "cyrillic"],
});

export const metadata: Metadata = {
  title: "Панель клана [MOZG] Zero Braincells",
  description:
    "Состав, журнал и отряды клана [MOZG] Zero Braincells в STALCRAFT",
  applicationName: "MOZG",
  appleWebApp: {
    title: "MOZG",
    statusBarStyle: "black-translucent",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="ru"
      suppressHydrationWarning
      className={`${googleSans.variable} ${jetBrainsMono.variable} h-full antialiased`}
    >
      <head>
        {/* Runs before the first paint, so the page never flashes in the wrong theme. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col bg-surface font-sans text-on-surface">
        {children}
      </body>
    </html>
  );
}
