// Classification of OpenStreetMap places into the groups a buyer cares about,
// plus brand detection for Colombian chains. Shared by the OSM sync (which stores
// the result) and the PDF report (which only reads it).

export type PoiGroup =
  | "mall" | "supermarket" | "convenience" | "pharmacy" | "worship" | "transit_station" | "bus_stop"
  | "education" | "health" | "park" | "bank" | "fitness";

export type ClassifiedPlace = { group: PoiGroup; brand: string | null; name: string };

export type StoredPlace = ClassifiedPlace & { id: string; lat: number; lng: number; distanceMeters: number };

export type PoiGroupSummary = { group: PoiGroup; label: string; count: number; nearest: { name: string; distanceMeters: number } | null };
export type PoiBrandSummary = { brand: string; group: PoiGroup; count: number; nearestMeters: number };

export const GROUP_LABELS: Record<PoiGroup, string> = {
  mall: "Centros comerciales",
  supermarket: "Supermercados",
  convenience: "Tiendas y minimercados",
  pharmacy: "Droguerías",
  worship: "Iglesias y templos",
  transit_station: "Estaciones (TransMilenio, buses intermunicipales, tren)",
  bus_stop: "Paraderos de bus",
  education: "Colegios, jardines y universidades",
  health: "Hospitales, clínicas y consultorios",
  park: "Parques",
  bank: "Bancos y cajeros",
  fitness: "Gimnasios",
};

// Generic name for places without a "name" tag in OpenStreetMap.
const GROUP_SINGULAR: Record<PoiGroup, string> = {
  mall: "Centro comercial", supermarket: "Supermercado", convenience: "Tienda", pharmacy: "Droguería",
  worship: "Iglesia", transit_station: "Estación de transporte", bus_stop: "Paradero de bus", education: "Institución educativa",
  health: "Centro de salud", park: "Parque", bank: "Banco o cajero", fitness: "Gimnasio",
};

export const GROUP_ORDER: PoiGroup[] = [
  "mall", "supermarket", "convenience", "pharmacy", "transit_station", "bus_stop",
  "education", "health", "worship", "park", "bank", "fitness",
];

// Brand → pattern on name/brand/operator tags. Order matters (first match wins).
const BRANDS: Array<[string, RegExp]> = [
  ["D1", /\bd1\b|tiendas? d1/i],
  ["Ara", /\bara\b|tiendas ara|jer[oó]nimo martins/i],
  ["Olímpica", /ol[ií]mpica|\bsao\b|super almacenes ol/i],
  ["Éxito", /[eé]xito/i],
  ["Carulla", /carulla/i],
  ["Jumbo", /\bjumbo\b/i],
  ["Metro", /\bmetro\b(?! ?cuadrado)/i],
  ["Makro", /makro/i],
  ["PriceSmart", /pricesmart/i],
  ["Colsubsidio", /colsubsidio/i],
  ["Justo & Bueno", /justo ?(&|y) ?bueno/i],
  ["Isimo", /\bisimo\b/i],
  ["Surtimax", /surtimax/i],
  ["Mercacentro", /mercacentro/i],
  ["Euro", /\beuro supermercados?\b|supermercados? euro/i],
  ["Oxxo", /oxxo/i],
  ["Cruz Verde", /cruz verde/i],
  ["La Rebaja", /la rebaja|drogas la rebaja/i],
  ["Farmatodo", /farmatodo/i],
  ["Pasteur", /pasteur/i],
  ["Locatel", /locatel/i],
  ["Cafam", /cafam/i],
  ["Bancolombia", /bancolombia/i],
  ["Davivienda", /davivienda/i],
  ["Banco de Bogotá", /banco de bogot[aá]/i],
  ["BBVA", /\bbbva\b/i],
  ["Smart Fit", /smart ?fit/i],
  ["Bodytech", /bodytech/i],
];

function detectBrand(tags: Record<string, string>) {
  const text = [tags.brand, tags.name, tags.operator, tags["brand:wikidata"] ? tags.brand : ""].filter(Boolean).join(" ");
  if (!text) return null;
  return BRANDS.find(([, pattern]) => pattern.test(text))?.[0] ?? null;
}

const has = (value: string | undefined, ...options: string[]) => Boolean(value) && options.includes(value as string);

