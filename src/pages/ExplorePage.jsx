import { useEffect, useMemo, useState } from 'react';
import Icon from '../components/Icon.jsx';
import MapPanel from '../components/MapPanel.jsx';
import ServiceCard from '../components/ServiceCard.jsx';
import { calculateDeliveryQuote, distanceInKm } from '../utils/geo.js';
import { formatRupiah, humanizeEnum } from '../utils/format.js';
import { getServicePrintType } from '../utils/printPricing.js';

const catalogCategories = [
  ['ALL', 'Semua'],
  ['LOGO', 'Logo'],
  ['POSTER', 'Poster'],
  ['UI_UX', 'UI/UX'],
  ['SOSMED', 'Sosmed'],
  ['SABLON', 'Sablon'],
  ['PRINT_ONLY', 'Cetak Saja'],
];

const portfolioColors = {
  LOGO: 'portfolio-logo',
  POSTER: 'portfolio-poster',
  UI_UX: 'portfolio-uiux',
  SOSMED: 'portfolio-social',
  SABLON: 'portfolio-shirt',
};

function categoryName(category) {
  return {
    LOGO: 'Desain Logo',
    POSTER: 'Poster',
    UI_UX: 'UI/UX',
    SOSMED: 'Sosial Media',
    SABLON: 'Sablon',
  }[category] || humanizeEnum(category);
}

function designerTitle(category) {
  if (category === 'UI_UX') return 'Desainer UI/UX';
  if (category === 'SOSMED') return 'Desainer Konten Sosial';
  if (['LOGO', 'POSTER', 'SABLON'].includes(category)) return 'Desainer Branding & Cetak';
  return 'Desainer Ruang Karya';
}

function WorkVisual({ service, className = '' }) {
  return (
    <div className={`portfolio-visual ${portfolioColors[service.category] || 'portfolio-logo'} ${className}`}>
      {service.image_url
        ? <img src={service.image_url} alt={`Karya ${service.title || service.service_name}`} />
        : <div className="portfolio-art" aria-hidden="true">
          <span>{service.category === 'POSTER' ? 'IDE\nJADI\nNYATA' : service.category === 'UI_UX' ? 'RK\nAPP' : service.category === 'SOSMED' ? 'SOCIAL\nSTORY' : service.category === 'SABLON' ? 'RK\nSTUDIO' : 'rk.'}</span>
          <i /><b />
        </div>}
    </div>
  );
}

