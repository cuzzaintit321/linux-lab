import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Linux Lab | Living Study Guide",
    template: "%s | Linux Lab",
  },
  description:
    "Private Linux study notebook with source-linked draft review, searchable library, flashcards, self-rated quizzes, progress tracking, and JSON backup exports.",
  applicationName: "Linux Lab",
  keywords: [
    "Linux",
    "study guide",
    "flashcards",
    "knowledge management",
    "CLI",
  ],
  authors: [{ name: "Jason Paul Edwards" }],
  icons: {
    icon: "/favicon.svg",
  },
  openGraph: {
    title: "Linux Lab | Living Study Guide",
    description:
      "Your notes. Your knowledge. Verified by you. Source-linked flashcards and spaced-recall quizzes.",
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "Linux Lab | Living Study Guide",
    description: "Your notes. Your knowledge. Verified by you.",
  },
};

export const viewport: Viewport = {
  themeColor: "#28684f",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