export function classifyPlace(tags: Record<string, string>): ClassifiedPlace | null {
  const { amenity, shop, leisure, highway, railway, healthcare } = tags;
  const publicTransport = tags.public_transport;
  const brand = detectBrand(tags);
  const name = tags.name?.trim() || brand || "";
  let group: PoiGroup | null = null;

  if (has(shop, "mall", "department_store") || /centro comercial|\bc\.? ?c\.? /i.test(tags.name || "")) group = "mall";
  else if (has(shop, "supermarket", "wholesale")) group = "supermarket";
  else if (has(shop, "convenience", "greengrocer", "butcher", "bakery", "deli")) group = brand && ["D1", "Ara", "Justo & Bueno", "Isimo"].includes(brand) ? "supermarket" : "convenience";
  else if (has(amenity, "pharmacy") || has(shop, "chemist", "medical_supply") || has(healthcare, "pharmacy")) group = "pharmacy";
  else if (has(amenity, "place_of_worship")) group = "worship";
  else if (
    has(amenity, "bus_station") || has(railway, "station", "halt", "tram_stop")
    || (publicTransport === "station")
    || /transmilenio|\btm\b|portal /i.test(`${tags.network || ""} ${tags.operator || ""} ${tags.name || ""}`) && (publicTransport === "platform" || publicTransport === "stop_position" || highway === "bus_stop")
  ) group = "transit_station";
  else if (has(highway, "bus_stop") || has(publicTransport, "platform", "stop_position")) group = "bus_stop";
  else if (has(amenity, "school", "kindergarten", "college", "university", "childcare")) group = "education";
  else if (has(amenity, "hospital", "clinic", "doctors") || has(healthcare, "hospital", "clinic", "doctor", "centre")) group = "health";
  else if (has(leisure, "park", "playground", "garden")) group = "park";
  else if (has(amenity, "bank", "atm")) group = "bank";
  else if (has(leisure, "fitness_centre", "sports_centre")) group = "fitness";
  if (!group) return null;
  return { group, brand, name: name || GROUP_SINGULAR[group] };
}

/** Overpass QL for everything classifyPlace understands, around a point. */
export function overpassPlacesQuery(lat: number, lng: number, radiusMeters: number) {
  const around = `(around:${radiusMeters},${lat},${lng})`;
  const filters = [
    '["shop"~"^(mall|department_store|supermarket|wholesale|convenience|greengrocer|butcher|bakery|deli|chemist|medical_supply)$"]',
    '["amenity"~"^(pharmacy|place_of_worship|bus_station|school|kindergarten|college|university|childcare|hospital|clinic|doctors|bank|atm)$"]',
    '["leisure"~"^(park|playground|garden|fitness_centre|sports_centre)$"]',
    '["highway"="bus_stop"]',
    '["public_transport"~"^(station|platform)$"]',
    '["railway"~"^(station|halt|tram_stop)$"]',
    '["healthcare"]',
  ];
  return `[out:json][timeout:25];\n(\n${filters.map(filter => `  nwr${filter}${around};`).join("\n")}\n);\nout center tags 800;`;
}

export function distanceMeters(latA: number, lngA: number, latB: number, lngB: number) {
  const radians = (value: number) => value * Math.PI / 180;
  const dLat = radians(latB - latA);
  const dLng = radians(lngB - lngA);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(radians(latA)) * Math.cos(radians(latB)) * Math.sin(dLng / 2) ** 2;
  return Math.round(6_371_000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h)));
}

/** Consolidated view: per group how many and the nearest one; per brand how many and how close. */
export function summarizePlaces(places: StoredPlace[]) {
  const groups: PoiGroupSummary[] = GROUP_ORDER.map(group => {
    const inGroup = places.filter(place => place.group === group).sort((a, b) => a.distanceMeters - b.distanceMeters);
    return {
      group, label: GROUP_LABELS[group], count: inGroup.length,
      nearest: inGroup[0] ? { name: inGroup[0].name, distanceMeters: inGroup[0].distanceMeters } : null,
    };
  });
  const brandMap = new Map<string, PoiBrandSummary>();
  for (const place of places) {
    if (!place.brand) continue;
    const current = brandMap.get(place.brand);
    if (!current) brandMap.set(place.brand, { brand: place.brand, group: place.group, count: 1, nearestMeters: place.distanceMeters });
    else { current.count += 1; current.nearestMeters = Math.min(current.nearestMeters, place.distanceMeters); }
  }
  const brands = [...brandMap.values()].sort((a, b) => a.nearestMeters - b.nearestMeters);
  return { groups, brands };
}

export const formatDistance = (meters: number) => meters < 1000 ? `${Math.max(10, Math.round(meters / 10) * 10)} m` : `${(meters / 1000).toLocaleString("es-CO", { maximumFractionDigits: 1 })} km`;
