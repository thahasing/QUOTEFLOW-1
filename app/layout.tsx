import type { Metadata, Viewport } from "next";
import "@fontsource-variable/schibsted-grotesk";
import "@fontsource/homemade-apple";
import "./globals.css";

export const metadata: Metadata = {
  title: "SignOff · Proposals your clients sign in one click",
  description: "Claude writes the proposal. SignOff hosts it, tracks it and collects the signature.",
};

export const viewport: Viewport = { themeColor: "#1f3a93", viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen font-sans">{children}</body>
    </html>
  );
}
