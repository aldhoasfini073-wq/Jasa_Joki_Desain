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

function isValidMapPoint(point) {
  return point !== null && point !== undefined
    && Number.isFinite(Number(point.lat)) && Number.isFinite(Number(point.lng))
    && Math.abs(Number(point.lat)) <= 90 && Math.abs(Number(point.lng)) <= 180;
}

function FitStudioBounds({ studios }) {
  const map = useMap();

  useEffect(() => {
    const bounds = L.latLngBounds([]);
    studios.forEach((studio) => {
      if (isValidMapPoint(studio.location)) bounds.extend([studio.location.lat, studio.location.lng]);
      if (Array.isArray(studio.service_area)) {
        studio.service_area.filter(isValidMapPoint).forEach((point) => bounds.extend([point.lat, point.lng]));
      }
    });
    if (bounds.isValid()) map.fitBounds(bounds, { padding: [18, 18], maxZoom: 12 });
  }, [map, studios]);

  return null;
}

export default function InteractiveLeafletMap({ studios, clientLocation, setClientLocation, selectedStudio, setSelectedStudio, onTilesUnavailable, showClientMarker = true, showAllServiceAreas = false }) {
  const [tileError, setTileError] = useState(false);
  const handleTileError = () => {
    if (!tileError) {
      setTileError(true);
      onTilesUnavailable?.();
    }
  };
  const serviceAreaStudios = showAllServiceAreas
    ? studios.filter((studio) => Array.isArray(studio.service_area) && studio.service_area.filter(isValidMapPoint).length >= 3)
    : selectedStudio && Array.isArray(selectedStudio.service_area) && selectedStudio.service_area.filter(isValidMapPoint).length >= 3
      ? [selectedStudio]
      : [];

  return (
    <MapContainer center={[-2.12, 106.11]} zoom={11} scrollWheelZoom={false} className="leaflet-map">
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; CARTO'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        eventHandlers={{ tileerror: handleTileError }}
      />
      {serviceAreaStudios.map((studio) => {
        const isSelected = studio.studio_id === selectedStudio?.studio_id;
        const positions = studio.service_area.filter(isValidMapPoint).map((point) => [point.lat, point.lng]);
        return <Polygon
          key={`service-area-${studio.studio_id}`}
          positions={positions}
          pathOptions={{
            color: isSelected ? '#43895b' : '#77a984',
            weight: isSelected ? 2.5 : 1.8,
            dashArray: '7 6',
            fillColor: '#69a978',
            fillOpacity: isSelected ? 0.16 : 0.08,
          }}
        />;
      })}
      {studios.filter((studio) => isValidMapPoint(studio.location)).map((studio) => <Marker
        key={studio.studio_id}
        position={[studio.location.lat, studio.location.lng]}
        icon={studioIcon(selectedStudio?.studio_id === studio.studio_id)}
        eventHandlers={{ click: () => setSelectedStudio(studio) }}
      ><Tooltip>{studio.studio_name}</Tooltip></Marker>)}
      {showClientMarker && clientLocation && <Marker position={[clientLocation.lat, clientLocation.lng]} icon={clientIcon}>
        <Tooltip>Lokasi pilihanmu</Tooltip>
      </Marker>}
      <FitStudioBounds studios={studios} />
      <MapClickHandler onSelectLocation={setClientLocation} />
    </MapContainer>
  );
}
