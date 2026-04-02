"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from "react";

import type { AppLocale } from "@/lib/i18n/config";
import {
  FALLBACK_LOCALE,
  LOCALE_STORAGE_KEY,
  browserDefaultLocale,
  browserListsItalian,
  normalizeLocale,
  readStoredLocaleSync,
} from "@/lib/i18n/config";
import { detectLocaleFromUserText } from "@/lib/i18n/detect-language";
import { supabase } from "@/lib/supabase/client";

type LocaleContextValue = {
  locale: AppLocale;
  /** `true` dopo il primo useLayoutEffect che sincronizza storage/browser (evita fetch intro con locale ancora `en`). */
  localeReady: boolean;
  /** Imposta lingua salvata (localStorage). */
  setLocale: (next: AppLocale) => void;
  /** Override da primo messaggio (se rilevabile). */
  tryLocaleFromUserText: (text: string) => void;
};

const LocaleContext = createContext<LocaleContextValue | null>(null);

export function LocaleProvider({ children }: { children: React.ReactNode }) {
  /**
   * Stesso valore su server e primo render client (evita hydration mismatch).
   * La lingua reale (browser / storage) arriva subito dopo in useLayoutEffect.
   */
  const [locale, setLocaleState] = useState<AppLocale>(FALLBACK_LOCALE);
  const [localeReady, setLocaleReady] = useState(false);

  /**
   * Aggiorna lingua in stato e DOM.
   * `persist === true`: scrive `norya_locale` (scelta esplicita o dopo cambio in chat).
   * `persist === false`: solo browser / primo avvio senza preferenza salvata — non scrive storage.
   */
  const applyLocalLocale = useCallback((next: AppLocale, persist = true) => {
    setLocaleState(next);
    if (persist) {
      try {
        localStorage.setItem(LOCALE_STORAGE_KEY, next);
      } catch {
        // ignore
      }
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

  /**
   * 1) `norya_locale` se presente (dopo cambio lingua in chat) 2) altrimenti browser.
   * Non usiamo `user_metadata.locale` qui. useLayoutEffect riduce flash rispetto a useEffect.
   */
  useLayoutEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- sync iniziale da storage / navigator */
    const stored = readStoredLocaleSync();
    const browser = browserDefaultLocale();
    if (stored !== null) {
      // `en` in storage ma browser con italiano (primaria o in `navigator.languages`).
      if (stored === "en" && (browser === "it" || browserListsItalian())) {
        applyLocalLocale("it", true);
      } else {
        applyLocalLocale(stored, true);
      }
    } else {
      let initial = browser;
      if (initial === "en" && browserListsItalian()) {
        initial = "it";
      }
      applyLocalLocale(initial, false);
    }
    setLocaleReady(true);
    /* eslint-enable react-hooks/set-state-in-effect */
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
    () => ({
      locale,
      localeReady,
      setLocale,
      tryLocaleFromUserText,
    }),
    [locale, localeReady, setLocale, tryLocaleFromUserText],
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
