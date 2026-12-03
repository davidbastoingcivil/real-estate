"use client";

import { useEffect } from "react";
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { LatLng } from "@/lib/geo/coordinates";

const pin = L.divIcon({ className: "location-picker-pin-wrap", html: '<span class="location-picker-pin"></span>', iconSize: [34, 34], iconAnchor: [17, 34] });

function ClickToPlace({ onPick }: { onPick: (point: LatLng) => void }) {
  useMapEvents({ click: event => onPick({ lat: event.latlng.lat, lng: event.latlng.lng }) });
  return null;
}

function FlyTo({ target }: { target: LatLng & { zoom?: number; nonce: number } | null }) {
  const map = useMap();
  useEffect(() => {
    if (target) map.flyTo([target.lat, target.lng], target.zoom ?? Math.max(map.getZoom(), 17), { duration: 0.8 });
  }, [map, target]);
  return null;
}

export default function LocationPickerMap({ point, layer, flyTarget, onPick }: {
  point: LatLng;
  layer: "satellite" | "streets";
  flyTarget: (LatLng & { zoom?: number; nonce: number }) | null;
  onPick: (point: LatLng) => void;
}) {
  return <MapContainer center={[point.lat, point.lng]} zoom={16} scrollWheelZoom className="location-picker-leaflet">
    {layer === "satellite"
      ? <>
          <TileLayer url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}" attribution="Imágenes &copy; Esri, Maxar, Earthstar Geographics" maxZoom={19}/>
          <TileLayer url="https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}" maxZoom={19}/>
        </>
      : <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' maxZoom={19}/>}
    <Marker
      position={[point.lat, point.lng]}
      icon={pin}
      draggable
      eventHandlers={{ dragend: event => { const { lat, lng } = (event.target as L.Marker).getLatLng(); onPick({ lat, lng }); } }}
    />
    <ClickToPlace onPick={onPick}/>
    <FlyTo target={flyTarget}/>
  </MapContainer>;
}
