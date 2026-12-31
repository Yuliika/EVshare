// Київський час і переведення годинника
import { expect, test } from 'vitest'
import { addDays, fromLocal, toLocal, weekday } from '../src/clock.js'

test('зимовий і літній час', () => {
  expect(fromLocal('2027-01-15', 12 * 60)?.toISOString()).toBe('2027-01-15T10:00:00.000Z')
  expect(fromLocal('2027-07-15', 12 * 60)?.toISOString()).toBe('2027-07-15T09:00:00.000Z')
  expect(toLocal(new Date('2027-07-15T22:30:00Z'))).toEqual({ day: '2027-07-16', minutes: 90 })
})

test('навесні години 3:00–4:00 не існує', () => {
  expect(fromLocal('2027-03-28', 3 * 60 + 30)).toBeNull()
  expect(fromLocal('2027-03-28', 4 * 60)?.toISOString()).toBe('2027-03-28T01:00:00.000Z')
})

test('восени з двох однакових годин беремо першу', () => {
  expect(fromLocal('2027-10-31', 3 * 60)?.toISOString()).toBe('2027-10-31T00:00:00.000Z')
})

test('дні тижня й додавання днів', () => {
  expect(weekday('2027-03-14')).toBe(0) // неділя
  expect(addDays('2027-03-01', -1)).toBe('2027-02-28')
})
