// Черга на об'єкт. Коли порт звільняється, його отримує перший, хто чекає:
// 10 хвилин порт тримається для нього, а потім переходить до наступного
import { addMinutes, toLocal } from './clock.js'
import { LATE_BOOKING_MINUTES, OFFER_MINUTES } from './config.js'
import { lock, query, transaction, update, type Tx } from './db.js'
import { findStation, findUser, loadStations, type Station, type WaitlistEntry } from './models.js'
import { notify } from './notifications.js'
import { connectorKey, log, slotsFor, type Viewer } from './rules.js'

// Порти, які підходять водієві та вільні на потрібний йому час
export async function freePorts(
  tx: Tx,
  stations: Station[],
  entry: Pick<WaitlistEntry, 'start_time' | 'connector_type'>,
  now: Date,
  viewer: Viewer,
) {
  const slots = await slotsFor(tx, stations, toLocal(entry.start_time).day, now, viewer)
  const ports = stations.flatMap((station) =>
    station.connectors
      .filter((item) => !entry.connector_type || item.type === entry.connector_type)
      .map((item) => ({
        station,
        connector: item.number,
        slot: slots
          .get(connectorKey(station.id, item.number))!
          .find((slot) => slot.start.getTime() === entry.start_time.getTime()),
      })),
  )
  return {
    exists: ports.some((port) => port.slot), // чи взагалі є такий слот у розкладі
    free: ports.filter((port) => port.slot?.free),
  }
}

// Один прохід черги (його запускає планувальник). Повертає, скільки портів запропоновано
export async function processWaitlist(now: Date): Promise<number> {
  // Не встигли за 10 хвилин, або час, на який чекали, уже минув
  await query(
    null,
    `UPDATE waitlist SET status = 'expired'
     WHERE (status = 'offered' AND offer_expires_at <= @now) OR (status = 'waiting' AND start_time <= @latest)`,
    { now, latest: addMinutes(now, -LATE_BOOKING_MINUTES) },
  )
  // Хто раніше став у чергу, той раніше отримає місце
  const waiting = await query<WaitlistEntry>(
    null,
    `SELECT * FROM waitlist WHERE status = 'waiting' ORDER BY created_at, id`,
  )
  let count = 0
  for (const entry of waiting) {
    const stations = await loadStations(null, 's.property_id = @id', { id: entry.property_id })
    const { free } = await freePorts(null, stations, entry, now, 'queue')
    for (const port of free) {
      if (await offer(entry, port.station.id, port.connector, now)) {
        count++
        break
      }
    }
  }
  return count
}

// Закріплює порт за водієм. false — порт устигли зайняти, спробуємо інший
async function offer(entry: WaitlistEntry, stationId: number, connector: number, now: Date): Promise<boolean> {
  return transaction(async (tx) => {
    // Той самий замок, що й під час бронювання: порт не дістанеться двом одразу
    await lock(tx, 'charging_stations', stationId)
    const { free } = await freePorts(tx, [(await findStation(tx, stationId))!], entry, now, 'queue')
    const fresh = await lock<WaitlistEntry>(tx, 'waitlist', entry.id)
    if (fresh?.status !== 'waiting' || !free.some((port) => port.connector === connector)) return false

    const until = addMinutes(now, OFFER_MINUTES)
    const latest = addMinutes(entry.start_time, LATE_BOOKING_MINUTES) // пізніше слот уже не забронювати
    await update(tx, 'waitlist', entry.id, {
      status: 'offered',
      station_id: stationId,
      connector_number: connector,
      offer_expires_at: until < latest ? until : latest,
    })
    await notify(tx, (await findUser(tx, entry.user_id))!, 'queueTurn', { station_id: stationId })
    await log(tx, 'waitlist_offered', { user_id: entry.user_id, station_id: stationId, connector_number: connector })
    return true
  })
}
