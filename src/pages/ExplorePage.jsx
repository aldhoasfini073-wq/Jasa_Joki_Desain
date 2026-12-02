import { useState } from 'react';
import Icon from '../components/Icon.jsx';
import MapPanel from '../components/MapPanel.jsx';
import { calculateDeliveryQuote, distanceInKm } from '../utils/geo.js';
import { formatRupiah } from '../utils/format.js';

export default function ExplorePage({ db, clientLocation, userLocation, setClientLocation, onSeeCatalog }) {
  const [selectedStudio, setSelectedStudio] = useState(db.studios.find((studio) => studio.studio_id === 3) || db.studios[0]);
  const minDays = Math.min(...db.services.map((service) => service.estimated_days));
  const maxDays = Math.max(...db.services.map((service) => service.estimated_days));
  const selectedQuote = selectedStudio
    ? calculateDeliveryQuote(selectedStudio.location, clientLocation, selectedStudio.service_area)
    : null;
  return (
    <div className="page-content">
      <div className="welcome-row">
        <div><div className="welcome-overline">{new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date()).toUpperCase()} <span className="welcome-spark">✳</span></div><h1>Ide kreatifmu, <span>mulai dari sini.</span></h1><p>Temukan studio lokal terbaik untuk wujudkan karya yang kamu bayangkan.</p></div>
        <button className="outline-button" onClick={onSeeCatalog}><Icon name="grid" size={16} /> Jelajahi layanan <Icon name="arrow" size={15} /></button>
      </div>
      <div className="stats-row">
        <div className="stat-card"><span className="stat-icon stat-mint"><Icon name="pin" /></span><div><strong>{db.studios.length}</strong><span>Studio lokal aktif</span></div><i className="stat-trend">Partner lokal</i></div>
        <div className="stat-card"><span className="stat-icon stat-peach">✳</span><div><strong>{db.services.length}</strong><span>Layanan kreatif</span></div><i className="stat-trend">5 kategori</i></div>
        <div className="stat-card"><span className="stat-icon stat-blue"><Icon name="clock" /></span><div><strong>{minDays}–{maxDays} <small>hari</small></strong><span>Rentang pengerjaan</span></div><i className="stat-trend">Sesuai layanan</i></div>
      </div>
      <div className="explore-grid">
        <MapPanel studios={db.studios} clientLocation={clientLocation} userLocation={userLocation} setClientLocation={setClientLocation} selectedStudio={selectedStudio} setSelectedStudio={setSelectedStudio} />
        <section className="nearby-panel">
          <div className="nearby-heading"><div><div className="section-eyebrow">PARTNER TERPILIH</div><h2>Studio di sekitarmu</h2></div><button className="text-button" onClick={onSeeCatalog}>Semua <Icon name="arrow" size={14} /></button></div>
          <div className="studio-list">
            {db.studios.map((studio, index) => {
              const distance = distanceInKm(clientLocation, studio.location);
              const active = selectedStudio?.studio_id === studio.studio_id;
              return <button key={studio.studio_id} className={`studio-row ${active ? 'studio-row-active' : ''}`} onClick={() => setSelectedStudio(studio)}>
                <span className={`studio-avatar studio-avatar-${index + 1}`}>✳</span><span className="studio-row-copy"><strong>{studio.studio_name}</strong><small>{studio.address}</small><span><i className="online-dot" /> {distance.toFixed(1)} km <b>·</b> {db.services.filter((service) => service.studio_id === studio.studio_id).length} layanan</span></span><Icon name="arrow" size={16} className="studio-arrow" />
              </button>;
            })}
          </div>
          {selectedStudio && <div className="selected-studio-card"><div className="selected-studio-top"><span><span className="online-dot" /> {selectedStudio.studio_name}</span><span className="rating">★ 4.9</span></div><p>{selectedStudio.address}</p><div className="selected-fee"><span>Jemput <b>{formatRupiah(selectedQuote?.fee || 0)}</b></span><span>Antar <b>{formatRupiah(selectedQuote?.fee || 0)}</b></span></div><div className="selected-note"><span className="delivery-zone-badge">{selectedQuote?.zone_label}</span><span>{selectedQuote?.distance_km.toFixed(2)} km dari studio</span></div></div>}
          <div className="local-note"><span>✳</span><p><strong>Dukung kreator lokal</strong><br />Setiap pesananmu membantu usaha kreatif Pangkalpinang tumbuh.</p></div>
        </section>
      </div>
      <div className="bottom-promo"><div><span className="promo-icon">✦</span><span><strong>Punya ide yang belum jadi?</strong><small>Temukan layanan yang pas dari kreator lokal Pangkalpinang.</small></span></div><button onClick={onSeeCatalog}>Lihat semua layanan <Icon name="arrow" size={15} /></button></div>
    </div>
  );
}
