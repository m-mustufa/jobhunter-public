import { SignIn } from "@clerk/nextjs";
import AuthShell from "@/app/components/AuthShell";
import { clerkAppearance } from "@/lib/auth/clerkAppearance";

export const metadata = { title: "Sign in" };

export default function SignInPage() {
  return (
    <AuthShell>
      <SignIn appearance={clerkAppearance} />
    </AuthShell>
  );
}
