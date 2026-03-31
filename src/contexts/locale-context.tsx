"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import type { AppLocale } from "@/lib/i18n/config";
import {
  FALLBACK_LOCALE,
  LOCALE_STORAGE_KEY,
  browserDefaultLocale,
  normalizeLocale,
} from "@/lib/i18n/config";
import { detectLocaleFromUserText } from "@/lib/i18n/detect-language";
import { supabase } from "@/lib/supabase/client";

type LocaleContextValue = {
  locale: AppLocale;
  /** Imposta lingua salvata (localStorage). */
  setLocale: (next: AppLocale) => void;
  /** Override da primo messaggio (se rilevabile). */
  tryLocaleFromUserText: (text: string) => void;
};

const LocaleContext = createContext<LocaleContextValue | null>(null);

export function LocaleProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<AppLocale>(FALLBACK_LOCALE);

  /** Solo stato + localStorage + html[lang] (nessun sync Supabase). */
  const applyLocalLocale = useCallback((next: AppLocale) => {
    setLocaleState(next);
    try {
      localStorage.setItem(LOCALE_STORAGE_KEY, next);
    } catch {
      // ignore
    }
    if (typeof document !== "undefined") {
      document.documentElement.lang = next;
    }
  }, []);

  /** Persiste anche in `user_metadata.locale` se c’è sessione. */
  const setLocale = useCallback(
    (next: AppLocale) => {
      applyLocalLocale(next);
      void supabase.auth.getUser().then(({ data: { user } }) => {
        if (!user) return;
        void supabase.auth.updateUser({
          data: { locale: next },
        });
      });
    },
    [applyLocalLocale],
  );

  const tryLocaleFromUserText = useCallback((text: string) => {
    const g = detectLocaleFromUserText(text);
    if (g) setLocale(g);
  }, [setLocale]);

  /** 1) user_metadata.locale 2) localStorage 3) browser */
  useEffect(() => {
    void supabase.auth.getUser().then(({ data: { user } }) => {
      const raw = user?.user_metadata as { locale?: unknown } | undefined;
      if (typeof raw?.locale === "string" && raw.locale.trim()) {
        applyLocalLocale(normalizeLocale(raw.locale));
        return;
      }
      try {
        const s = localStorage.getItem(LOCALE_STORAGE_KEY);
        if (s) {
          applyLocalLocale(normalizeLocale(s));
          return;
        }
      } catch {
        // ignore
      }
      applyLocalLocale(browserDefaultLocale());
    });
  }, [applyLocalLocale]);

  /** Dopo login: se il profilo non ha `locale`, copia da localStorage (ospiti → utente). */
  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event !== "SIGNED_IN") return;
      const user = session?.user;
      if (!user) return;
      const raw = user.user_metadata as { locale?: unknown } | undefined;
      if (typeof raw?.locale === "string" && raw.locale.trim()) return;
      try {
        const s = localStorage.getItem(LOCALE_STORAGE_KEY);
        if (!s) return;
        const l = normalizeLocale(s);
        void supabase.auth.updateUser({ data: { locale: l } });
      } catch {
        // ignore
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  const value = useMemo(
    () => ({ locale, setLocale, tryLocaleFromUserText }),
    [locale, setLocale, tryLocaleFromUserText],
  );

  return (
    <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
  );
}

export function useLocale(): LocaleContextValue {
  const c = useContext(LocaleContext);
  if (!c) {
    throw new Error("useLocale must be used within LocaleProvider");
  }
  return c;
}
