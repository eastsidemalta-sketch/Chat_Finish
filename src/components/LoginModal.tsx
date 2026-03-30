"use client";

import { supabase } from "@/lib/supabase/client";

type LoginModalProps = {
  isOpen: boolean;
  onClose: () => void;
};

export default function LoginModal({ isOpen, onClose }: LoginModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70"
      role="dialog"
      aria-modal="true"
      aria-labelledby="login-modal-title"
    >
      <div className="relative w-full max-w-sm rounded-2xl bg-neutral-900 p-6 text-center">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-3 top-3 flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-lg leading-none text-neutral-400 transition hover:bg-white/10 hover:text-neutral-100"
          aria-label="Cerrar"
        >
          ✕
        </button>
        <p
          id="login-modal-title"
          className="pr-8 text-[15px] leading-relaxed text-neutral-100"
        >
          Accede para continuar tu lectura ✨
        </p>
        <div className="mt-6 flex flex-col gap-2">
          <button
            type="button"
            onClick={async () => {
              const { error } = await supabase.auth.signInWithOAuth({
                provider: "google",
              });

              if (error) {
                console.error("Login error:", error.message);
              }
            }}
            className="cursor-pointer rounded-xl bg-white/10 px-4 py-3 text-sm font-medium text-neutral-100 ring-1 ring-white/15 transition hover:bg-white/15"
          >
            Continuar con Google
          </button>
          <button
            type="button"
            onClick={() => console.log("login clicked")}
            className="cursor-pointer rounded-xl bg-white/10 px-4 py-3 text-sm font-medium text-neutral-100 ring-1 ring-white/15 transition hover:bg-white/15"
          >
            Continuar con Facebook
          </button>
          <button
            type="button"
            onClick={() => console.log("login clicked")}
            className="cursor-pointer rounded-xl bg-white/10 px-4 py-3 text-sm font-medium text-neutral-100 ring-1 ring-white/15 transition hover:bg-white/15"
          >
            Continuar con Email
          </button>
        </div>
      </div>
    </div>
  );
}
