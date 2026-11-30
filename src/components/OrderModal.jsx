import { useMemo, useState } from 'react';
import Icon from './Icon.jsx';
import { estimateDeliveryFee, distanceInKm, isInsidePolygon } from '../utils/geo.js';
import { formatRupiah, humanizeEnum } from '../utils/format.js';

export default function OrderModal({ service, studio, clientLocation, onClose, onSubmit }) {
  const [brief, setBrief] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [deadline, setDeadline] = useState('');
  const [method, setMethod] = useState('QRIS');
  const [deliveryType, setDeliveryType] = useState('');
  const [scheduledAt, setScheduledAt] = useState('');
  const [locationText, setLocationText] = useState('Jl. Ahmad Yani, Taman Sari, Pangkalpinang');
  const deliveryFee = useMemo(() => deliveryType
    ? estimateDeliveryFee(distanceInKm(studio.location, clientLocation), deliveryType)
    : 0, [deliveryType, studio.location, clientLocation]);
  const total = service.base_price * Number(quantity || 1) + deliveryFee;
  const covered = isInsidePolygon(clientLocation, studio.service_area);

  const submit = (event) => {
    event.preventDefault();
    if (!brief.trim() || !deadline || (deliveryType && !scheduledAt)) return;
    onSubmit({ brief: brief.trim(), quantity: Number(quantity), deadline, method, deliveryType, scheduledAt, locationText, deliveryFee, total });
  };

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="order-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <header className="modal-header"><div><div className="section-eyebrow">PESAN LAYANAN</div><h2 id="modal-title">Ceritakan kebutuhanmu</h2><p>{service.service_name} · {studio.studio_name}</p></div><button className="icon-button" onClick={onClose} aria-label="Tutup"><Icon name="close" /></button></header>
        <form onSubmit={submit}>
          <label className="form-label">Brief desain / sablon <span>*</span><textarea rows="3" placeholder="Ceritakan ide, ukuran, warna, referensi, atau detail lain..." value={brief} onChange={(event) => setBrief(event.target.value)} required /></label>
          <div className="form-grid">
            <label className="form-label">Jumlah <span>*</span><input type="number" min="1" max="500" value={quantity} onChange={(event) => setQuantity(Math.max(1, Number(event.target.value)))} required /></label>
            <label className="form-label">Deadline <span>*</span><input type="date" min={new Date().toISOString().slice(0, 10)} value={deadline} onChange={(event) => setDeadline(event.target.value)} required /></label>
          </div>
          <div className="form-label">Metode pembayaran</div>
          <div className="payment-options">{['QRIS', 'EWALLET', 'TRANSFER'].map((option) => <button type="button" key={option} className={`payment-option ${method === option ? 'payment-selected' : ''}`} onClick={() => setMethod(option)}><span className={`payment-logo pay-${option.toLowerCase()}`}>{option === 'EWALLET' ? 'e' : option === 'TRANSFER' ? '↗' : '▦'}</span>{humanizeEnum(option)}{method === option && <span className="payment-check">✓</span>}</button>)}</div>
          <label className="form-label">Antar-jemput <span className="optional">opsional</span>
            <select value={deliveryType} onChange={(event) => setDeliveryType(event.target.value)}><option value="">Tanpa antar-jemput</option><option value="JEMPUT">Jemput bahan / barang</option><option value="ANTAR">Antar hasil pesanan</option></select>
          </label>
          {deliveryType && <div className="delivery-fields">
            <label className="form-label">Titik lokasi <input value={locationText} onChange={(event) => setLocationText(event.target.value)} required /></label>
            <label className="form-label">Jadwal {deliveryType === 'JEMPUT' ? 'penjemputan' : 'pengantaran'} <input type="datetime-local" value={scheduledAt} onChange={(event) => setScheduledAt(event.target.value)} required /></label>
            <div className={`coverage-hint ${covered ? 'hint-success' : 'hint-warning'}`}><Icon name="pin" size={15} />{covered ? 'Alamatmu ada di area layanan studio.' : 'Lokasimu mungkin di luar area layanan studio.'} Ongkos estimasi {formatRupiah(deliveryFee)}.</div>
          </div>}
          <div className="order-summary"><span><span>{quantity} × {service.service_name}</span><b>{formatRupiah(service.base_price * Number(quantity || 1))}</b></span>{deliveryType && <span><span>Ongkos {humanizeEnum(deliveryType)}</span><b>{formatRupiah(deliveryFee)}</b></span>}<div><strong>Total pembayaran</strong><strong>{formatRupiah(total)}</strong></div></div>
          <footer className="modal-footer"><span>Estimasi pengerjaan <strong>{service.estimated_days} hari</strong></span><button className="primary-button" type="submit">Buat pesanan <Icon name="arrow" size={16} /></button></footer>
        </form>
      </section>
    </div>
  );
}
