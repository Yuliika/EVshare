import type { City, RouteApp, SettingsInput } from '../../api'
import { useAuth } from '../../auth/AuthContext'
import { SaveStatus } from '../../components/SaveStatus'
import { LANGUAGE_CODES, LANGUAGES } from '../../i18n'
import { THEMES, useSettings } from '../../settings/SettingsContext'
import { CITY_CODES } from '../../utils/cities'
import { ROUTE_APPS } from '../../utils/route'
import { useSaver } from '../../utils/useSaver'
import styles from './SettingsPage.module.css'

// Загальне: мова, тема, програма для маршруту, місто.
// Гість бачить лише мову й тему, вони зберігаються в браузері
export function GeneralSection() {
  const { t, theme, setTheme, language, setLanguage } = useSettings()
  const { user } = useAuth()
  const { saved, error, save } = useSaver()
  const saveForUser = (part: SettingsInput) => {
    if (user) save(part)
  }

  return (
    <>
      <fieldset className={`card ${styles.block}`}>
        <h3 id="theme-title">{t.settings.theme}</h3>
        <div className={styles.options} role="radiogroup" aria-labelledby="theme-title">
          {THEMES.map((item) => (
            <label key={item} className={styles.option}>
              <span className={styles.previews} aria-hidden="true">
                {/* data-theme вмикає кольори цієї теми лише всередині зразка */}
                {(item === 'auto' ? ['light', 'dark'] : [item]).map((colors) => (
                  <span key={colors} data-theme={colors} className={styles.preview}>
                    <span className={styles.previewCard}>
                      <span className={styles.previewButton} />
                      <span className={styles.previewDot} />
                    </span>
                  </span>
                ))}
              </span>
              <span className={styles.label}>
                <input
                  type="radio"
                  name="theme"
                  checked={theme === item}
                  onChange={() => {
                    setTheme(item)
                    saveForUser({ theme: item })
                  }}
                />
                {t.settings.themes[item]}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className={`card ${styles.block}`}>
        <h3 id="language-title">{t.settings.language}</h3>
        <div className={styles.options} role="radiogroup" aria-labelledby="language-title">
          {LANGUAGE_CODES.map((item) => (
            <label key={item} className={styles.option}>
              <span className={styles.label} lang={item}>
                <input
                  type="radio"
                  name="language"
                  checked={language === item}
                  onChange={() => {
                    setLanguage(item)
                    saveForUser({ language: item })
                  }}
                />
                {LANGUAGES[item].name}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {user && (
        <div className={`card ${styles.block}`}>
          <label className="field">
            {t.settings.routeApp}
            <select
              value={user.routeApp}
              onChange={(event) => save({ routeApp: event.target.value as RouteApp })}
            >
              {Object.entries(ROUTE_APPS).map(([code, name]) => (
                <option key={code} value={code}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            {t.settings.city}
            <select
              value={user.city}
              onChange={(event) => save({ city: event.target.value as City })}
            >
              {CITY_CODES.map((city) => (
                <option key={city} value={city}>
                  {t.settings.cities[city]}
                </option>
              ))}
            </select>
            <small>{t.settings.cityHint}</small>
          </label>
          <SaveStatus saved={saved} error={error} />
        </div>
      )}
    </>
  )
}
