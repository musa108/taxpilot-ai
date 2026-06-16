import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TaxPilot AI — Autonomous Tax Compliance Copilot for Nigeria",
  description:
    "TaxPilot AI is an autonomous Qwen-powered tax compliance assistant for Nigerian SMEs and individuals. Parse FIRS/LIRS notices, manage filing deadlines, draft objection letters, and automate compliance workflows.",
  keywords: [
    "Nigerian tax compliance",
    "FIRS",
    "LIRS",
    "VAT Nigeria",
    "Qwen AI agent",
    "AI tax assistant",
    "TaxPilot",
    "autopilot agent",
  ],
  openGraph: {
    title: "TaxPilot AI — Autonomous Tax Copilot",
    description:
      "AI-powered Nigerian tax compliance assistant — parse tax notices, auto-generate objection letters, and manage workflows.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
