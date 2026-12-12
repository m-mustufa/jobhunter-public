import { SignUp } from "@clerk/nextjs";
import AuthShell from "@/app/components/AuthShell";
import { clerkAppearance } from "@/lib/auth/clerkAppearance";

export const metadata = { title: "Create your account" };

export default function SignUpPage() {
  return (
    <AuthShell>
      <SignUp appearance={clerkAppearance} />
    </AuthShell>
  );
}
