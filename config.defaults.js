/* Hub - defaults. A brand-new hub starts from these; the setup wizard saves the visitor's
   own answers on top (localStorage key hub_profile). Nothing personal belongs in this file:
   it is public on every host the app is deployed to.
   Packaging for a customer? Change the defaults here, never the visitor's data. */

// World clocks offered in setup: [city label, IANA time zone, [lat, lon] for its weather]
window.HUB_ZONES = [
  ['Los Angeles', 'America/Los_Angeles', [34.05, -118.24]], ['Denver', 'America/Denver', [39.74, -104.99]],
  ['Chicago', 'America/Chicago', [41.88, -87.63]], ['New York', 'America/New_York', [40.71, -74.01]],
  ['UTC', 'UTC', null], ['London', 'Europe/London', [51.51, -0.13]], ['Paris', 'Europe/Paris', [48.86, 2.35]],
  ['Dubai', 'Asia/Dubai', [25.2, 55.27]], ['Mumbai', 'Asia/Kolkata', [19.08, 72.88]],
  ['Tokyo', 'Asia/Tokyo', [35.68, 139.65]], ['Sydney', 'Australia/Sydney', [-33.87, 151.21]]
];

// Accent colours offered in setup: [main, deep]. They replace --aqua / --aqua-deep in hub.css.
window.HUB_ACCENTS = {
  aqua: ['#4DD0C4', '#2FB8AC'],
  sky: ['#6FC3FF', '#4AA6E8'],
  violet: ['#B49BFF', '#8F74F0'],
  rose: ['#FF94BE', '#EB6FA0'],
  amber: ['#FFB06B', '#EB924A'],
  lime: ['#A6EC72', '#7FCC4E']
};

// Background presets offered in setup (hub.css has a body.bg-<key> rule for each).
window.HUB_BACKGROUNDS = {
  aurora: 'Aurora',
  ocean: 'Ocean',
  dusk: 'Dusk',
  plain: 'Plain',
  custom: 'My own image or video'
};

window.HUB_DEFAULTS = {
  hubName: 'My Hub',
  name: '',
  clocks: ['Los Angeles', 'Denver', 'Chicago', 'New York', 'UTC', 'London', 'Paris', 'Dubai', 'Mumbai', 'Tokyo', 'Sydney'],
  links: [],                                     // [{ label, url }], up to 8, shown in the dock
  accent: 'aqua',
  background: { preset: 'aurora', url: '' },     // url: an https link, or a file in this folder
  panels: { verse: true, markets: false },
  holidays: { us: true, church: true, biblical: false },
  playlist: [],   // [{ label, src }] audio the owner has the rights to. None ships with the app.
  ambient: []     // [{ label, src }] looping sounds, e.g. CC0 rain or ocean. None ships yet.
};
