import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Pockify — Pakistan's AI-Ready Multi-Tenant Storefront Platform",
  description:
    "Launch your Pakistani Cash-on-Delivery storefront in minutes and get discovered by shoppers on Claude, ChatGPT, and MCP-compatible AI assistants.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        suppressHydrationWarning
        className="min-h-screen antialiased bg-slate-50 text-slate-900"
      >
        {children}
      </body>
    </html>
  );
}
