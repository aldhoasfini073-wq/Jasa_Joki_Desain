import { useState } from 'react';
import L from 'leaflet';
import { MapContainer, Marker, Polygon, TileLayer, Tooltip, useMapEvents } from 'react-leaflet';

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

export default function InteractiveLeafletMap({ studios, clientLocation, setClientLocation, selectedStudio, setSelectedStudio, onTilesUnavailable }) {
  const [tileError, setTileError] = useState(false);
  const handleTileError = () => {
    if (!tileError) {
      setTileError(true);
      onTilesUnavailable();
    }
  };

  return (
    <MapContainer center={[-2.13, 106.12]} zoom={13} scrollWheelZoom={false} className="leaflet-map">
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        eventHandlers={{ tileerror: handleTileError }}
      />
      {selectedStudio && <Polygon
        positions={selectedStudio.service_area.map((point) => [point.lat, point.lng])}
        pathOptions={{ color: '#4f9364', weight: 2, dashArray: '7 6', fillColor: '#78ae7c', fillOpacity: 0.18 }}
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
      <MapClickHandler onSelectLocation={setClientLocation} />
    </MapContainer>
  );
}
