import type { Metadata } from "next";
import { DM_Sans, Newsreader } from "next/font/google";
import "./globals.css";
import AppShell from "@/components/AppShell";
import { ToastProvider } from "@/components/ToastProvider";
import { ConfirmModalProvider } from "@/components/ConfirmModal";
import { AuthProvider } from "@/lib/AuthContext";

const newsreader = Newsreader({
  subsets: ["latin"],
  style: ["normal", "italic"],
  variable: "--font-newsreader",
  display: "swap",
});

const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-dm-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "8zone Creative Platform",
  description: "8zone 文献站：论坛、下载、公告与创作档案",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh" className={`${newsreader.variable} ${dmSans.variable}`}>
      <head>
        {/* Preconnect to Supabase for faster API/Storage requests */}
        <link rel="preconnect" href="https://eogtrhxzulronvldofon.supabase.co" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://eogtrhxzulronvldofon.supabase.co" />
      </head>
      <body className="antialiased">
        <ToastProvider>
          <ConfirmModalProvider>
            <AuthProvider>
              <AppShell>{children}</AppShell>
            </AuthProvider>
          </ConfirmModalProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
