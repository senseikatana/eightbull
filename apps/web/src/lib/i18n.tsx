import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { locales, translations, type Locale, type Messages } from './translations'

export { locales } from './translations'
export type { Locale } from './translations'

export const STORAGE_KEY = 'i18n.language'
const DEFAULT_LOCALE: Locale = 'es'

export function isLocale(value: string): value is Locale {
  return locales.includes(value as Locale)
}

function detectLocale(): Locale {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY)
    if (stored && isLocale(stored)) return stored
  } catch {
    // Sin almacenamiento: se usa la detección del navegador.
  }
  const browser = navigator.language.slice(0, 2).toLowerCase()
  return isLocale(browser) ? browser : DEFAULT_LOCALE
}

export type Translate = (key: keyof Messages, vars?: Record<string, string | number>) => string

type I18nContextValue = {
  locale: Locale
  setLocale: (locale: Locale) => void
  t: Translate
}

const I18nContext = createContext<I18nContextValue | null>(null)

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() => detectLocale())

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next)
    try {
      window.localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // Sin almacenamiento: el idioma vive en memoria.
    }
  }, [])

  useEffect(() => {
    document.documentElement.lang = locale
    const template = translations[locale]['meta.title'] ?? translations.es['meta.title']
    document.title = template
    const metaDescription = document.querySelector('meta[name="description"]')
    if (metaDescription) {
      metaDescription.setAttribute(
        'content',
        translations[locale]['meta.description'] ?? translations.es['meta.description'],
      )
    }
  }, [locale])

  const t = useCallback<Translate>(
    (key, vars) => {
      const template = translations[locale][key] ?? translations.es[key] ?? key
      if (!vars) return template
      return template.replace(/\{(\w+)\}/g, (match, name: string) =>
        name in vars ? String(vars[name]) : match,
      )
    },
    [locale],
  )

  const value = useMemo(() => ({ locale, setLocale, t }), [locale, setLocale, t])

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n(): I18nContextValue {
  const context = useContext(I18nContext)
  if (!context) {
    throw new Error('useI18n debe usarse dentro de I18nProvider')
  }
  return context
}
