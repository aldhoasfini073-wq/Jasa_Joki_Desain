import { useEffect, useState } from 'react';
import L from 'leaflet';
import { MapContainer, Marker, Polygon, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet';

const studioIcon = (selected) => L.divIcon({
  className: `leaflet-studio-marker${selected ? ' leaflet-studio-marker-selected' : ''}`,
  html: '<span>✳</span>',
  iconSize: [27, 30],
  iconAnchor: [13, 27],
});

const clientIcon = L.divIcon({
  className: 'leaflet-client-marker',
  html: '<span></span><b>Kamu</b>',
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

function MapClickHandler({ onSelectLocation }) {
  useMapEvents({
    click(event) {
      onSelectLocation({ lat: event.latlng.lat, lng: event.latlng.lng });
    },
  });
  return null;
}

function FitStudioBounds({ studios }) {
  const map = useMap();

  useEffect(() => {
    const bounds = L.latLngBounds([]);
    studios.forEach((studio) => {
      bounds.extend([studio.location.lat, studio.location.lng]);
      studio.service_area.forEach((point) => bounds.extend([point.lat, point.lng]));
    });
    if (bounds.isValid()) map.fitBounds(bounds, { padding: [18, 18], maxZoom: 12 });
  }, [map, studios]);

  return null;
}

export default function InteractiveLeafletMap({ studios, clientLocation, setClientLocation, selectedStudio, setSelectedStudio, onTilesUnavailable }) {
  const [tileError, setTileError] = useState(false);
  const handleTileError = () => {
    if (!tileError) {
      setTileError(true);
      onTilesUnavailable();
    }
  };

  return (
    <MapContainer center={[-2.12, 106.11]} zoom={11} scrollWheelZoom={false} className="leaflet-map">
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; CARTO'
        url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
        eventHandlers={{ tileerror: handleTileError }}
      />
      {selectedStudio && <Polygon
        positions={selectedStudio.service_area.map((point) => [point.lat, point.lng])}
        pathOptions={{ color: '#38bdf8', weight: 2, dashArray: '7 6', fillColor: '#0ea5e9', fillOpacity: 0.14 }}
      />}
      {studios.map((studio) => <Marker
        key={studio.studio_id}
        position={[studio.location.lat, studio.location.lng]}
        icon={studioIcon(selectedStudio?.studio_id === studio.studio_id)}
        eventHandlers={{ click: () => setSelectedStudio(studio) }}
      ><Tooltip>{studio.studio_name}</Tooltip></Marker>)}
      <Marker position={[clientLocation.lat, clientLocation.lng]} icon={clientIcon}>
        <Tooltip>Lokasi pilihanmu</Tooltip>
      </Marker>
      <FitStudioBounds studios={studios} />
      <MapClickHandler onSelectLocation={setClientLocation} />
    </MapContainer>
  );
}
