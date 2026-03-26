"use client";

import { useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { signInWithGoogle, supabase } from "@/lib/supabase/client";

export default function Home() {
  useEffect(() => {
    const checkSession = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (session?.user) {
        window.location.href = "/reading";
      }
    };

    checkSession();
  }, []);

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F7F7F8] px-6">
      <div className="flex flex-col items-center">
        <h1 className="text-5xl sm:text-6xl font-semibold text-black tracking-tight mb-8">
          NORYA<span className="text-gray-400">.ai</span>
        </h1>

        <div className="w-full max-w-md bg-white rounded-2xl shadow-[0_10px_40px_rgba(0,0,0,0.08)] px-6 py-8 flex flex-col gap-6 text-center">
          
          {/* IMMAGINE */}
          <div className="relative mx-auto aspect-[3/4] w-full max-w-xs overflow-hidden rounded-2xl ring-1 ring-neutral-200">
            <Image
              src="/maga.jpg"
              alt=""
              fill
              className="object-cover"
              priority
            />
          </div>

          {/* TESTO */}
          <h2 className="text-3xl font-semibold text-neutral-900">
            Inizia la tua esperienza
          </h2>

          <p className="text-neutral-600">
            Accedi e inizia subito a usare Norya
          </p>

          <Link
            href="/reading"
            className="rounded-full bg-neutral-800 px-8 py-3.5 text-base font-semibold text-white shadow-lg"
          >
            Comenzar
          </Link>

          {/* BOTTONE */}
          <button
            onClick={async () => {
              await signInWithGoogle();
            }}
            className="rounded-full bg-neutral-800 px-8 py-3.5 text-base font-semibold text-white shadow-lg"
          >
            Comincia con Google
          </button>
        </div>
      </div>
    </main>
  );
}
