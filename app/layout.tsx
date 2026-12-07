import type { Metadata } from "next";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/noto-sans-kr";
import "lxgw-wenkai-webfont/lxgwwenkai-light.css";
import "lxgw-wenkai-webfont/lxgwwenkai-regular.css";
import "lxgw-wenkai-webfont/lxgwwenkai-bold.css";
import "./cwe-fonts.css";
import "./globals.css";
import "./classroom/classroom.css";

export const metadata: Metadata = {
  title: "Chinesewithease | 汉语拼音在线学习",
  description:
    "A trilingual Mandarin pinyin learning app with AI voice playback, pinyin lessons, number games, local progress, and Supabase account readiness.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