export default function ExplorePage({
  db,
  featuredPortfolioId = null,
  clientLocation,
  userLocation,
  setClientLocation,
  onSeeCatalog,
  category,
  onCategoryChange,
  search,
  designerFilter,
  onDesignerFilterChange,
  onOrder,
}) {
  const [selectedStudio, setSelectedStudio] = useState(db.studios.find((studio) => studio.studio_id === 3) || db.studios[0]);
  const [selectedWork, setSelectedWork] = useState(null);
  const [activeSlide, setActiveSlide] = useState(0);
  const [carouselPaused, setCarouselPaused] = useState(false);
  const activeServices = db.services.filter((service) => Number(service.is_active ?? 1) === 1);
  const activeWorks = db.portfolios?.length ? db.portfolios : activeServices;
  const designers = db.users.filter((user) => user.role === 'DESIGNER');
  const designerFor = (service) => designers.find((designer) => Number(designer.user_id) === Number(service.designer_id))
    || (service.designer_name ? { full_name: service.designer_name } : null);
  const catalogServices = useMemo(() => activeServices.filter((service) => {
    const designer = designerFor(service);
    const text = `${service.service_name} ${service.description || ''} ${designer?.full_name || ''}`.toLocaleLowerCase('id-ID');
    const matchesCategory = category === 'ALL'
      || (category === 'PRINT_ONLY' ? getServicePrintType(service) !== 'NONE' : service.category === category);
    return matchesCategory
      && (!designerFilter || Number(service.designer_id) === Number(designerFilter))
      && (!search.trim() || text.includes(search.trim().toLocaleLowerCase('id-ID')));
  }), [activeServices, category, designerFilter, search, designers]);
  const minDays = activeServices.length ? Math.min(...activeServices.map((service) => Number(service.estimated_days))) : 0;
  const maxDays = activeServices.length ? Math.max(...activeServices.map((service) => Number(service.estimated_days))) : 0;
  const selectedQuote = selectedStudio
    ? calculateDeliveryQuote(selectedStudio.location, clientLocation, selectedStudio.service_area)
    : null;
  const selectedDesigner = selectedWork && designerFor(selectedWork);
  const featuredWork = activeWorks[activeSlide] || null;

  useEffect(() => {
    const featuredIndex = featuredPortfolioId == null
      ? -1
      : activeWorks.findIndex((work) => String(work.portfolio_id) === String(featuredPortfolioId));
    if (featuredIndex >= 0) setActiveSlide(featuredIndex);
    else setActiveSlide((index) => activeWorks.length ? index % activeWorks.length : 0);
  }, [activeWorks, featuredPortfolioId]);

  useEffect(() => {
    if (carouselPaused || activeWorks.length < 2) return undefined;
    const intervalId = window.setInterval(() => {
      setActiveSlide((index) => (index + 1) % activeWorks.length);
    }, 4500);
    return () => window.clearInterval(intervalId);
  }, [activeWorks.length, activeSlide, carouselPaused]);

  const moveSlide = (direction) => {
    if (!activeWorks.length) return;
    setActiveSlide((index) => (index + direction + activeWorks.length) % activeWorks.length);
  };

  const showDesignerServices = (service) => {
    onDesignerFilterChange(service.designer_id);
    onSeeCatalog();
  };

  return (
    <div className="page-content client-home-page">
      <section className="client-showcase-section">
        <div className="client-home-hero">
          <div>
            <div className="welcome-overline">KARYA LOKAL, KUALITAS NASIONAL <span className="welcome-spark">✳</span></div>
            <h1>Ide kreatifmu,<br /><span>jadi karya nyata.</span></h1>
            <p>Temukan desainer lokal, lihat hasil karyanya, lalu pesan layanan yang paling pas untukmu.</p>
          </div>
          <button className="client-hero-link" onClick={onSeeCatalog}>Jelajahi katalog <Icon name="arrow" size={16} /></button>
        </div>
        <div className="client-section-heading">
          <div><span className="client-section-kicker">KREATOR LOKAL PILIHAN</span><h2>Portofolio &amp; Karya Desainer Ruang Karya</h2><p>Lihat gaya kerja para desainer sebelum memilih layanan.</p></div>
          <span className="client-work-count"><Icon name="sparkle" size={15} /> {activeWorks.length} karya</span>
        </div>
        {featuredWork ? <div
          className="portfolio-carousel"
          role="region"
          aria-roledescription="carousel"
          aria-label="Portofolio desainer Ruang Karya"
          onMouseEnter={() => setCarouselPaused(true)}
          onMouseLeave={() => setCarouselPaused(false)}
          onFocusCapture={() => setCarouselPaused(true)}
          onBlurCapture={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setCarouselPaused(false);
          }}
          onKeyDown={(event) => {
            if (event.key === 'ArrowLeft') moveSlide(-1);
            if (event.key === 'ArrowRight') moveSlide(1);
          }}
        >
          <div className="portfolio-carousel-track" style={{ transform: `translateX(-${activeSlide * 100}%)` }}>
            {activeWorks.map((service, index) => {
              const designer = designerFor(service);
              return <article className="portfolio-carousel-slide" key={service.portfolio_id || service.service_id} aria-hidden={index !== activeSlide}>
                <WorkVisual service={service} className="portfolio-banner-visual" />
                <div className="portfolio-banner-shade" />
                <div className="portfolio-banner-copy">
                  <span className="portfolio-banner-category">Karya Pilihan <i>·</i> {categoryName(service.category)}</span>
                  {service.estimated_days && <span className="portfolio-banner-eyebrow">{service.estimated_days} hari pengerjaan</span>}
                  <h3>{service.title || service.service_name}</h3>
                  <p>Karya oleh <strong>{designer?.full_name || 'Desainer Ruang Karya'}</strong><span> — {designerTitle(service.category)}</span></p>
                  {service.description && <small>{service.description}</small>}
                </div>
                <div className="portfolio-carousel-actions">
                  <button className="portfolio-banner-detail" tabIndex={index === activeSlide ? 0 : -1} onClick={() => setSelectedWork(service)}>Lihat Detail Karya</button>
                  <button className="portfolio-banner-order" tabIndex={index === activeSlide ? 0 : -1} onClick={() => showDesignerServices(service)}>Lihat Layanan <Icon name="arrow" size={15} /></button>
                </div>
              </article>;
            })}
          </div>
          {activeWorks.length > 1 && <>
            <button className="portfolio-carousel-arrow portfolio-carousel-prev" onClick={() => moveSlide(-1)} aria-label="Karya sebelumnya"><Icon name="chevron" size={20} /></button>
            <button className="portfolio-carousel-arrow portfolio-carousel-next" onClick={() => moveSlide(1)} aria-label="Karya berikutnya"><Icon name="chevron" size={20} /></button>
            <div className="portfolio-carousel-dots" aria-label="Pilih karya">
              {activeWorks.map((service, index) => <button
                key={service.portfolio_id || service.service_id}
                className={index === activeSlide ? 'portfolio-dot-active' : ''}
                onClick={() => setActiveSlide(index)}
                aria-label={`Tampilkan karya ${index + 1}: ${service.title || service.service_name}`}
                aria-current={index === activeSlide ? 'true' : undefined}
              />)}
            </div>
          </>}
        </div> : <div className="client-empty-state">Portofolio desainer akan tampil di sini setelah layanan aktif tersedia.</div>}
      </section>

      <section className="client-catalog-section" id="client-catalog">
        <div className="client-section-heading client-catalog-heading">
          <div><span className="client-section-kicker">PILIH JASA SESUAI KEBUTUHAN</span><h2>Katalog Layanan</h2><p>Bandingkan layanan, harga, dan estimasi sebelum membuat pesanan.</p></div>
          <span className="client-work-count"><strong>{catalogServices.length}</strong> layanan ditemukan</span>
        </div>
        <div className="client-catalog-toolbar">
          <div className="client-category-pills" role="tablist" aria-label="Kategori katalog">
            {catalogCategories.map(([value, label]) => <button key={value} role="tab" aria-selected={category === value} className={category === value ? 'client-category-selected' : ''} onClick={() => onCategoryChange(value)}>{label}</button>)}
          </div>
          {(designerFilter || search) && <div className="client-filter-summary">
            {designerFilter && <span>Desainer: {designers.find((item) => Number(item.user_id) === Number(designerFilter))?.full_name || 'Dipilih'} <button onClick={() => onDesignerFilterChange(null)} aria-label="Hapus filter desainer">×</button></span>}
            {search && <span>Pencarian: “{search}”</span>}
            <button className="client-clear-filters" onClick={() => { onCategoryChange('ALL'); onDesignerFilterChange(null); }}>Hapus filter</button>
          </div>}
        </div>
        {catalogServices.length ? <div className="services-grid client-services-grid">
          {catalogServices.map((service) => <ServiceCard
            key={service.service_id}
            service={service}
            studio={db.studios.find((item) => item.studio_id === service.studio_id)}
            designer={designerFor(service)}
            onOrder={onOrder}
            canOrder
          />)}
        </div> : <div className="client-empty-state"><span>Belum ada layanan yang cocok dengan pencarian ini.</span><button onClick={() => { onCategoryChange('ALL'); onDesignerFilterChange(null); }}>Tampilkan semua layanan</button></div>}
        <div className="client-print-note"><span><Icon name="sparkle" size={16} /></span><div><strong>Butuh cetak saja?</strong><small>Pilih layanan bertanda cetak, unggah file desain siap cetak, dan hemat biaya desain.</small></div><button onClick={() => onCategoryChange('PRINT_ONLY')}>Lihat harga cetak <Icon name="arrow" size={14} /></button></div>
        <details className="client-location-details">
          <summary><span><Icon name="pin" size={18} /> Lokasi &amp; jangkauan studio</span><Icon name="chevron" size={17} /></summary>
          <div className="explore-grid client-location-grid">
            <MapPanel studios={db.studios} clientLocation={clientLocation} userLocation={userLocation} setClientLocation={setClientLocation} selectedStudio={selectedStudio} setSelectedStudio={setSelectedStudio} />
            <section className="nearby-panel">
              <div className="nearby-heading"><div><div className="section-eyebrow">PARTNER TERPILIH</div><h2>Studio di sekitarmu</h2></div></div>
              <div className="studio-list">
                {db.studios.map((studio, index) => {
                  const distance = distanceInKm(clientLocation, studio.location);
                  const active = selectedStudio?.studio_id === studio.studio_id;
                  return <button key={studio.studio_id} className={`studio-row ${active ? 'studio-row-active' : ''}`} onClick={() => setSelectedStudio(studio)}>
                    <span className={`studio-avatar studio-avatar-${index + 1}`}>✳</span><span className="studio-row-copy"><strong>{studio.studio_name}</strong><small>{studio.address}</small><span><i className="online-dot" /> {distance.toFixed(1)} km <b>·</b> {db.services.filter((service) => service.studio_id === studio.studio_id).length} layanan</span></span><Icon name="arrow" size={16} className="studio-arrow" />
                  </button>;
                })}
              </div>
              {selectedStudio && <div className="selected-studio-card"><div className="selected-studio-top"><span><span className="online-dot" /> {selectedStudio.studio_name}</span><span className="rating">★ 4.9</span></div><p>{selectedStudio.address}</p><div className="selected-fee"><span>Jemput <b>{formatRupiah(selectedQuote?.fee || 0)}</b></span><span>Antar <b>{formatRupiah(selectedQuote?.fee || 0)}</b></span></div><div className="selected-note"><span className="delivery-zone-badge">{selectedQuote?.zone_label}</span><span>{selectedQuote?.distance_km?.toFixed(2) || '0.00'} km dari studio</span></div></div>}
            </section>
          </div>
        </details>
      </section>

      {selectedWork && <div className="portfolio-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedWork(null); }}>
        <section className="portfolio-modal" role="dialog" aria-modal="true" aria-labelledby="portfolio-modal-title">
          <button className="portfolio-modal-close" onClick={() => setSelectedWork(null)} aria-label="Tutup detail karya"><Icon name="close" size={18} /></button>
          <WorkVisual service={selectedWork} className="portfolio-modal-visual" />
          <div className="portfolio-modal-content">
            <span className="portfolio-card-kicker">{categoryName(selectedWork.category)}{selectedWork.estimated_days ? <> <span>·</span> {selectedWork.estimated_days} hari pengerjaan</> : null}</span>
            <h2 id="portfolio-modal-title">{selectedWork.title || selectedWork.service_name}</h2>
            <p>{selectedWork.description || 'Karya ini tersedia sebagai layanan desain dan dapat dipesan langsung melalui Ruang Karya.'}</p>
            <div className="portfolio-modal-designer"><span className="portfolio-avatar">{selectedDesigner?.full_name?.split(/\s+/).map((part) => part[0]).slice(0, 2).join('') || 'RK'}</span><div><strong>{selectedDesigner?.full_name || 'Desainer Ruang Karya'}</strong><small>Desainer Ruang Karya · Partner kreatif lokal</small></div></div>
            <button className="portfolio-modal-order" onClick={() => { setSelectedWork(null); showDesignerServices(selectedWork); }}>Lihat layanan desainer <Icon name="arrow" size={16} /></button>
          </div>
        </section>
      </div>}
    </div>
  );
}
