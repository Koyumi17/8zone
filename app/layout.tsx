import type { Metadata } from "next";
import { DM_Serif_Display, DM_Sans } from "next/font/google";
import "./globals.css";
import NavBar from "@/components/NavBar";
import { ToastProvider } from "@/components/ToastProvider";
import { ConfirmModalProvider } from "@/components/ConfirmModal";
import { AuthProvider } from "@/lib/AuthContext";

const dmSerifDisplay = DM_Serif_Display({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-heading",
});

const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-body",
});

export const metadata: Metadata = {
  title: "8zone Creative Platform",
  description: "八邦官方文献的下载与论坛Web",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh">
      <head>
        {/* Preconnect to Supabase for faster API/Storage requests */}
        <link rel="preconnect" href="https://eogtrhxzulronvldofon.supabase.co" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://eogtrhxzulronvldofon.supabase.co" />
      </head>
      <body className="antialiased">
        <ToastProvider>
          <ConfirmModalProvider>
            <AuthProvider>
              <NavBar />
              <main className="min-h-screen">
                {children}
              </main>
            </AuthProvider>
          </ConfirmModalProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
