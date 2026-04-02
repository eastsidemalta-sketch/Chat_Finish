"use client";

import { useRouter } from "next/navigation";

import { supabase } from "@/lib/supabase/client";

export function AdminSignOutButton() {
  const router = useRouter();

  async function signOut() {
    await supabase.auth.signOut();
    router.replace("/ad2min3k/login");
  }

  return (
    <button
      type="button"
      onClick={() => void signOut()}
      className="shrink-0 rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm font-medium text-neutral-800 shadow-sm transition hover:bg-neutral-50"
    >
      Esci
    </button>
  );
}
