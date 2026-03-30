import { signIn } from "@/lib/auth";

async function continueWithGoogle() {
  "use server";
  await signIn("google", { redirectTo: "/chat" });
}

export default function LoginPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 p-8">
      <h1 className="text-lg font-medium">Login</h1>
      <form action={continueWithGoogle}>
        <button type="submit">Continue with Google</button>
      </form>
    </main>
  );
}
