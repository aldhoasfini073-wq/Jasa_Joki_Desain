import { useEffect, useState } from 'react';
import L from 'leaflet';
import { MapContainer, Marker, Polygon, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';

const studioIcon = L.divIcon({
  className: 'leaflet-studio-marker',
  html: '<span>✳</span>',
  iconSize: [27, 30],
  iconAnchor: [13, 27],
});

const pinIcon = L.divIcon({
  className: 'delivery-pin-marker',
  html: '<span>●</span>',
  iconSize: [30, 34],
  iconAnchor: [15, 31],
});

function MapClickHandler({ onSelectLocation }) {
  useMapEvents({
    click(event) {
      onSelectLocation({ lat: event.latlng.lat, lng: event.latlng.lng });
    },
  });
  return null;
}

function MapCenterController({ center }) {
  const map = useMap();
  useEffect(() => {
    if (center && Number.isFinite(center.lat) && Number.isFinite(center.lng)) {
      map.flyTo([center.lat, center.lng], Math.max(map.getZoom(), 14), { duration: 0.8 });
    }
  }, [center?.lat, center?.lng, map]);
  return null;
}

export default function DeliveryLocationPicker({ studio, location, onChange, mapCenter }) {
  const [tilesUnavailable, setTilesUnavailable] = useState(false);
  const serviceArea = Array.isArray(studio.service_area) ? studio.service_area : [];

  return (
    <div className="delivery-map" aria-label="Peta pilih lokasi antar-jemput">
      <MapContainer center={[location.lat, location.lng]} zoom={14} scrollWheelZoom className="leaflet-map">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; CARTO'
          url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
          eventHandlers={{ tileerror: () => setTilesUnavailable(true) }}
        />
        {serviceArea.length > 2 && <Polygon
          positions={serviceArea.map((point) => [point.lat, point.lng])}
          pathOptions={{ color: '#38bdf8', weight: 2, dashArray: '7 6', fillColor: '#0ea5e9', fillOpacity: 0.14 }}
        />}
        {studio.location && <Marker position={[studio.location.lat, studio.location.lng]} icon={studioIcon}>
          <Tooltip>{studio.studio_name}</Tooltip>
        </Marker>}
        <Marker
          position={[location.lat, location.lng]}
          icon={pinIcon}
          draggable
          eventHandlers={{
            dragend(event) {
              const point = event.target.getLatLng();
              onChange({ lat: point.lat, lng: point.lng });
            },
          }}
        >
          <Tooltip permanent>Geser pin atau klik peta</Tooltip>
        </Marker>
        <MapCenterController center={mapCenter} />
        <MapClickHandler onSelectLocation={onChange} />
      </MapContainer>
      {tilesUnavailable && <div className="delivery-map-offline">Peta jalan sedang offline. Kamu tetap bisa klik peta atau geser pin.</div>}
    </div>
  );
}
