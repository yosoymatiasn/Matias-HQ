const { migrationFixture } = require('./fixtures.cjs');
const weatherPlace = {
  name: 'New York <home>',
  region: 'New York, United States',
  latitude: 40.7,
  longitude: -74,
  timeZone: 'America/New_York',
};
function weatherFixture() {
  const f = migrationFixture();
  f.preferences.savedWeatherLocations = [{ ...weatherPlace }];
  return f;
}
function forecastFixture() {
  return {
    current: { temperature_2m: 43.6, apparent_temperature: 38.2, weather_code: 3 },
    hourly: {
      time: Array.from({ length: 7 }, (_, i) => `2026-12-02T${String(12 + i).padStart(2, '0')}:00`),
      temperature_2m: [44, 45, 46, 43, 40, 38, 37],
      apparent_temperature: [38, 39, 40, 37, 34, 32, 31],
      weather_code: [3, 2, 0, 61, 71, 95, 999],
      precipitation_probability: [0, 10, 15, 50, 75, 80, null],
    },
    daily: {
      time: ['2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05'],
      temperature_2m_max: [46, 42, 40, 38],
      temperature_2m_min: [35, 31, 29, 28],
      weather_code: [3, 61, 71, 999],
      precipitation_probability_max: [80, 90, 70, null],
    },
  };
}
module.exports = { weatherPlace, weatherFixture, forecastFixture };
