import { useMemo, useState } from 'react';
import Icon from '../components/Icon.jsx';
import ServiceCard from '../components/ServiceCard.jsx';
import { categories } from '../data/schema.js';
import { humanizeEnum } from '../utils/format.js';
import { getPrintStartingPrice } from '../utils/printPricing.js';

export default function CatalogPage({ db, onOrder, canOrder }) {
  const [category, setCategory] = useState('ALL');
  const [studio, setStudio] = useState('ALL');
  const [days, setDays] = useState('ALL');
  const [maxPrice, setMaxPrice] = useState('');
  const filtered = useMemo(() => db.services.filter((service) => (
    Number(service.is_active ?? 1) === 1
    && (category === 'ALL' || service.category === category)
    && (studio === 'ALL' || service.studio_id === Number(studio))
    && (days === 'ALL' || service.estimated_days <= Number(days))
    && (!maxPrice || getPrintStartingPrice(service) <= Number(maxPrice))
  )), [db.services, category, studio, days, maxPrice]);
  return (
    <div className="page-content">
      <div className="page-heading"><div><div className="welcome-overline">KARYA LOKAL, KUALITAS NASIONAL</div><h1>Temukan layanan <span>yang kamu butuhkan.</span></h1><p>Dari ide pertama sampai hasil jadi, partner kreatif lokal siap bantu.</p></div><div className="catalog-count"><strong>{filtered.length.toString().padStart(2, '0')}</strong><span>layanan tersedia</span></div></div>
      <div className="catalog-toolbar">
        <div className="filter-title"><Icon name="grid" size={17} /> Kategori</div>
        <div className="category-pills"><button className={category === 'ALL' ? 'category-active' : ''} onClick={() => setCategory('ALL')}>Semua</button>{categories.map((item) => <button key={item} className={category === item ? 'category-active' : ''} onClick={() => setCategory(item)}>{humanizeEnum(item)}</button>)}</div>
        <div className="filter-controls"><label>Studio<select value={studio} onChange={(event) => setStudio(event.target.value)}><option value="ALL">Semua studio</option>{db.studios.map((item) => <option key={item.studio_id} value={item.studio_id}>{item.studio_name}</option>)}</select></label><label>Estimasi<select value={days} onChange={(event) => setDays(event.target.value)}><option value="ALL">Semua durasi</option><option value="2">Maks. 2 hari</option><option value="4">Maks. 4 hari</option><option value="7">Maks. 7 hari</option></select></label><label>Harga maks.<input type="number" min="0" placeholder="Rp 1.000.000" value={maxPrice} onChange={(event) => setMaxPrice(event.target.value)} /></label></div>
      </div>
      {filtered.length ? <div className="services-grid">{filtered.map((service) => <ServiceCard key={service.service_id} service={service} studio={db.studios.find((item) => item.studio_id === service.studio_id)} onOrder={onOrder} canOrder={canOrder} />)}</div>
        : <div className="empty-state"><span>⌕</span><h3>Belum ada layanan yang cocok</h3><p>Coba ubah kategori atau filter yang kamu pilih.</p><button className="outline-button" onClick={() => { setCategory('ALL'); setStudio('ALL'); setDays('ALL'); setMaxPrice(''); }}>Hapus semua filter</button></div>}
      <div className="catalog-footnote"><span>✳</span> Semua partner telah diverifikasi oleh tim RuangKarya Pangkalpinang.</div>
    </div>
  );
}
