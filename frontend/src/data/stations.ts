// Тестові станції. Пізніше ці самі дані приходитимуть із сервера
import type { Language } from '../settings/SettingsContext'

export type ConnectorStatus = 'free' | 'charging' | 'reserved' | 'fault'

export interface Connector {
  id: number
  type: 'CCS2' | 'Type 2' | 'CHAdeMO'
  powerKw: number
  status: ConnectorStatus
}

export interface Station {
  id: number
  name: Record<Language, string>
  address: Record<Language, string>
  lat: number // широта
  lng: number // довгота
  pricePerKwh: number
  connectors: Connector[]
}

export const stations: Station[] = [
  {
    id: 1,
    name: { uk: 'Поділ', en: 'Podil' },
    address: { uk: 'вул. Нижній Вал', en: 'Nyzhnii Val St' },
    lat: 50.465,
    lng: 30.515,
    pricePerKwh: 16,
    connectors: [
      { id: 1, type: 'CCS2', powerKw: 120, status: 'free' },
      { id: 2, type: 'CCS2', powerKw: 120, status: 'charging' },
      { id: 3, type: 'Type 2', powerKw: 22, status: 'free' },
    ],
  },
  {
    id: 2,
    name: { uk: 'Печерськ', en: 'Pechersk' },
    address: { uk: 'бульв. Лесі Українки', en: 'Lesi Ukrainky Blvd' },
    lat: 50.428,
    lng: 30.529,
    pricePerKwh: 18.5,
    connectors: [
      { id: 4, type: 'CCS2', powerKw: 150, status: 'charging' },
      { id: 5, type: 'CHAdeMO', powerKw: 50, status: 'reserved' },
    ],
  },
  {
    id: 3,
    name: { uk: 'Шулявка', en: 'Shuliavka' },
    address: { uk: 'Берестейський просп.', en: 'Beresteiskyi Ave' },
    lat: 50.455,
    lng: 30.445,
    pricePerKwh: 14,
    connectors: [
      { id: 6, type: 'Type 2', powerKw: 22, status: 'free' },
      { id: 7, type: 'Type 2', powerKw: 22, status: 'reserved' },
      { id: 8, type: 'CCS2', powerKw: 60, status: 'fault' },
    ],
  },
  {
    id: 4,
    name: { uk: 'Лівобережна', en: 'Livoberezhna' },
    address: { uk: 'Броварський просп.', en: 'Brovarskyi Ave' },
    lat: 50.452,
    lng: 30.598,
    pricePerKwh: 15.5,
    connectors: [
      { id: 9, type: 'CCS2', powerKw: 90, status: 'free' },
      { id: 10, type: 'CCS2', powerKw: 90, status: 'free' },
      { id: 11, type: 'CHAdeMO', powerKw: 50, status: 'charging' },
    ],
  },
  {
    id: 5,
    name: { uk: 'Деміївка', en: 'Demiivka' },
    address: { uk: 'Голосіївський просп.', en: 'Holosiivskyi Ave' },
    lat: 50.405,
    lng: 30.517,
    pricePerKwh: 15,
    connectors: [{ id: 12, type: 'CCS2', powerKw: 60, status: 'fault' }],
  },
]

// Скільки конекторів станції зараз вільно
export function countFree(station: Station) {
  return station.connectors.filter((connector) => connector.status === 'free').length
}
