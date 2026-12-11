import { locales, useI18n } from '../lib/i18n'

export function LanguageSwitcher() {
  const { locale, setLocale, t } = useI18n()

  return (
    <div className="language-switcher" role="group" aria-label={t('lang.etiqueta')}>
      {locales.map((code) => (
        <button
          key={code}
          type="button"
          className={code === locale ? 'is-active' : ''}
          aria-pressed={code === locale}
          onClick={() => setLocale(code)}
        >
          {code.toUpperCase()}
        </button>
      ))}
    </div>
  )
}
