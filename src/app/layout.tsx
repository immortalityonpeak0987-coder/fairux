import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "FairUX — Dark-Pattern & WCAG Audit Studio",
  description:
    "Closed-loop autonomous agent that detects CCPA dark patterns and WCAG 2.1 AA violations, patches HTML, and verifies the fix.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-slate-950 text-slate-100 antialiased selection:bg-indigo-500/30 selection:text-indigo-200">
        {children}
      </body>
    </html>
  );
}
