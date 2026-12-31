import { Link } from 'react-router'
import type { Connector, ConnectorType, Property } from '../api'
import { useSettings } from '../settings/SettingsContext'
import { countFree, propertyPorts, stationState } from '../utils/stations'
import { useFormat } from '../utils/useFormat'
import { ConnectorIcon } from './ConnectorIcon'
import { PropertyArt } from './PropertyArt'
import { SpotList } from './SpotList'

interface Props {
  property: Property
  distance?: string // готовий текст, наприклад «1,2 км від вас»
  // На мапі натискання вибирає об'єкт і показує його місця, а не відкриває сторінку
  selected?: boolean
  onSelect?: () => void
}

// Колір напису й кружечка перед ним (несправність — порожній кружечок)
const STATE_COLOR = {
  free: 'text-ok-text before:border-ok before:bg-ok',
  busy: 'text-danger-text before:border-danger before:bg-danger',
  fault: 'text-muted before:border-danger',
  closed: 'text-muted before:border-control before:bg-control',
}

// Картка об'єкта: малюнок, вільні порти, ціна, конектори, відстань
export function PropertyCard({ property, distance, selected = false, onSelect }: Props) {
  const { t, local } = useSettings()
  const format = useFormat()
  const all = propertyPorts(property)
  const state = stationState(all)
  const prices = [...new Set(property.stations.map((station) => station.pricePerKwh))]
  const types = [...new Set(all.connectors.map((connector) => connector.type))]

  const stateText = {
    free: `${t.station.free} ${countFree(all)} ${t.station.of} ${all.connectors.length}`,
    busy: t.map.busy,
    fault: t.station.status.fault,
    closed: t.station.status.closed,
  }[state]

  return (
    <article className={`card relative flex flex-col overflow-hidden transition-[border-color,box-shadow] has-[h3>:focus-visible]:outline-3 has-[h3>:focus-visible]:outline-offset-2 has-[h3>:focus-visible]:outline-link ${
        selected ? 'border-accent ring-2 ring-accent' : 'hover:border-control hover:shadow-pop'
      }`}>
      <div className="relative min-h-26 before:block before:pt-[28.75%]">
        <PropertyArt id={property.id} type={property.type} />
        <span
          className={`absolute start-3 top-3 inline-flex items-center gap-2 rounded-full bg-card px-2.75 py-0.75 text-sm font-semibold before:size-2.5 before:rounded-full before:border-2 ${STATE_COLOR[state]}`}
        >
          {stateText}
        </span>
      </div>

      <div className="flex flex-1 flex-col px-4.5 pt-4 pb-4.5">
        <h3>
          {onSelect ? (
            <button type="button" className="cursor-pointer text-start text-ink no-underline after:absolute after:inset-0 focus-visible:outline-none" aria-expanded={selected} onClick={onSelect}>
              {local(property.name)}
            </button>
          ) : (
            <Link to={`/properties/${property.id}`} className="cursor-pointer text-start text-ink no-underline after:absolute after:inset-0 focus-visible:outline-none">
              {local(property.name)}
            </Link>
          )}
        </h3>
        <p className="text-muted mt-0.75 text-md">{local(property.address)}</p>

        <p className="my-3 flex flex-wrap items-baseline gap-x-4.5 gap-y-0.75 text-md text-muted">
          <span>
            {prices.length > 1 && `${t.map.powerFrom} `}
            <strong className="text-lg text-ink">{format.price(Math.min(...prices))}</strong> {t.station.perKwh}
          </span>
          {distance && <span>{distance}</span>}
          {property.accessMode === 'members' && <span>{t.property.members}</span>}
        </p>

        <div className="mt-auto flex flex-wrap items-center justify-between gap-3">
          <ul className="flex flex-wrap gap-1.5" aria-label={t.stationPage.connectors}>
            {types.map((type) => (
              <TypeChip key={type} type={type} connectors={all.connectors} />
            ))}
          </ul>
          {onSelect && (
            <Link
              to={`/properties/${property.id}`}
              className="button relative grow"
              aria-label={`${t.property.open}: ${local(property.name)}`}
            >
              {t.property.open}
            </Link>
          )}
        </div>
        {selected && (
          <div className="relative mt-4">
            <SpotList stations={property.stations} />
          </div>
        )}
      </div>
    </article>
  )
}

// Тип конектора: малюнок, назва й скільки таких вільно
function TypeChip({ type, connectors }: { type: ConnectorType; connectors: Connector[] }) {
  const { t } = useSettings()
  const same = connectors.filter((connector) => connector.type === type)
  const free = same.filter((connector) => connector.status === 'free').length

  return (
    <li className={`inline-flex items-center gap-1.5 rounded-lg border border-line py-1 ps-1.5 pe-2 text-sm ${free ? 'text-ink [&_svg]:text-ok-text' : 'text-muted'}`}>
      <ConnectorIcon type={type} />
      <bdi>{type}</bdi>
      <span aria-hidden="true" dir="ltr">
        {free}/{same.length}
      </span>
      <span className="sr-only">
        {t.station.free} {free} {t.station.of} {same.length}
      </span>
    </li>
  )
}
