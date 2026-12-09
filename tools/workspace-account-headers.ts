// Existing integrations use fonts, weather requests, and opt-in Spotify playback.
const policy = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'self'",
  "form-action 'self'",
  "script-src 'self' https://sdk.scdn.co",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: https:",
  "connect-src 'self' https://api.open-meteo.com https://geocoding-api.open-meteo.com https://api.weather.gov https://*.spotify.com https://*.scdn.co wss://*.spotify.com",
  "frame-src 'self' https://*.spotify.com https://sdk.scdn.co",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
].join('; ');

export const accountSecurityHeaders: Record<string, string> = {
  'Content-Security-Policy': policy,
  'Referrer-Policy': 'no-referrer',
  'Strict-Transport-Security': 'max-age=31536000',
  'X-Content-Type-Options': 'nosniff',
};
