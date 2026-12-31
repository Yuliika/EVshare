import type { City, RouteApp, SettingsInput } from '../../api'
import { useAuth } from '../../auth/AuthContext'
import { OptionCard } from '../../components/OptionCard'
import { SaveStatus } from '../../components/SaveStatus'
import { LANGUAGE_CODES, LANGUAGES } from '../../i18n'
import { THEMES, useSettings } from '../../settings/SettingsContext'
import { CITY_CODES } from '../../utils/cities'
import { ROUTE_APPS } from '../../utils/route'
import { useSaver } from '../../utils/useSaver'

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
      <fieldset className="panel">
        <h3 id="theme-title">{t.settings.theme}</h3>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-3" role="radiogroup" aria-labelledby="theme-title">
          {THEMES.map((item) => (
            <OptionCard
              key={item}
              name="theme"
              checked={theme === item}
              onChange={() => {
                setTheme(item)
                saveForUser({ theme: item })
              }}
              text={t.settings.themes[item]}
            >
              <span className="flex" aria-hidden="true">
                {/* data-theme вмикає кольори цієї теми лише всередині зразка */}
                {(item === 'auto' ? ['light', 'dark'] : [item]).map((colors) => (
                  <span key={colors} data-theme={colors} className="flex-1 bg-page px-3 pt-3">
                    <span className="flex h-10.5 items-center justify-between gap-1.5 rounded-t-[7px] border border-b-0 border-line bg-card px-2.5">
                      <span className="h-3.5 w-[45%] rounded-sm bg-accent" />
                      <span className="size-2.75 rounded-full bg-accent-2" />
                    </span>
                  </span>
                ))}
              </span>
            </OptionCard>
          ))}
        </div>
      </fieldset>

      <fieldset className="panel">
        <h3 id="language-title">{t.settings.language}</h3>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-3" role="radiogroup" aria-labelledby="language-title">
          {LANGUAGE_CODES.map((item) => (
            <OptionCard
              key={item}
              name="language"
              checked={language === item}
              onChange={() => {
                setLanguage(item)
                saveForUser({ language: item })
              }}
              text={LANGUAGES[item].name}
              lang={item}
            />
          ))}
        </div>
      </fieldset>

      {user && (
        <div className="panel">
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
