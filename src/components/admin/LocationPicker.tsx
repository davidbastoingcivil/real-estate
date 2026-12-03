"use client";

import dynamic from "next/dynamic";
import { useState, type FormEvent } from "react";
import { Check, Crosshair, Layers, LoaderCircle, MapPin, Search, X } from "lucide-react";
import { formatCoordinate, hasUsableWgs84Coordinates, parseCoordinatePair, type LatLng } from "@/lib/geo/coordinates";

const LocationPickerMap = dynamic(() => import("@/components/admin/LocationPickerMap"), {
  ssr: false,
  loading: () => <div className="location-picker-loading"><LoaderCircle className="spin" size={18}/> Preparando el mapa…</div>,
});

// Centro de Colombia como respaldo cuando el inmueble aún no tiene coordenadas.
const FALLBACK: LatLng = { lat: 4.6097, lng: -74.0817 };

type SearchHit = { display_name: string; lat: string; lon: string };

/**
 * Flujo para ubicar el inmueble: se abre el mapa, el administrador busca la dirección
 * o pega coordenadas, hace clic (o arrastra el pin) y confirma. Solo al confirmar
 * se escriben latitud y longitud en el formulario.
 */
export default function LocationPicker({ lat, lng, hint, onConfirm, onClose }: {
  lat: number;
  lng: number;
  hint: string;
  onConfirm: (point: LatLng) => void;
  onClose: () => void;
}) {
  const start = hasUsableWgs84Coordinates(lat, lng) ? { lat, lng } : FALLBACK;
  const [point, setPoint] = useState<LatLng>(start);
  const [layer, setLayer] = useState<"satellite" | "streets">("satellite");
  const [query, setQuery] = useState(hint);
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [message, setMessage] = useState("");
  const [flyTarget, setFlyTarget] = useState<(LatLng & { zoom?: number; nonce: number }) | null>(null);

  function goTo(target: LatLng, zoom?: number) {
    setPoint(target);
    setFlyTarget({ ...target, zoom, nonce: Date.now() });
  }

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setHits([]);
    const pasted = parseCoordinatePair(query);
    if (pasted) { goTo(pasted, 18); return; }
    if (query.trim().length < 3) return;
    setSearching(true);
    try {
      const params = new URLSearchParams({ q: query.trim(), format: "jsonv2", limit: "5", countrycodes: "co", "accept-language": "es" });
      const response = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, { headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error();
      const results = await response.json() as SearchHit[];
      if (!results.length) setMessage("No encontramos esa dirección. Prueba con barrio y municipio, o haz clic directamente en el mapa.");
      else if (results.length === 1) goTo({ lat: Number(results[0].lat), lng: Number(results[0].lon) }, 17);
      else setHits(results);
    } catch {
      setMessage("La búsqueda no respondió. Puedes ubicar el punto haciendo clic en el mapa.");
    } finally {
      setSearching(false);
    }
  }

  function useMyLocation() {
    if (!navigator.geolocation) { setMessage("Este navegador no permite obtener tu ubicación."); return; }
    setMessage("");
    navigator.geolocation.getCurrentPosition(
      position => goTo({ lat: position.coords.latitude, lng: position.coords.longitude }, 18),
      () => setMessage("No pudimos leer tu ubicación. Revisa el permiso del navegador."),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  return <div className="location-picker-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="location-picker" role="dialog" aria-modal="true" aria-labelledby="location-picker-title">
      <header>
        <div>
          <span className="location-picker-step">Paso 1 de 2 · Ubica el inmueble</span>
          <h2 id="location-picker-title">Marca el punto exacto en el mapa</h2>
          <p>Busca la dirección o pega coordenadas de Google Maps. Luego haz clic sobre el predio o arrastra el pin.</p>
        </div>
        <button type="button" className="location-picker-close" onClick={onClose} aria-label="Cerrar"><X size={18}/></button>
      </header>
      <form className="location-picker-search" onSubmit={search}>
        <Search size={17}/>
        <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Dirección, barrio o coordenadas (4.7518, -74.0350)" aria-label="Buscar dirección o coordenadas"/>
        <button type="submit" className="button button-dark" disabled={searching}>{searching ? <LoaderCircle className="spin" size={15}/> : "Buscar"}</button>
      </form>
      {hits.length > 0 && <ul className="location-picker-hits">{hits.map(hit => <li key={`${hit.lat}-${hit.lon}`}><button type="button" onClick={() => { setHits([]); goTo({ lat: Number(hit.lat), lng: Number(hit.lon) }, 17); }}><MapPin size={14}/>{hit.display_name}</button></li>)}</ul>}
      {message && <p className="location-picker-message" role="status">{message}</p>}
      <div className="location-picker-map">
        <LocationPickerMap point={point} layer={layer} flyTarget={flyTarget} onPick={setPoint}/>
        <div className="location-picker-tools">
          <button type="button" onClick={() => setLayer(current => current === "satellite" ? "streets" : "satellite")}><Layers size={15}/>{layer === "satellite" ? "Ver calles" : "Ver satélite"}</button>
          <button type="button" onClick={useMyLocation}><Crosshair size={15}/>Mi ubicación</button>
        </div>
      </div>
      <footer>
        <div className="location-picker-readout">
          <span className="location-picker-step">Paso 2 de 2 · Confirma</span>
          <b>{formatCoordinate(point.lat)}, {formatCoordinate(point.lng)}</b>
        </div>
        <div className="location-picker-actions">
          <button type="button" className="button button-outline" onClick={onClose}>Cancelar</button>
          <button type="button" className="button button-dark" onClick={() => onConfirm(point)}><Check size={16}/> Usar este punto</button>
        </div>
      </footer>
    </section>
  </div>;
}
