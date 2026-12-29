import type { Dictionary } from './uk'

// Англійські написи. Ключі ті самі, що й в uk.ts
export const en: Dictionary = {
  nav: {
    main: 'Main menu',
    openMenu: 'Open menu',
    closeMenu: 'Close menu',
    skip: 'Skip to content',
  },
  pages: {
    home: 'Home',
    map: 'Station map',
    station: 'Station page',
    booking: 'Booking',
    charging: 'Charging',
    bookings: 'My bookings',
    owner: 'Owner dashboard',
    admin: 'Admin panel',
    login: 'Log in',
    profile: 'Profile',
    settings: 'Settings',
    howItWorks: 'How it works',
    notFound: 'Page not found',
  },
  home: {
    title: 'Drive to a free charger, not to a queue',
    lead: 'See which connectors are free right now and book a slot while you are on your way. We will hold it for 5 minutes.',
    findStation: 'Find a station',
    schemeLabel: 'Schematic map of Kyiv with stations. Select a station to see its details',
    schemeNote: 'The number on a pin shows how many connectors are free. Test data.',
    openStation: 'Open station',
    freeNow: 'Free right now',
    allStations: 'All stations on the map',
    stepsTitle: 'From search to charging',
    steps: [
      {
        title: 'Choose a station',
        text: 'The map shows connector type, power, price and whether it is free.',
      },
      {
        title: 'Book a slot',
        text: 'The connector is yours for 5 minutes. A timer shows how much time is left.',
      },
      {
        title: 'Charge',
        text: 'Plug in and follow energy, power and cost in real time.',
      },
    ],
    ownerTitle: 'Do you own a charging station?',
    ownerText: 'Add it to EVshare, set your price and monitor its connectors in the owner dashboard.',
  },
  station: {
    free: 'Free',
    of: 'of',
    kw: 'kW',
    perKwh: '₴/kWh',
    status: {
      free: 'Free',
      charging: 'Charging',
      reserved: 'Reserved',
      fault: 'Out of order',
    },
  },
  settings: {
    lead: 'Changes apply immediately and are saved in this browser.',
    theme: 'Theme',
    language: 'Language',
    themes: { dark: 'Dark', light: 'Light', night: 'Blue night' },
  },
  stub: {
    text: 'This page is still in progress. It will appear at one of the next stages.',
  },
  notFound: {
    text: 'The address may be mistyped, or the page may have moved.',
  },
  goHome: 'Go to home page',
  footer: 'Student project. Stations and prices are test data.',
}
