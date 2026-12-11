/** Accounts mode (Clerk) is on when both keys are present; otherwise single-user password mode. */
export function clerkConfigured(): boolean {
  return Boolean(process.env.CLERK_SECRET_KEY && process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);
}
