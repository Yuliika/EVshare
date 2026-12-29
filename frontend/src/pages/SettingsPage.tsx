import { api } from '../api'
import { LANGUAGES, THEMES, useSettings } from '../settings/SettingsContext'
import styles from './SettingsPage.module.css'

// Кожну мову підписуємо нею самою, щоб її легко було впізнати
const languageNames = { uk: 'Українська', en: 'English' }

// Налаштування: вибір теми й мови
export function SettingsPage() {
  const { t, theme, setTheme, language, setLanguage } = useSettings()

  async function resetData() {
    if (!confirm(t.settings.confirmReset)) return
    await api.resetDemoData()
    location.reload() // відкриваємо сайт наново вже з початковими даними
  }

  return (
    <div className="container page">
      <title>{`EVshare: ${t.pages.settings}`}</title>
      <h1>{t.pages.settings}</h1>
      <p className={`muted ${styles.lead}`}>{t.settings.lead}</p>

      <fieldset className={styles.group}>
        <legend>{t.settings.theme}</legend>
        <div className={styles.options}>
          {THEMES.map((item) => (
            <label key={item} className={styles.option}>
              {/* data-theme вмикає кольори цієї теми лише всередині зразка */}
              <span data-theme={item} className={styles.preview} aria-hidden="true">
                <span className={styles.previewCard}>
                  <span className={styles.previewButton} />
                  <span className={styles.previewDot} />
                </span>
              </span>
              <span className={styles.label}>
                <input
                  type="radio"
                  name="theme"
                  checked={theme === item}
                  onChange={() => setTheme(item)}
                />
                {t.settings.themes[item]}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className={styles.group}>
        <legend>{t.settings.language}</legend>
        <div className={styles.options}>
          {LANGUAGES.map((item) => (
            <label key={item} className={styles.option}>
              <span className={styles.label} lang={item}>
                <input
                  type="radio"
                  name="language"
                  checked={language === item}
                  onChange={() => setLanguage(item)}
                />
                {languageNames[item]}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <section className={styles.group}>
        <h2 className={styles.demoTitle}>{t.settings.demo}</h2>
        <p className={`muted ${styles.demoText}`}>{t.settings.demoText}</p>
        <button type="button" className="button button--outline" onClick={resetData}>
          {t.settings.reset}
        </button>
      </section>
    </div>
  )
}
