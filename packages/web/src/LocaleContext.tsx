import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { fetchConfig, saveHubConfig } from "./api";
import { messages, type Locale, type Messages } from "./i18n";

interface LocaleContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: Messages;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("ru");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    void fetchConfig()
      .then((cfg) => setLocaleState(cfg.locale ?? "ru"))
      .finally(() => setReady(true));
  }, []);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    void saveHubConfig({ locale: next }).catch(() => {
      /* keep UI locale even if persist fails */
    });
  }, []);

  const value = useMemo(
    () => ({
      locale,
      setLocale,
      t: messages[locale],
    }),
    [locale, setLocale],
  );

  if (!ready) {
    return (
      <div className="app-loading muted">{messages.ru.loading}</div>
    );
  }

  return (
    <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
  );
}

export function useLocale(): LocaleContextValue {
  const ctx = useContext(LocaleContext);
  if (!ctx) {
    throw new Error("useLocale must be used within LocaleProvider");
  }
  return ctx;
}

export function useT(): Messages {
  return useLocale().t;
}
