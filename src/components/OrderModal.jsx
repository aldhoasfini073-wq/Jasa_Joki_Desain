import { useMemo, useState } from 'react';
import Icon from './Icon.jsx';
import { estimateDeliveryFee, distanceInKm, isInsidePolygon } from '../utils/geo.js';
import { formatRupiah, humanizeEnum } from '../utils/format.js';
import { calculatePrintQuote, getPrintPricing, posterPapers, posterSizes } from '../utils/printPricing.js';

export default function OrderModal({ service, studio, clientLocation, onClose, onSubmit }) {
  const [brief, setBrief] = useState('');
  const minQuantity = Math.max(1, Number(service.min_quantity) || 1);
  const [quantity, setQuantity] = useState(minQuantity);
  const [posterSize, setPosterSize] = useState('A4');
  const [posterPaper, setPosterPaper] = useState('HVS');
  const [bannerWidth, setBannerWidth] = useState('120');
  const [bannerHeight, setBannerHeight] = useState('80');
  const [bannerUnit, setBannerUnit] = useState('cm');
  const [needsDesign, setNeedsDesign] = useState(false);
  const [deadline, setDeadline] = useState('');
  const [method, setMethod] = useState('QRIS');
  const [deliveryType, setDeliveryType] = useState('');
  const [scheduledAt, setScheduledAt] = useState('');
  const [locationText, setLocationText] = useState('Jl. Ahmad Yani, Taman Sari, Pangkalpinang');
  const [submitError, setSubmitError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const deliveryFee = useMemo(() => deliveryType
    ? estimateDeliveryFee(distanceInKm(studio.location, clientLocation), deliveryType)
    : 0, [deliveryType, studio.location, clientLocation]);
  const printType = service.print_type || 'NONE';
  const pricing = getPrintPricing(service.print_pricing, printType, Number(service.base_price));
  const printSpec = printType === 'POSTER'
    ? { size: posterSize, paper: posterPaper, needs_design: needsDesign }
    : printType === 'BANNER'
      ? { width: bannerWidth, height: bannerHeight, unit: bannerUnit, needs_design: needsDesign }
      : null;
  const printQuote = useMemo(
    () => calculatePrintQuote(printType, pricing, printSpec, Number(quantity), Number(service.base_price)),
    [printType, pricing, printSpec, quantity, service.base_price],
  );
  const serviceSubtotal = printQuote ? printQuote.subtotal + printQuote.designFee : Number(service.base_price) * Number(quantity || 1);
  const total = serviceSubtotal + deliveryFee;
  const covered = isInsidePolygon(clientLocation, studio.service_area);

  const submit = async (event) => {
    event.preventDefault();
    if (!brief.trim() || !deadline || quantity < minQuantity || (deliveryType && !scheduledAt)) return;
    if (printType !== 'NONE' && !printQuote) {
      setSubmitError('Periksa ukuran dan tarif cetak yang dipilih.');
      return;
    }
    setIsSubmitting(true);
    setSubmitError('');
    try {
      const saved = await onSubmit({
        brief: brief.trim(),
        quantity: Number(quantity),
        deadline,
        method,
        deliveryType,
        scheduledAt,
        locationText,
        deliveryFee,
        total,
        print_spec: printSpec,
      });
      if (!saved) setSubmitError('Pesanan belum tersimpan. Periksa pesan koneksi database di halaman.');
    } catch (error) {
      setSubmitError(error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="order-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <header className="modal-header"><div><div className="section-eyebrow">PESAN LAYANAN</div><h2 id="modal-title">Ceritakan kebutuhanmu</h2><p>{service.service_name} · {studio.studio_name}</p></div><button className="icon-button" onClick={onClose} aria-label="Tutup"><Icon name="close" /></button></header>
        <form onSubmit={submit}>
          {printType === 'POSTER' && <section className="print-order-fields" aria-label="Spesifikasi print poster">
            <div className="print-fields-heading"><strong>Print Poster</strong><span>Tarif per lembar</span></div>
            <div className="form-grid">
              <label className="form-label">Ukuran<select value={posterSize} onChange={(event) => setPosterSize(event.target.value)}>{posterSizes.map((size) => <option key={size} value={size}>{size}{size === 'A4' ? ' · 21 × 29,7 cm' : ' · 29,7 × 42 cm'}</option>)}</select></label>
              <label className="form-label">Jenis kertas<select value={posterPaper} onChange={(event) => setPosterPaper(event.target.value)}>{posterPapers.map((paper) => <option key={paper} value={paper}>{paper === 'HVS' ? 'Kertas HVS' : 'Art Paper'}</option>)}</select></label>
            </div>
            <label className="print-design-option"><input type="checkbox" checked={needsDesign} onChange={(event) => setNeedsDesign(event.target.checked)} /><span>Perlu desain poster baru <small>{formatRupiah(pricing?.design_fee || 0)} biaya desain</small></span></label>
          </section>}
          {printType === 'BANNER' && <section className="print-order-fields" aria-label="Spesifikasi banner custom">
            <div className="print-fields-heading"><strong>Cetak Banner Custom</strong><span>{formatRupiah(pricing?.rate_per_m2 || 0)} / m²</span></div>
            <div className="form-grid banner-dimension-grid">
              <label className="form-label">Lebar<input type="number" min={bannerUnit === 'm' ? '0.01' : '1'} max={bannerUnit === 'm' ? '100' : '10000'} step={bannerUnit === 'm' ? '0.01' : '0.1'} value={bannerWidth} onChange={(event) => setBannerWidth(event.target.value)} required /></label>
              <label className="form-label">Panjang<input type="number" min={bannerUnit === 'm' ? '0.01' : '1'} max={bannerUnit === 'm' ? '100' : '10000'} step={bannerUnit === 'm' ? '0.01' : '0.1'} value={bannerHeight} onChange={(event) => setBannerHeight(event.target.value)} required /></label>
              <label className="form-label">Satuan<select value={bannerUnit} onChange={(event) => setBannerUnit(event.target.value)}><option value="cm">Sentimeter (cm)</option><option value="m">Meter (m)</option></select></label>
            </div>
            {printQuote && <p className="print-area-preview">Ukuran {printQuote.width} × {printQuote.height} {printQuote.unit} · Luas {printQuote.areaM2.toFixed(2)} m²</p>}
            <label className="print-design-option"><input type="checkbox" checked={needsDesign} onChange={(event) => setNeedsDesign(event.target.checked)} /><span>Perlu desain banner baru <small>{formatRupiah(pricing?.design_fee || 0)} biaya desain</small></span></label>
          </section>}
          <label className="form-label">{printType === 'NONE' ? 'Brief desain / sablon' : 'Catatan atau instruksi tambahan'} <span>*</span><textarea rows="3" placeholder={printType === 'NONE' ? 'Ceritakan ide, ukuran, warna, referensi, atau detail lain...' : 'Tulis catatan bahan, warna, finishing, atau instruksi cetak lainnya...'} value={brief} onChange={(event) => setBrief(event.target.value)} required /></label>
          <div className="form-grid">
            <label className="form-label">Jumlah {printType === 'POSTER' ? '(lembar)' : printType === 'BANNER' ? '(banner)' : ''} <span>*</span><input type="number" min={minQuantity} max="500" value={quantity} onChange={(event) => setQuantity(Math.max(minQuantity, Number(event.target.value)))} required /></label>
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
          <div className="order-summary">
            {printQuote
              ? <><span><span>{quantity} × {formatRupiah(printQuote.unitPrice)} tarif cetak</span><b>{formatRupiah(printQuote.subtotal)}</b></span>
                {needsDesign && <span><span>Biaya desain baru</span><b>{formatRupiah(printQuote.designFee)}</b></span>}</>
              : <span><span>{quantity} × {service.service_name}</span><b>{formatRupiah(service.base_price * Number(quantity || 1))}</b></span>}
            {deliveryType && <span><span>Ongkos {humanizeEnum(deliveryType)}</span><b>{formatRupiah(deliveryFee)}</b></span>}
            <div><strong>Total pembayaran</strong><strong>{formatRupiah(total)}</strong></div>
          </div>
          {submitError && <p className="form-submit-error" role="alert">{submitError}</p>}
          <footer className="modal-footer"><span>Estimasi pengerjaan <strong>{service.estimated_days} hari</strong></span><button className="primary-button" type="submit" disabled={isSubmitting}>{isSubmitting ? 'Menyimpan…' : <>Buat pesanan <Icon name="arrow" size={16} /></>}</button></footer>
        </form>
      </section>
    </div>
  );
}
