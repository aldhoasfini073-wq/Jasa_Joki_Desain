import { useEffect, useMemo, useState } from 'react';
import Icon from './Icon.jsx';
import { fromMapPosition, isInsidePolygon, toMapPosition } from '../utils/geo.js';
import InteractiveLeafletMap from './InteractiveLeafletMap.jsx';
import 'leaflet/dist/leaflet.css';

function polygonPoints(area) {
  return area.map((point) => {
    const position = toMapPosition(point);
    return `${position.x},${position.y}`;
  }).join(' ');
}

export default function MapPanel({ studios, clientLocation, userLocation, setClientLocation, selectedStudio, setSelectedStudio }) {
  const coverage = useMemo(() => selectedStudio?.service_area || [], [selectedStudio]);
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [tilesUnavailable, setTilesUnavailable] = useState(false);
  const clientPoint = toMapPosition(clientLocation);
  const inside = selectedStudio ? isInsidePolygon(clientLocation, selectedStudio.service_area) : false;
  const showFallback = !isOnline || tilesUnavailable;

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      setTilesUnavailable(false);
    };
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const updateLocation = (event) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const xPercent = ((event.clientX - bounds.left) / bounds.width) * 100;
    const yPercent = ((event.clientY - bounds.top) / bounds.height) * 100;
    const nextPoint = fromMapPosition(xPercent, yPercent);
    setClientLocation({ lat: Number(nextPoint.lat.toFixed(5)), lng: Number(nextPoint.lng.toFixed(5)) });
  };

  return (
    <section className="map-card">
      <div className="map-card-head">
        <div>
          <div className="section-eyebrow"><Icon name="pin" size={13} /> JELAJAH LOKAL</div>
          <h2>Studio kreatif di dekatmu</h2>
          <p>Pilih titik di peta untuk cek jangkauan layanan.</p>
        </div>
        <button className="map-location-button" onClick={() => userLocation && setClientLocation(userLocation)} disabled={!userLocation}><span className="location-dot" /> Posisi saya</button>
      </div>
      <div className={`map-area ${showFallback ? 'map-area-fallback' : 'map-area-leaflet'}`} onClick={showFallback ? updateLocation : undefined} role="application" tabIndex={0} aria-label="Pilih lokasi klien pada peta" onKeyDown={showFallback ? (event) => { if (event.key === 'Enter' || event.key === ' ') setClientLocation(fromMapPosition(50, 50)); } : undefined}>
        {showFallback ? <>
        <div className="map-street street-one" /><div className="map-street street-two" /><div className="map-street street-three" />
        <div className="map-street street-four" /><div className="map-street street-five" /><div className="map-street street-six" />
        <div className="map-water" />
        <span className="map-district district-one">TAMAN SARI</span><span className="map-district district-two">GABEK</span><span className="map-district district-three">SEMABUNG</span>
        <span className="map-road road-one">Jl. Jenderal Sudirman</span><span className="map-road road-two">Jl. Ahmad Yani</span>
        {selectedStudio && coverage.length > 2 && <svg className="coverage-layer" viewBox="0 0 100 100" preserveAspectRatio="none"><polygon points={polygonPoints(coverage)} /></svg>}
        {studios.map((studio) => {
          const point = toMapPosition(studio.location);
          return (
            <button type="button" key={studio.studio_id} className={`map-marker ${selectedStudio?.studio_id === studio.studio_id ? 'marker-selected' : ''}`} style={{ left: `${point.x}%`, top: `${point.y}%` }} onClick={(event) => { event.stopPropagation(); setSelectedStudio(studio); }} aria-label={studio.studio_name}>
              <span className="marker-icon">✳</span><span className="marker-tip" />
            </button>
          );
        })}
        <div className="client-marker" style={{ left: `${clientPoint.x}%`, top: `${clientPoint.y}%` }}><span /><small>Kamu</small></div>
        </> : <InteractiveLeafletMap studios={studios} clientLocation={clientLocation} setClientLocation={setClientLocation} selectedStudio={selectedStudio} setSelectedStudio={setSelectedStudio} onTilesUnavailable={() => setTilesUnavailable(true)} />}
        <div className="map-credit"><Icon name="map" size={12} /> {showFallback ? 'Peta offline · Pangkalpinang' : 'OpenStreetMap · Pangkalpinang'}</div>
      </div>
      <div className={`coverage-status ${inside ? 'coverage-in' : 'coverage-out'}`}>
        <span className="coverage-check">{inside ? '✓' : '!'}</span>
        <span><strong>{inside ? 'Lokasimu terjangkau!' : 'Di luar jangkauan studio ini'}</strong><small>{selectedStudio ? selectedStudio.studio_name : 'Pilih studio untuk cek area layanan'}</small></span>
        <div className="coordinate-label"><span>LOKASI PILIHAN</span><strong>{clientLocation.lat.toFixed(4)}°S, {clientLocation.lng.toFixed(4)}°E</strong></div>
      </div>
    </section>
  );
}
