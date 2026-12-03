import { useEffect, useMemo, useState } from 'react';
import Icon from './Icon.jsx';
import DeliveryLocationPicker from './DeliveryLocationPicker.jsx';
import { calculateDeliveryQuote } from '../utils/geo.js';
import { formatRupiah, humanizeEnum } from '../utils/format.js';
import { calculatePrintQuote, getPrintPricing, getServicePrintType, posterPapers, posterSizes } from '../utils/printPricing.js';
import {
  bangkaBelitungRegencies,
  getPostalCodes,
  loadDistricts,
  loadRegencies,
  pangkalpinangDistricts,
  provinces,
} from '../data/wilayahIndonesia.js';
import { searchMapLocation } from '../utils/geocoding.js';
import { isValidIndonesianPhone, normalizeIndonesianPhone } from '../utils/phone.js';

const bangkaBelitung = provinces.find((province) => province.id === '19');
const pangkalpinang = bangkaBelitungRegencies.find((regency) => regency.id === '1971');
const tamanSari = pangkalpinangDistricts.find((district) => district.id === '1971040');

export default function OrderModal({ service, studio, clientLocation, currentUser, onClose, onSubmit }) {
  const [brief, setBrief] = useState('');
  const minQuantity = Math.max(1, Number(service.min_quantity) || 1);
  const [quantity, setQuantity] = useState(minQuantity);
  const [posterSize, setPosterSize] = useState('A4');
  const [posterPaper, setPosterPaper] = useState('HVS');
  const [bannerWidth, setBannerWidth] = useState('120');
  const [bannerHeight, setBannerHeight] = useState('80');
  const [bannerUnit, setBannerUnit] = useState('cm');
  const [printMode, setPrintMode] = useState('DESIGN_PRINT');
  const [designFile, setDesignFile] = useState(null);
  const [designFileError, setDesignFileError] = useState('');
  const [designPreview, setDesignPreview] = useState('');
  const [designLink, setDesignLink] = useState('');
  const [isDraggingDesign, setIsDraggingDesign] = useState(false);
  const [referenceFiles, setReferenceFiles] = useState([]);
  const [referencePreviews, setReferencePreviews] = useState([]);
  const [referenceFileError, setReferenceFileError] = useState('');
  const [referenceLink, setReferenceLink] = useState('');
  const [referenceContext, setReferenceContext] = useState('');
  const [isDraggingReferences, setIsDraggingReferences] = useState(false);
  const [deadline, setDeadline] = useState('');
  const [method, setMethod] = useState('QRIS');
  const [deliveryType, setDeliveryType] = useState(() => getServicePrintType(service) === 'NONE' ? '' : 'ANTAR');
  const [scheduledAt, setScheduledAt] = useState('');
  const [location, setLocation] = useState(() => clientLocation || studio.location || { lat: -2.12, lng: 106.11 });
  const [mapCenter, setMapCenter] = useState(() => clientLocation || studio.location || { lat: -2.12, lng: 106.11 });
  const [provinceId, setProvinceId] = useState(bangkaBelitung.id);
  const [regencies, setRegencies] = useState(bangkaBelitungRegencies);
  const [regencyId, setRegencyId] = useState(pangkalpinang.id);
  const [districts, setDistricts] = useState(pangkalpinangDistricts);
  const [districtId, setDistrictId] = useState(tamanSari.id);
  const [postalCodes, setPostalCodes] = useState(tamanSari.postalCodes);
  const [postalCode, setPostalCode] = useState(tamanSari.postalCodes[0]);
  const [manualRegency, setManualRegency] = useState('');
  const [manualDistrict, setManualDistrict] = useState('');
  const [addressDetail, setAddressDetail] = useState('');
  const [phoneNumber, setPhoneNumber] = useState(currentUser?.phone_number || '');
  const [regionError, setRegionError] = useState('');
  const [regionLoading, setRegionLoading] = useState(false);
  const [mapSearch, setMapSearch] = useState('');
  const [mapSearchError, setMapSearchError] = useState('');
  const [isSearchingMap, setIsSearchingMap] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [locationError, setLocationError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const selectedProvince = provinces.find((item) => item.id === provinceId);
  const selectedRegency = regencies.find((item) => item.id === regencyId);
  const selectedDistrict = districts.find((item) => item.id === districtId);
  const regencyName = selectedRegency?.name || manualRegency.trim();
  const districtName = selectedDistrict?.name || manualDistrict.trim();
  const addressIsComplete = Boolean(selectedProvince?.name && regencyName && districtName && postalCode);
  const phoneIsValid = isValidIndonesianPhone(phoneNumber);
  const deliveryQuote = useMemo(() => deliveryType
    ? calculateDeliveryQuote(studio.location, location, studio.service_area || [])
    : null, [deliveryType, studio.location, studio.service_area, location]);
  const deliveryFee = deliveryQuote?.fee || 0;
  const printType = getServicePrintType(service);
  const showDesignReferences = printType === 'NONE' || printMode !== 'PRINT_ONLY';
  const pricing = getPrintPricing(service.print_pricing, printType, Number(service.base_price));
  const printSpec = printType === 'POSTER'
    ? { size: posterSize, paper: posterPaper }
    : printType === 'BANNER'
      ? { width: bannerWidth, height: bannerHeight, unit: bannerUnit }
      : printType === 'SABLON' ? {} : null;
  const printQuote = useMemo(
    () => calculatePrintQuote(printType, pricing, printSpec, Number(quantity), Number(service.base_price), printMode),
    [printType, pricing, printSpec, quantity, service.base_price, printMode],
  );
  const printOnlyQuote = useMemo(
    () => calculatePrintQuote(printType, pricing, printSpec, Number(quantity), Number(service.base_price), 'PRINT_ONLY'),
    [printType, pricing, printSpec, quantity, service.base_price],
  );
  const serviceSubtotal = printQuote ? printQuote.total : Number(service.base_price) * Number(quantity || 1);
  const total = serviceSubtotal + deliveryFee;
  const covered = deliveryQuote?.is_covered || false;
  const designLinkIsValid = (() => {
    if (!designLink.trim()) return false;
    try {
      const link = new URL(designLink.trim());
      return ['http:', 'https:'].includes(link.protocol) && !link.username && !link.password;
    } catch {
      return false;
    }
  })();
  const designLinkIsInvalid = Boolean(designLink.trim()) && !designLinkIsValid;
  const referenceLinkIsValid = (() => {
    if (!referenceLink.trim()) return true;
    try {
      const link = new URL(referenceLink.trim());
      return ['http:', 'https:'].includes(link.protocol) && !link.username && !link.password;
    } catch {
      return false;
    }
  })();
  const referenceLinkIsInvalid = Boolean(referenceLink.trim()) && !referenceLinkIsValid;

  useEffect(() => {
    if (!designFile || !/^image\/(png|jpeg)$/i.test(designFile.type)) {
      setDesignPreview('');
      return undefined;
    }
    const previewUrl = URL.createObjectURL(designFile);
    setDesignPreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [designFile]);

  useEffect(() => {
    const previews = referenceFiles.map((file) => (
      /^image\/(png|jpeg|webp)$/i.test(file.type) ? URL.createObjectURL(file) : ''
    ));
    setReferencePreviews(previews);
    return () => previews.filter(Boolean).forEach((preview) => URL.revokeObjectURL(preview));
  }, [referenceFiles]);

  useEffect(() => {
    let active = true;
    setRegionLoading(true);
    setRegionError('');
    loadRegencies(provinceId)
      .then((items) => {
        if (!active) return;
        setRegencies(items);
        setRegencyId((current) => items.some((item) => item.id === current) ? current : '');
        if (!items.length) setRegionError('Daftar kabupaten/kota kosong. Kamu tetap bisa mengisi nama wilayah secara manual.');
      })
      .catch((error) => {
        if (active) {
          setRegencies([]);
          setRegencyId('');
          setRegionError(`${error.message} Isi nama kabupaten/kota dan kecamatan secara manual.`);
        }
      })
      .finally(() => { if (active) setRegionLoading(false); });
    return () => { active = false; };
  }, [provinceId]);

  useEffect(() => {
    if (!regencyId) {
      setDistricts([]);
      setDistrictId('');
      setPostalCodes([]);
      setPostalCode('');
      return undefined;
    }
    let active = true;
    setRegionLoading(true);
    setRegionError('');
    loadDistricts(regencyId)
      .then((items) => {
        if (!active) return;
        setDistricts(items);
        setDistrictId((current) => items.some((item) => item.id === current) ? current : '');
        if (!items.length) setRegionError('Daftar kecamatan kosong. Kamu bisa mengisi nama kecamatan dan kode pos secara manual.');
      })
      .catch((error) => {
        if (active) {
          setDistricts([]);
          setDistrictId('');
          setRegionError(`${error.message} Isi nama kecamatan dan kode pos secara manual.`);
        }
      })
      .finally(() => { if (active) setRegionLoading(false); });
    return () => { active = false; };
  }, [regencyId]);

  useEffect(() => {
    if (!districtId) {
      setPostalCodes([]);
      setPostalCode('');
      return;
    }
    const codes = getPostalCodes(districtId);
    setPostalCodes(codes);
    setPostalCode(codes[0] || '');
    if (selectedDistrict?.center) setMapCenter(selectedDistrict.center);
  }, [districtId, selectedDistrict]);

  const focusRegion = async (label, fallbackCenter) => {
    setRegionError('');
    if (fallbackCenter) {
      setMapCenter(fallbackCenter);
      chooseLocation(fallbackCenter);
      return;
    }
    try {
      const result = await searchMapLocation(label);
      setMapCenter(result.location);
      chooseLocation(result.location);
    } catch {
      if (!fallbackCenter) setRegionError('Peta tidak dapat mencari pusat wilayah ini. Silakan tandai titik secara manual.');
    }
  };

  const selectProvince = (event) => {
    const nextId = event.target.value;
    const nextProvince = provinces.find((item) => item.id === nextId);
    setProvinceId(nextId);
    setRegencyId('');
    setDistrictId('');
    setManualRegency('');
    setManualDistrict('');
    setPostalCode('');
    setMapCenter(nextProvince.center);
    chooseLocation(nextProvince.center);
  };

  const selectRegency = (event) => {
    const nextId = event.target.value;
    const nextRegency = regencies.find((item) => item.id === nextId);
    setRegencyId(nextId);
    setDistrictId('');
    setManualDistrict('');
    setPostalCode('');
    if (nextRegency) void focusRegion(`${nextRegency.name}, ${selectedProvince.name}`, nextRegency.center);
  };

  const selectDistrict = (event) => {
    const nextId = event.target.value;
    const nextDistrict = districts.find((item) => item.id === nextId);
    setDistrictId(nextId);
    setManualDistrict('');
    if (nextDistrict) void focusRegion(`${nextDistrict.name}, ${regencyName}, ${selectedProvince.name}`, nextDistrict.center);
  };

  const chooseLocation = (nextLocation) => {
    setLocation({ lat: Number(nextLocation.lat), lng: Number(nextLocation.lng) });
    setLocationError('');
  };

  const locateMe = () => {
    if (!navigator.geolocation) {
      setLocationError('Browser ini tidak mendukung akses lokasi.');
      return;
    }
    setIsLocating(true);
    setLocationError('');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const nextLocation = { lat: coords.latitude, lng: coords.longitude };
        chooseLocation(nextLocation);
        setMapCenter(nextLocation);
        setIsLocating(false);
      },
      (error) => {
        setLocationError(error.code === error.PERMISSION_DENIED
          ? 'Izin lokasi ditolak. Kamu tetap bisa memilih titik dengan klik atau geser pin.'
          : 'Lokasi saat ini tidak berhasil didapatkan. Pilih titik secara manual di peta.');
        setIsLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  };

  const searchLocation = async (event) => {
    event?.preventDefault?.();
    setIsSearchingMap(true);
    setMapSearchError('');
    try {
      const result = await searchMapLocation(mapSearch);
      chooseLocation(result.location);
      setMapCenter(result.location);
      setMapSearch(result.displayName);
    } catch (error) {
      setMapSearchError(error.message);
    } finally {
      setIsSearchingMap(false);
    }
  };

  const selectDesignFile = (file) => {
    setDesignFileError('');
    if (!file) {
      setDesignFile(null);
      return;
    }
    const extension = file.name.split('.').pop()?.toLowerCase();
    if (!['pdf', 'png', 'jpg', 'jpeg', 'cdr', 'ai', 'psd', 'zip'].includes(extension)) {
      setDesignFile(null);
      setDesignFileError('Format file harus PDF, PNG, JPG/JPEG, CDR, AI, PSD, atau ZIP.');
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setDesignFile(null);
      setDesignFileError('Ukuran file desain maksimal 25 MB.');
      return;
    }
    setDesignFile(file);
  };

  const addReferenceFiles = (fileList) => {
    const incomingFiles = Array.from(fileList || []);
    const acceptedFiles = [];
    let error = '';
    const allowedExtensions = ['jpg', 'jpeg', 'png', 'webp', 'pdf', 'ai', 'psd', 'cdr', 'zip'];
    incomingFiles.forEach((file) => {
      const extension = file.name.split('.').pop()?.toLowerCase();
      if (!allowedExtensions.includes(extension)) {
        error = 'Format referensi harus JPG, PNG, WEBP, PDF, AI, PSD, CDR, atau ZIP.';
        return;
      }
      if (file.size > 25 * 1024 * 1024) {
        error = 'Ukuran setiap file referensi maksimal 25 MB.';
        return;
      }
      if (referenceFiles.length + acceptedFiles.length >= 5) {
        error = 'Maksimal 5 file referensi untuk satu pesanan.';
        return;
      }
      acceptedFiles.push(file);
    });
    if (acceptedFiles.length) setReferenceFiles([...referenceFiles, ...acceptedFiles]);
    setReferenceFileError(error);
  };

  const removeReferenceFile = (indexToRemove) => {
    setReferenceFiles(referenceFiles.filter((_file, index) => index !== indexToRemove));
    setReferenceFileError('');
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!brief.trim() || !deadline || quantity < minQuantity || (deliveryType && !scheduledAt)) return;
    if (deliveryType && (!addressDetail.trim() || !addressIsComplete || !phoneIsValid)) {
      setSubmitError('Lengkapi detail alamat, wilayah, kode pos, dan nomor HP yang valid.');
      return;
    }
    if (printType !== 'NONE' && !printQuote) {
      setSubmitError('Periksa ukuran dan tarif cetak yang dipilih.');
      return;
    }
    if (printMode === 'PRINT_ONLY' && !designFile && !designLinkIsValid) {
      setSubmitError('Unggah file desain siap cetak atau masukkan tautan Google Drive/Canva yang valid.');
      return;
    }
    if (printMode === 'PRINT_ONLY' && designLinkIsInvalid) {
      setSubmitError('Perbaiki atau hapus tautan desain yang tidak valid.');
      return;
    }
    if (showDesignReferences && referenceLinkIsInvalid) {
      setSubmitError('Perbaiki tautan referensi atau hapus jika tidak digunakan.');
      return;
    }
    const delivery = deliveryType ? {
      delivery_type: deliveryType,
      location,
      scheduled_at: scheduledAt,
      phone_number: normalizeIndonesianPhone(phoneNumber),
      address: {
        detail: addressDetail.trim(),
        district: districtName,
        city: regencyName,
        province: selectedProvince.name,
        postal_code: postalCode,
      },
    } : null;
    setIsSubmitting(true);
    setSubmitError('');
    try {
      const saved = await onSubmit({
        brief: brief.trim(),
        quantity: Number(quantity),
        deadline,
        method,
        delivery,
        deliveryType,
        scheduledAt,
        deliveryFee,
        total,
        print_spec: printSpec,
        print_mode: printMode,
        design_file: printMode === 'PRINT_ONLY' ? designFile : null,
        design_link: printMode === 'PRINT_ONLY' ? designLink.trim() : '',
        reference_files: showDesignReferences ? referenceFiles : [],
        reference_link: showDesignReferences ? referenceLink.trim() : '',
        reference_context: showDesignReferences ? referenceContext.trim() : '',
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
      <section className={`order-modal ${deliveryType ? 'order-modal-delivery' : ''}`} role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <header className="modal-header"><div><div className="section-eyebrow">PESAN LAYANAN</div><h2 id="modal-title">Ceritakan kebutuhanmu</h2><p>{service.service_name} · {studio.studio_name}</p></div><button className="icon-button" onClick={onClose} aria-label="Tutup"><Icon name="close" /></button></header>
        <form onSubmit={submit}>
          {printType === 'POSTER' && <section className="print-order-fields" aria-label="Spesifikasi print poster">
            <div className="print-fields-heading"><strong>Print Poster</strong><span>{printMode === 'PRINT_ONLY' ? `${formatRupiah(pricing?.print_only_poster_rates?.[posterSize]?.[posterPaper] || 0)} / lembar` : `${formatRupiah(service.base_price)} / poster`}</span></div>
            <div className="form-grid">
              <label className="form-label">Ukuran<select value={posterSize} onChange={(event) => setPosterSize(event.target.value)}>{posterSizes.map((size) => <option key={size} value={size}>{size}{size === 'A4' ? ' · 21 × 29,7 cm' : ' · 29,7 × 42 cm'}</option>)}</select></label>
              <label className="form-label">Jenis kertas<select value={posterPaper} onChange={(event) => setPosterPaper(event.target.value)}>{posterPapers.map((paper) => <option key={paper} value={paper}>{paper === 'HVS' ? 'Kertas HVS' : 'Art Paper'}</option>)}</select></label>
            </div>
          </section>}
          {printType === 'BANNER' && <section className="print-order-fields" aria-label="Spesifikasi banner custom">
            <div className="print-fields-heading"><strong>Cetak Banner Custom</strong><span>{formatRupiah(printMode === 'PRINT_ONLY' ? pricing?.print_only_rate_per_m2 || 0 : service.base_price)} / m²</span></div>
            <div className="form-grid banner-dimension-grid">
              <label className="form-label">Lebar<input type="number" min={bannerUnit === 'm' ? '0.01' : '1'} max={bannerUnit === 'm' ? '100' : '10000'} step={bannerUnit === 'm' ? '0.01' : '0.1'} value={bannerWidth} onChange={(event) => setBannerWidth(event.target.value)} required /></label>
              <label className="form-label">Panjang<input type="number" min={bannerUnit === 'm' ? '0.01' : '1'} max={bannerUnit === 'm' ? '100' : '10000'} step={bannerUnit === 'm' ? '0.01' : '0.1'} value={bannerHeight} onChange={(event) => setBannerHeight(event.target.value)} required /></label>
              <label className="form-label">Satuan<select value={bannerUnit} onChange={(event) => setBannerUnit(event.target.value)}><option value="cm">Sentimeter (cm)</option><option value="m">Meter (m)</option></select></label>
            </div>
            {printQuote && <p className="print-area-preview">Ukuran {printQuote.width} × {printQuote.height} {printQuote.unit} · Luas {printQuote.areaM2.toFixed(2)} m²</p>}
          </section>}
          {printType === 'SABLON' && <section className="print-order-fields" aria-label="Spesifikasi sablon kaos">
            <div className="print-fields-heading"><strong>Sablon Kaos</strong><span>{formatRupiah(printMode === 'PRINT_ONLY' ? pricing?.print_only_unit_price || 0 : service.base_price)} / kaos</span></div>
            <p className="print-area-preview">Jumlah kaos mengikuti kolom jumlah di bawah. Harga paket desain + sablon memakai harga dasar layanan.</p>
          </section>}
          {printType !== 'NONE' && <section className="print-mode-section" aria-label="Pilih mode pemesanan">
            <div className="print-mode-heading"><strong>Pilih mode pemesanan</strong><span>Harga dihitung ulang otomatis</span></div>
            <div className="print-mode-options">
              <label className={`print-mode-option ${printMode === 'DESIGN_PRINT' ? 'print-mode-selected' : ''}`}>
                <input type="radio" name="print_mode" value="DESIGN_PRINT" checked={printMode === 'DESIGN_PRINT'} onChange={() => { setPrintMode('DESIGN_PRINT'); if (!deliveryType) setDeliveryType('ANTAR'); }} />
                <span><strong>Desain + Cetak</strong><small>Desainer menyiapkan desain dan studio mencetaknya.</small></span>
                <b>{formatRupiah(service.base_price)}{printType === 'BANNER' ? ' / m²' : printType === 'SABLON' ? ' / kaos' : ' / poster'}</b>
              </label>
              <label className={`print-mode-option ${printMode === 'PRINT_ONLY' ? 'print-mode-selected' : ''}`}>
                <input type="radio" name="print_mode" value="PRINT_ONLY" checked={printMode === 'PRINT_ONLY'} onChange={() => setPrintMode('PRINT_ONLY')} />
                <span><strong>Cetak Saja <em>Hemat tanpa biaya joki desain</em></strong><small>Gunakan file desain siap cetak milikmu.</small></span>
                <b>{formatRupiah(printOnlyQuote?.unitPrice || 0)}{printType === 'BANNER' ? ' / banner' : printType === 'SABLON' ? ' / kaos' : ' / lembar'}</b>
              </label>
            </div>
            {printMode === 'PRINT_ONLY' && <div className="client-design-upload">
              <label className={`client-design-dropzone ${isDraggingDesign ? 'client-design-dropzone-active' : ''}`} onDragOver={(event) => { event.preventDefault(); setIsDraggingDesign(true); }} onDragLeave={() => setIsDraggingDesign(false)} onDrop={(event) => { event.preventDefault(); setIsDraggingDesign(false); selectDesignFile(event.dataTransfer.files[0]); }}>
                {designPreview ? <img src={designPreview} alt="Pratinjau desain siap cetak" /> : <span className="client-design-file-icon"><Icon name="box" size={22} />{designFile ? designFile.name : 'Tarik file desain ke sini'}</span>}
                <input type="file" accept=".pdf,.png,.jpg,.jpeg,.cdr,.ai,.psd,.zip,application/pdf,image/png,image/jpeg,application/zip" onChange={(event) => selectDesignFile(event.target.files[0])} />
                <span className="client-design-upload-action">{designFile ? 'Ganti file' : 'Pilih file desain'}</span>
              </label>
              <small className="client-design-note">{designFile ? `${designFile.name} · ${(designFile.size / 1024 / 1024).toFixed(2)} MB` : 'PDF, PNG, JPG/JPEG, CDR, AI, PSD, ZIP · Maks. 25 MB'}</small>
              {designFileError && <p className="field-validation-error" role="alert">{designFileError}</p>}
              <label className="form-label">Atau tautan file Google Drive / Canva
                <input type="url" maxLength="2048" value={designLink} onChange={(event) => setDesignLink(event.target.value)} placeholder="https://drive.google.com/... atau https://www.canva.com/..." />
              </label>
              {designLink.trim() && !designLinkIsValid && <small className="field-validation-error">Masukkan tautan lengkap yang diawali http:// atau https://.</small>}
              {!designFile && !designLink.trim() && <small className="field-validation-error">Wajib unggah file atau masukkan tautan sebelum membuat pesanan.</small>}
            </div>}
          </section>}
          {showDesignReferences && <section className="design-reference-upload" aria-label="Referensi desain client">
            <div className="design-reference-heading"><strong>Referensi desain untuk Designer</strong><span>Opsional · Maks. 5 file, 25 MB per file</span></div>
            <label className={`design-reference-dropzone ${isDraggingReferences ? 'design-reference-dropzone-active' : ''}`}
              onDragOver={(event) => { event.preventDefault(); setIsDraggingReferences(true); }}
              onDragLeave={() => setIsDraggingReferences(false)}
              onDrop={(event) => { event.preventDefault(); setIsDraggingReferences(false); addReferenceFiles(event.dataTransfer.files); }}>
              <span><Icon name="box" size={20} /><strong>Tarik file referensi ke sini</strong><small>JPG, PNG, WEBP, PDF, AI, PSD, CDR, ZIP</small></span>
              <input type="file" multiple accept=".jpg,.jpeg,.png,.webp,.pdf,.ai,.psd,.cdr,.zip,image/jpeg,image/png,image/webp,application/pdf,application/zip" onChange={(event) => { addReferenceFiles(event.target.files); event.target.value = ''; }} />
              <b>Pilih file</b>
            </label>
            {referenceFiles.length > 0 && <div className="design-reference-file-list">
              {referenceFiles.map((file, index) => <div className="design-reference-file" key={`${file.name}-${file.lastModified}-${index}`}>
                {referencePreviews[index]
                  ? <img src={referencePreviews[index]} alt={`Pratinjau ${file.name}`} />
                  : <span className="design-reference-file-icon"><Icon name="box" size={17} />{file.name.split('.').pop()?.toUpperCase()}</span>}
                <span className="design-reference-file-copy"><strong title={file.name}>{file.name}</strong><small>{(file.size / 1024 / 1024).toFixed(2)} MB</small></span>
                <button type="button" className="text-button" onClick={() => removeReferenceFile(index)} aria-label={`Hapus ${file.name}`}>Hapus</button>
              </div>)}
            </div>}
            {referenceFileError && <p className="field-validation-error" role="alert">{referenceFileError}</p>}
            <label className="form-label">Link referensi eksternal (Pinterest, Google Drive, Figma)
              <input type="url" maxLength="2048" value={referenceLink} onChange={(event) => setReferenceLink(event.target.value)} placeholder="https://pinterest.com/... atau https://figma.com/..." aria-invalid={referenceLinkIsInvalid} />
            </label>
            {referenceLinkIsInvalid && <small className="field-validation-error">Masukkan tautan lengkap yang diawali http:// atau https://.</small>}
            <label className="form-label">Catatan konteks referensi
              <textarea rows="2" maxLength="2000" value={referenceContext} onChange={(event) => setReferenceContext(event.target.value)} placeholder="Bagian mana yang disukai atau ingin dijadikan inspirasi?" />
            </label>
          </section>}
          <label className="form-label">{printType === 'NONE' ? 'Brief desain / sablon' : 'Catatan atau instruksi tambahan'} <span>*</span><textarea rows="3" placeholder={printType === 'NONE' ? 'Ceritakan ide, ukuran, warna, referensi, atau detail lain...' : 'Tulis catatan bahan, warna, finishing, atau instruksi cetak lainnya...'} value={brief} onChange={(event) => setBrief(event.target.value)} required /></label>
          <div className="form-grid">
            <label className="form-label">Jumlah {printType === 'POSTER' ? '(lembar)' : printType === 'BANNER' ? '(banner)' : printType === 'SABLON' ? '(kaos)' : ''} <span>*</span><input type="number" min={minQuantity} max="500" value={quantity} onChange={(event) => setQuantity(Math.max(minQuantity, Number(event.target.value)))} required /></label>
            <label className="form-label">Deadline <span>*</span><input type="date" min={new Date().toISOString().slice(0, 10)} value={deadline} onChange={(event) => setDeadline(event.target.value)} required /></label>
          </div>
          <div className="form-label">Metode pembayaran</div>
          <div className="payment-options">{['QRIS', 'EWALLET', 'TRANSFER', ...(printType === 'NONE' ? [] : ['COD'])].map((option) => <button type="button" key={option} className={`payment-option ${method === option ? 'payment-selected' : ''}`} onClick={() => setMethod(option)}><span className={`payment-logo pay-${option.toLowerCase()}`}>{option === 'EWALLET' ? 'e' : option === 'TRANSFER' ? '↗' : option === 'COD' ? 'Rp' : '▦'}</span>{option === 'COD' ? 'Bayar di Tempat (COD)' : humanizeEnum(option)}{method === option && <span className="payment-check">✓</span>}</button>)}</div>
          {method === 'COD' && <p className="cod-payment-note">Bayar tunai saat hasil cetak diterima. Opsi ini hanya tersedia untuk layanan fisik.</p>}
          {printType === 'NONE'
            ? <div className="digital-delivery-note"><strong>Pengiriman hasil secara online</strong><span>File hasil desain akan dikirim lewat halaman pesanan. Desainer dapat mengunggah file hingga 100 MB atau membagikan tautan Google Drive.</span></div>
            : <label className="form-label">Pengiriman cetakan <span className="optional">{printMode === 'DESIGN_PRINT' ? 'wajib' : 'opsional'}</span>
              <select value={deliveryType} required={printMode === 'DESIGN_PRINT'} onChange={(event) => { setDeliveryType(event.target.value); setSubmitError(''); }}>{printMode === 'PRINT_ONLY' && <option value="">Ambil sendiri (tanpa kurir)</option>}<option value="ANTAR">Antar hasil cetakan</option></select>
            </label>}
          {deliveryType && <section className="delivery-fields">
            <div className="delivery-address-heading"><strong>Lokasi pengantaran</strong><span>Pilih pin tepat di peta</span></div>
            <div className="form-grid delivery-region-grid">
              <label className="form-label">Provinsi <span>*</span><select value={provinceId} onChange={selectProvince} required>{provinces.map((province) => <option key={province.id} value={province.id}>{province.name}</option>)}</select></label>
              <label className="form-label">Kabupaten / Kota <span>*</span>{regencies.length
                ? <select value={regencyId} onChange={selectRegency} required><option value="">Pilih kabupaten/kota</option>{regencies.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
                : <input value={manualRegency} onChange={(event) => setManualRegency(event.target.value)} placeholder="Ketik kabupaten/kota" required />}</label>
              <label className="form-label">Kecamatan <span>*</span>{districts.length
                ? <select value={districtId} onChange={selectDistrict} disabled={!regencyId} required><option value="">Pilih kecamatan</option>{districts.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
                : <input value={manualDistrict} onChange={(event) => setManualDistrict(event.target.value)} placeholder="Ketik kecamatan" disabled={!regencyName} required />}</label>
              <label className="form-label">Kode pos <span>*</span>{postalCodes.length
                ? <select value={postalCode} onChange={(event) => setPostalCode(event.target.value)} required>{postalCodes.map((code) => <option key={code} value={code}>{code}</option>)}</select>
                : <input inputMode="numeric" pattern="[0-9]{5}" maxLength="5" value={postalCode} onChange={(event) => setPostalCode(event.target.value)} placeholder="5 digit kode pos" required />}</label>
            </div>
            {(regionLoading || regionError) && <p className={`region-message ${regionError ? 'region-message-error' : ''}`}>{regionLoading ? 'Memuat daftar wilayah…' : regionError}</p>}
            <label className="form-label">Nama lokasi / detail alamat <span>*</span><input value={addressDetail} onChange={(event) => setAddressDetail(event.target.value)} placeholder="Nama jalan, nomor rumah, kost/kampus/toko, patokan" maxLength="255" required /></label>
            <label className="form-label">Nomor HP klien <span>*</span><input type="tel" autoComplete="tel" value={phoneNumber} onChange={(event) => setPhoneNumber(event.target.value)} placeholder="08xxxxxxxxxx atau +628xxxxxxxxxx" required aria-invalid={Boolean(phoneNumber) && !phoneIsValid} />{phoneNumber && !phoneIsValid && <small className="field-validation-error">Masukkan nomor Indonesia 10–15 digit, diawali 08 atau +62.</small>}</label>
            <div className="delivery-map-search">
              <label htmlFor="delivery-map-search">Cari tempat di peta</label>
              <div><input id="delivery-map-search" value={mapSearch} onChange={(event) => setMapSearch(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void searchLocation(event); } }} placeholder="Cari jalan, kampus, toko, atau patokan" /><button className="outline-button" type="button" onClick={searchLocation} disabled={isSearchingMap}>{isSearchingMap ? 'Mencari…' : 'Cari'}</button></div>
            </div>
            {mapSearchError && <p className="field-validation-error" role="alert">{mapSearchError}</p>}
            <div className="delivery-map-toolbar"><span><Icon name="pin" size={14} /> Klik peta atau geser pin untuk menandai titik</span><button className="map-location-button" type="button" onClick={locateMe} disabled={isLocating}>{isLocating ? 'Mencari lokasi…' : 'Gunakan Lokasi Saya Saat Ini'}</button></div>
            {locationError && <p className="field-validation-error" role="alert">{locationError}</p>}
            <DeliveryLocationPicker studio={studio} location={location} onChange={chooseLocation} mapCenter={mapCenter} />
            <div className="delivery-location-summary">
              <span><small>LATITUDE</small><strong>{location.lat.toFixed(6)}</strong></span>
              <span><small>LONGITUDE</small><strong>{location.lng.toFixed(6)}</strong></span>
              <span><small>JARAK DARI STUDIO</small><strong>{(deliveryQuote?.distance_km || 0).toFixed(2)} km</strong></span>
            </div>
            <div className={`coverage-hint ${covered ? 'hint-success' : 'hint-warning'}`}><Icon name="pin" size={15} /><span><strong>{deliveryQuote?.zone_label}</strong><br />Jarak {deliveryQuote?.distance_km.toFixed(2)} km · Estimasi ongkos {humanizeEnum(deliveryType)}: {formatRupiah(deliveryFee)}.</span></div>
            <label className="form-label">Jadwal pengantaran <span>*</span><input type="datetime-local" value={scheduledAt} onChange={(event) => setScheduledAt(event.target.value)} required /></label>
          </section>}
          <div className="order-summary">
            {printQuote
              ? printMode === 'PRINT_ONLY'
                ? <><span><span>Biaya joki desain</span><b>{formatRupiah(0)}</b></span><span><span>Biaya cetak · {quantity} × {formatRupiah(printQuote.unitPrice)}</span><b>{formatRupiah(printQuote.printSubtotal)}</b></span></>
                : <span><span>Paket desain + cetak · {quantity} × {formatRupiah(printQuote.unitPrice)}{printType === 'BANNER' ? ' per banner' : printType === 'SABLON' ? ' per kaos' : ' per poster'}</span><b>{formatRupiah(printQuote.subtotal)}</b></span>
              : <span><span>{quantity} × {service.service_name}</span><b>{formatRupiah(service.base_price * Number(quantity || 1))}</b></span>}
            {deliveryType && <span><span>Ongkos {humanizeEnum(deliveryType)} · {deliveryQuote?.zone_label}</span><b>{formatRupiah(deliveryFee)}</b></span>}
            <div><strong>Total pembayaran</strong><strong>{formatRupiah(total)}</strong></div>
          </div>
          {submitError && <p className="form-submit-error" role="alert">{submitError}</p>}
          <footer className="modal-footer"><span>Estimasi pengerjaan <strong>{service.estimated_days} hari</strong></span><button className="primary-button" type="submit" disabled={isSubmitting || (printMode === 'PRINT_ONLY' && ((!designFile && !designLinkIsValid) || designLinkIsInvalid))}>{isSubmitting ? 'Menyimpan…' : <>{printMode === 'PRINT_ONLY' ? 'Buat Pesanan Cetak' : 'Buat pesanan'} <Icon name="arrow" size={16} /></>}</button></footer>
        </form>
      </section>
    </div>
  );
}
