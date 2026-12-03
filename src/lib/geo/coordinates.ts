export function hasUsableWgs84Coordinates(lat: unknown, lng: unknown): boolean {
  return typeof lat === "number" && Number.isFinite(lat) && lat >= -90 && lat <= 90
    && typeof lng === "number" && Number.isFinite(lng) && lng >= -180 && lng <= 180
    && (lat !== 0 || lng !== 0);
}

// Interprets coordinates pasted from Google Maps, Waze, GPS apps or spreadsheets.
// Accepts "4.7518, -74.0350", "4,7518; -74,0350", DMS (4°45'06.7"N 74°02'06.1"W)
// and map URLs (…/@4.7518,-74.0350,17z, ?q=4.7518,-74.0350, !3d4.75!4d-74.03).

export type LatLng = { lat: number; lng: number };

const inRange = (point: LatLng) => Math.abs(point.lat) <= 90 && Math.abs(point.lng) <= 180;

function parseDms(text: string): LatLng | null {
  const pattern = /(\d{1,3})\s*[°º]\s*(\d{1,2})?\s*['’′]?\s*(\d{1,2}(?:[.,]\d+)?)?\s*(?:["”″]|'')?\s*([NSEWO])/gi;
  const parts = [...text.matchAll(pattern)].map(match => {
    const value = Number(match[1]) + Number(match[2] || 0) / 60 + Number((match[3] || "0").replace(",", ".")) / 3600;
    const hemisphere = match[4].toUpperCase();
    return { value: hemisphere === "S" || hemisphere === "W" || hemisphere === "O" ? -value : value, axis: hemisphere === "N" || hemisphere === "S" ? "lat" : "lng" };
  });
  const lat = parts.find(part => part.axis === "lat")?.value;
  const lng = parts.find(part => part.axis === "lng")?.value;
  return lat === undefined || lng === undefined ? null : { lat, lng };
}

/** Parses one decimal number written with "." or "," as decimal separator. */
export function parseCoordinateNumber(text: string): number | null {
  const cleaned = text.trim().replace(/\s+/g, "").replace(/[^\d.,+-]/g, "");
  if (!cleaned) return null;
  // "4,7518" (comma decimal) → "4.7518"; thousands separators are not valid in coordinates.
  const normalised = cleaned.includes(".") ? cleaned.replace(/,/g, "") : cleaned.replace(",", ".");
  const value = Number(normalised);
  return Number.isFinite(value) ? value : null;
}

/** Returns a lat/lng pair when the text holds both coordinates, otherwise null. */
export function parseCoordinatePair(raw: string): LatLng | null {
  const text = decodeURIComponent(raw.trim());
  if (!text) return null;

  const fromUrl = text.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/)
    || text.match(/@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/)
    || text.match(/[?&](?:q|query|ll|destination|center)=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/);
  if (fromUrl) {
    const point = { lat: Number(fromUrl[1]), lng: Number(fromUrl[2]) };
    return inRange(point) ? point : null;
  }

  if (/[°º]/.test(text)) {
    const point = parseDms(text);
    return point && inRange(point) ? point : null;
  }

  // Decimal pairs: "4.75, -74.03" · "4,75; -74,03" · "4.75 -74.03" · tab separated.
  const dotted = text.match(/^\s*\(?\s*(-?\d+(?:\.\d+)?)\s*[,;\s\t]\s*(-?\d+(?:\.\d+)?)\s*\)?\s*$/);
  const comma = text.match(/^\s*\(?\s*(-?\d+(?:,\d+)?)\s*[;\s\t]\s*(-?\d+(?:,\d+)?)\s*\)?\s*$/);
  const match = dotted || comma;
  if (!match) return null;
  const point = { lat: Number(match[1].replace(",", ".")), lng: Number(match[2].replace(",", ".")) };
  return inRange(point) ? point : null;
}

export const formatCoordinate = (value: number) => Number.isFinite(value) ? String(Math.round(value * 1e7) / 1e7) : "";
