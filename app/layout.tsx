import type { Metadata } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import { auth } from "@clerk/nextjs/server";
import StorageOwnerGuard from "@/app/components/StorageOwnerGuard";
import { clerkConfigured } from "@/lib/auth/mode";
import { LOCAL_USER_ID } from "@/lib/auth/localUser";
import "./globals.css";

const TITLE = "JobHunter — AI application agent";
const DESCRIPTION =
  "An AI agent that finds recommended jobs and tailors your CV to each one.";
const BANNER_PATH = "/jobhunter-ai-job-search-agent-banner.png";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"),
  title: TITLE,
  description: DESCRIPTION,
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: "/",
    siteName: "JobHunter",
    images: [{ url: BANNER_PATH, width: 1672, height: 941, alt: TITLE }],
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    images: [BANNER_PATH],
  },
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Who is looking at this page, from the server-side session.
  // Pages the middleware skips (the password-mode /login) have no session to read: treat as signed out.
  const userId = clerkConfigured() ? await auth().then((a) => a.userId).catch(() => null) : LOCAL_USER_ID;
  const page = (
    <html lang="en">
      <body>
        <StorageOwnerGuard userId={userId} />
        {children}
      </body>
    </html>
  );
  return clerkConfigured() ? <ClerkProvider>{page}</ClerkProvider> : page;
}
