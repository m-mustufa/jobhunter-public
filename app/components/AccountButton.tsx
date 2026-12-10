"use client";

import { UserButton } from "@clerk/nextjs";

/** Sign-out / account menu. Only shown in accounts (Clerk) mode. */
export default function AccountButton() {
  if (!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) return null;
  return <UserButton />;
}
