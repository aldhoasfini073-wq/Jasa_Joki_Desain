import { useEffect, useMemo, useState } from 'react';
import Icon from '../components/Icon.jsx';
import { categories } from '../data/schema.js';
import { formatRupiah, humanizeEnum } from '../utils/format.js';
import {
  defaultBannerPricing,
  defaultPosterPricing,
  defaultSablonPricing,
  getPrintPricing,
  getPrintStartingPrice,
  getServicePrintType,
  posterPapers,
  posterSizes,
  printTypes,
} from '../utils/printPricing.js';

const uploadLimit = 10 * 1024 * 1024;
const sourceLimit = 20 * 1024 * 1024;

async function compressImage(file) {
  const image = await createImageBitmap(file);
  try {
    let scale = Math.min(1, 2400 / Math.max(image.width, image.height));
    let quality = 0.86;
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Browser tidak dapat memproses gambar.');
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
      if (!blob) throw new Error('Browser gagal mengompres gambar.');
      if (blob.size <= uploadLimit) {
        const extension = blob.type === 'image/jpeg' ? '.jpg' : blob.type === 'image/png' ? '.png' : '.webp';
        const filename = file.name.replace(/\.[^.]+$/, '') + extension;
        return new File([blob], filename, { type: blob.type || 'image/webp', lastModified: file.lastModified });
      }
      if (attempt % 3 === 2) scale *= 0.82;
      quality = Math.max(0.45, quality - 0.08);
    }
  } finally {
    image.close();
  }
  throw new Error('Ukuran gambar tetap melebihi 10 MB setelah dikompres.');
}

function CatalogImage({ service }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [service.image_url]);
  const showImage = service.image_url && !failed;
  return (
    <div className={`admin-catalog-image catalog-image-${service.category.toLowerCase()}`}>
      {showImage
        ? <img src={service.image_url} alt={`Contoh ${service.service_name}`} onError={() => setFailed(true)} />
        : <span aria-hidden="true">{service.category === 'SABLON' ? '▤' : service.category === 'POSTER' ? '▧' : '✳'}</span>}
      <span className="service-category-admin">{humanizeEnum(service.category)}</span>
    </div>
  );
}

function ServiceForm({ service, studios, designers, onClose, onSave }) {
  const initialPrintType = getServicePrintType(service);
  const [form, setForm] = useState(() => ({
    service_name: service?.service_name || '',
    category: service?.category || 'LOGO',
    studio_id: service?.studio_id || studios[0]?.studio_id || '',
    designer_id: service?.designer_id || designers[0]?.user_id || '',
    base_price: service?.base_price ?? '',
    estimated_days: service?.estimated_days ?? 1,
    min_quantity: service?.min_quantity ?? 1,
    description: service?.description || '',
    image_url: service?.image_url || '',
    is_active: service ? Number(service.is_active) : 1,
    print_type: initialPrintType,
    print_pricing: getPrintPricing(service?.print_pricing, initialPrintType, Number(service?.base_price) || 0),
  }));
  const [selectedImage, setSelectedImage] = useState(null);
  const [filePreview, setFilePreview] = useState(null);
  const [imageFailed, setImageFailed] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isCompressing, setIsCompressing] = useState(false);
  const [formError, setFormError] = useState('');
  const [imageNotice, setImageNotice] = useState('');

  useEffect(() => {
    if (!selectedImage) {
      setFilePreview(null);
      return undefined;
    }
    const objectUrl = URL.createObjectURL(selectedImage);
    setFilePreview(objectUrl);
    setImageFailed(false);
    return () => URL.revokeObjectURL(objectUrl);
  }, [selectedImage]);

  const setField = (field, value) => setForm((current) => ({ ...current, [field]: value }));
  const setPrintType = (printType) => setForm((current) => {
    const defaults = printType === 'POSTER' ? defaultPosterPricing
      : printType === 'BANNER' ? defaultBannerPricing
        : defaultSablonPricing;
    return {
      ...current,
      print_type: printType,
      print_pricing: printType === 'NONE'
        ? current.print_pricing
        : getPrintPricing(current.print_pricing || defaults, printType, Number(current.base_price) || 0),
    };
  });
  const setCategory = (category) => {
    setField('category', category);
    if (category === 'SABLON' && form.print_type === 'NONE') setPrintType('SABLON');
    if (category !== 'SABLON' && form.print_type === 'SABLON') setPrintType('NONE');
  };
  const setPosterRate = (size, paper, value) => setForm((current) => ({
    ...current,
    print_pricing: {
      ...current.print_pricing,
      print_only_poster_rates: {
        ...current.print_pricing.print_only_poster_rates,
        [size]: { ...current.print_pricing.print_only_poster_rates[size], [paper]: value },
      },
    },
  }));

  const handleImage = async (file) => {
    if (!file) return;
    setSelectedImage(null);
    setImageNotice('');
    setFormError('');
    const supportedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!supportedTypes.includes(file.type)) {
      setFormError('Pilih gambar JPG, PNG, atau WEBP.');
      return;
    }
    if (file.size > sourceLimit) {
      setFormError('Ukuran foto sumber maksimal 20 MB.');
      return;
    }
    if (file.size <= uploadLimit) {
      setSelectedImage(file);
      return;
    }
    setIsCompressing(true);
    try {
      const compressed = await compressImage(file);
      setSelectedImage(compressed);
      setImageNotice(`Dikompres otomatis: ${(file.size / 1024 / 1024).toFixed(2)} MB → ${(compressed.size / 1024 / 1024).toFixed(2)} MB.`);
    } catch (error) {
      setFormError(error.message || 'Foto tidak dapat dikompres. Coba simpan ulang sebagai JPG, PNG, atau WEBP.');
    } finally {
      setIsCompressing(false);
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    if (Number(form.base_price) < 0 || Number(form.estimated_days) < 1 || Number(form.min_quantity) < 1) {
      setFormError('Harga tidak boleh negatif. Estimasi dan jumlah minimal harus lebih dari 0.');
      return;
    }
    if (form.print_type === 'POSTER'
      && posterSizes.some((size) => posterPapers.some((paper) => Number(form.print_pricing.print_only_poster_rates[size][paper]) <= 0))) {
      setFormError('Lengkapi tarif cetak saja A4/A3 untuk Kertas HVS dan Art Paper.');
      return;
    }
    if (form.print_type === 'BANNER' && Number(form.print_pricing.print_only_rate_per_m2) <= 0) {
      setFormError('Tarif cetak saja banner per m² harus lebih dari 0.');
      return;
    }
    if (form.print_type === 'SABLON' && Number(form.print_pricing.print_only_unit_price) <= 0) {
      setFormError('Tarif cetak saja sablon per kaos harus lebih dari 0.');
      return;
    }
    const data = new FormData();
    Object.entries(form).forEach(([key, value]) => data.append(
      key,
      key === 'print_pricing' ? (value ? JSON.stringify(value) : '') : String(value),
    ));
    if (selectedImage) data.append('image', selectedImage);
    setIsSaving(true);
    setFormError('');
    try {
      const saved = await onSave(service?.service_id ?? null, data);
      if (saved) onClose();
      else setFormError('Layanan belum tersimpan. Periksa pesan di bagian atas halaman.');
    } finally {
      setIsSaving(false);
    }
  };

  const imagePreview = filePreview || form.image_url;
  return (
    <div className="modal-backdrop catalog-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="catalog-service-modal" role="dialog" aria-modal="true" aria-labelledby="catalog-form-title">
        <header className="catalog-modal-heading">
          <div><div className="section-eyebrow">{service ? 'PERBARUI KATALOG' : 'LAYANAN BARU'}</div><h2 id="catalog-form-title">{service ? 'Edit layanan' : 'Tambah layanan'}</h2><p>Lengkapi informasi yang akan dilihat klien.</p></div>
          <button className="icon-button" type="button" onClick={onClose} aria-label="Tutup"><Icon name="close" /></button>
        </header>
        <form className="catalog-service-form" onSubmit={submit}>
          <label className={`service-dropzone ${isDragging ? 'service-dropzone-active' : ''}`} onDragOver={(event) => { event.preventDefault(); setIsDragging(true); }} onDragLeave={() => setIsDragging(false)} onDrop={(event) => { event.preventDefault(); setIsDragging(false); void handleImage(event.dataTransfer.files[0]); }}>
            {imagePreview && !imageFailed
              ? <img className="service-form-preview" src={imagePreview} alt="Pratinjau gambar layanan" onError={() => setImageFailed(true)} />
              : <span className="service-drop-placeholder"><Icon name="plus" size={22} /><strong>Tarik foto ke sini</strong><small>JPG, PNG, WEBP · Maks. 10 MB</small></span>}
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => handleImage(event.target.files[0])} />
            <span className="service-drop-action">{isCompressing ? 'Mengompres foto…' : selectedImage ? selectedImage.name : 'Pilih foto'}</span>
          </label>
          <small className="service-image-note">{imageNotice || 'JPG, PNG, WEBP · Maks. 10 MB; foto besar dikompres otomatis.'}</small>
          <label className="form-label">URL gambar alternatif
            <input type="text" placeholder="https://... atau /uploads/services/..." value={form.image_url} onChange={(event) => { setSelectedImage(null); setImageFailed(false); setField('image_url', event.target.value); }} />
          </label>
          <div className="catalog-form-grid">
            <label className="form-label">Nama layanan <span>*</span><input required maxLength="100" value={form.service_name} onChange={(event) => setField('service_name', event.target.value)} placeholder="Contoh: Desain Logo UMKM" /></label>
            <label className="form-label">Kategori <span>*</span><select value={form.category} onChange={(event) => setCategory(event.target.value)}>{categories.map((category) => <option value={category} key={category}>{humanizeEnum(category)}</option>)}</select></label>
            <label className="form-label">Studio <span>*</span><select required value={form.studio_id} onChange={(event) => setField('studio_id', event.target.value)}>{studios.map((studio) => <option value={studio.studio_id} key={studio.studio_id}>{studio.studio_name}</option>)}</select></label>
            <label className="form-label">Desainer <span>*</span><select required value={form.designer_id} onChange={(event) => setField('designer_id', event.target.value)}>{designers.map((designer) => <option value={designer.user_id} key={designer.user_id}>{designer.full_name}</option>)}</select></label>
            <label className="form-label">Harga dasar (Rp) <span>*</span><input required type="number" min="0" step="1000" value={form.base_price} onChange={(event) => setField('base_price', event.target.value)} placeholder="150000" /></label>
            <label className="form-label">Estimasi hari <span>*</span><input required type="number" min="1" step="1" value={form.estimated_days} onChange={(event) => setField('estimated_days', event.target.value)} /></label>
            <label className="form-label">Minimal pemesanan <span>*</span><input required type="number" min="1" max="500" step="1" value={form.min_quantity} onChange={(event) => setField('min_quantity', event.target.value)} /></label>
          </div>
          <label className="form-label">Jenis layanan cetak
            <select value={form.print_type} onChange={(event) => setPrintType(event.target.value)}>
              {printTypes.map((type) => <option value={type} key={type}>{type === 'NONE' ? 'Bukan layanan cetak' : type === 'POSTER' ? 'Print Poster' : type === 'BANNER' ? 'Cetak Banner custom' : 'Sablon Kaos'}</option>)}
            </select>
          </label>
          {form.print_type === 'POSTER' && <section className="print-pricing-editor">
            <div><strong>Tarif khusus cetak saja · Poster</strong><small>Paket Desain + Cetak menggunakan Harga Dasar. Tarif berikut berlaku untuk file siap cetak dari klien.</small></div>
            <div className="print-rate-grid">
              {posterSizes.flatMap((size) => posterPapers.map((paper) => <label className="form-label" key={`${size}-${paper}`}>{size} · {paper === 'HVS' ? 'Kertas HVS' : 'Art Paper'} / lembar
                <input type="number" min="0" step="500" value={form.print_pricing.print_only_poster_rates[size][paper]} onChange={(event) => setPosterRate(size, paper, event.target.value)} required />
              </label>))}
            </div>
          </section>}
          {form.print_type === 'BANNER' && <section className="print-pricing-editor">
            <div><strong>Tarif khusus cetak saja · Banner</strong><small>Desain + Cetak menggunakan Harga Dasar per m². Tarif ini untuk file siap cetak dari klien.</small></div>
            <label className="form-label">Tarif cetak saja per m² (Rp)
              <input type="number" min="0" step="1000" value={form.print_pricing.print_only_rate_per_m2} onChange={(event) => setField('print_pricing', { ...form.print_pricing, print_only_rate_per_m2: event.target.value })} required />
            </label>
          </section>}
          {form.print_type === 'SABLON' && <section className="print-pricing-editor">
            <div><strong>Tarif khusus cetak saja · Sablon</strong><small>Desain + Sablon menggunakan Harga Dasar per kaos.</small></div>
            <label className="form-label">Tarif cetak saja per kaos (Rp)
              <input type="number" min="0" step="1000" value={form.print_pricing.print_only_unit_price} onChange={(event) => setField('print_pricing', { ...form.print_pricing, print_only_unit_price: event.target.value })} required />
            </label>
          </section>}
          <label className="form-label">Deskripsi layanan<textarea rows="4" maxLength="60000" value={form.description} onChange={(event) => setField('description', event.target.value)} placeholder="Jelaskan jumlah konsep, format file akhir, bahan, atau detail layanan lainnya." /></label>
          {formError && <p className="form-submit-error" role="alert">{formError}</p>}
          <footer className="catalog-form-footer"><button className="outline-button" type="button" onClick={onClose}>Batal</button><button className="primary-button" type="submit" disabled={isSaving || isCompressing}>{isCompressing ? 'Mengompres foto…' : isSaving ? 'Menyimpan…' : service ? 'Simpan perubahan' : 'Tambah layanan'}</button></footer>
        </form>
      </section>
    </div>
  );
}

export default function AdminCatalogPage({ db, search: globalSearch = '', onSave, onSetActive, onDelete }) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('ALL');
  const [studio, setStudio] = useState('ALL');
  const [activeFilter, setActiveFilter] = useState('ALL');
  const [editingService, setEditingService] = useState(undefined);
  const [pendingId, setPendingId] = useState(null);

  const designers = db.users.filter((user) => user.role === 'DESIGNER');
  const filteredServices = useMemo(() => db.services.filter((service) => (
    [search, globalSearch].every((term) => {
      const query = term.trim().toLocaleLowerCase('id-ID');
      if (!query) return true;
      const studioName = service.studio_name || db.studios.find((item) => item.studio_id === service.studio_id)?.studio_name;
      const designerName = service.designer_name || designers.find((item) => item.user_id === service.designer_id)?.full_name;
      return [service.service_name, service.description, service.category, studioName, designerName]
        .some((value) => String(value || '').toLocaleLowerCase('id-ID').includes(query));
    })
    && (category === 'ALL' || service.category === category)
    && (studio === 'ALL' || service.studio_id === Number(studio))
    && (activeFilter === 'ALL' || Number(service.is_active) === Number(activeFilter))
  )), [db.services, db.studios, db.users, designers, search, globalSearch, category, studio, activeFilter]);

  const save = async (serviceId, data) => onSave(serviceId, data);
  const toggleActive = async (service) => {
    setPendingId(service.service_id);
    await onSetActive(service.service_id, Number(service.is_active) !== 1);
    setPendingId(null);
  };
  const deleteService = async (service) => {
    if (!window.confirm(`Hapus layanan “${service.service_name}”?`)) return;
    setPendingId(service.service_id);
    await onDelete(service.service_id);
    setPendingId(null);
  };
  const archiveService = async (service) => {
    setPendingId(service.service_id);
    await onSetActive(service.service_id, false);
    setPendingId(null);
  };

  return (
    <div className="page-content admin-catalog-page">
      <div className="page-heading role-page-heading">
        <div><div className="welcome-overline">RUANG KERJA ADMIN</div><h1>Kelola <span>katalog layanan.</span></h1><p>Atur informasi, foto, ketersediaan, dan partner untuk katalog klien.</p></div>
        <button className="primary-button catalog-add-button" onClick={() => setEditingService(null)}><Icon name="plus" size={17} /> Tambah layanan</button>
      </div>
      <div className="catalog-admin-toolbar">
        <label className="catalog-admin-search"><Icon name="search" size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari nama layanan..." /></label>
        <label>Kategori<select value={category} onChange={(event) => setCategory(event.target.value)}><option value="ALL">Semua kategori</option>{categories.map((item) => <option key={item} value={item}>{humanizeEnum(item)}</option>)}</select></label>
        <label>Studio<select value={studio} onChange={(event) => setStudio(event.target.value)}><option value="ALL">Semua studio</option>{db.studios.map((item) => <option key={item.studio_id} value={item.studio_id}>{item.studio_name}</option>)}</select></label>
        <label>Status<select value={activeFilter} onChange={(event) => setActiveFilter(event.target.value)}><option value="ALL">Semua status</option><option value="1">Aktif</option><option value="0">Nonaktif</option></select></label>
      </div>
      <div className="catalog-admin-summary"><strong>{filteredServices.length}</strong> dari {db.services.length} layanan <span>·</span> {db.services.filter((service) => Number(service.is_active) === 1).length} aktif</div>
      {filteredServices.length ? <div className="admin-catalog-grid">{filteredServices.map((service) => {
        const orderCount = db.orders.filter((order) => order.service_id === service.service_id).length;
        const isActive = Number(service.is_active) === 1;
        return (
          <article className={`admin-catalog-card ${!isActive ? 'admin-catalog-card-inactive' : ''}`} key={service.service_id}>
            <CatalogImage service={service} />
            <div className="admin-catalog-card-body">
              <div className="admin-catalog-status-line"><span className={`catalog-status-pill ${isActive ? 'catalog-status-active' : 'catalog-status-inactive'}`}>{isActive ? 'Aktif' : 'Nonaktif'}</span><small>{orderCount} pesanan</small></div>
              <h2>{service.service_name}</h2>
              <p className="admin-catalog-description">{service.description || 'Belum ada deskripsi layanan.'}</p>
              <div className="admin-catalog-partners"><span>{service.studio_name || db.studios.find((item) => item.studio_id === service.studio_id)?.studio_name || 'Studio'}</span><span>{service.designer_name || designers.find((item) => item.user_id === service.designer_id)?.full_name || 'Desainer'}</span></div>
              <div className="admin-catalog-meta"><strong>{formatRupiah(getPrintStartingPrice(service))}{getServicePrintType(service) === 'POSTER' ? ' / lembar' : getServicePrintType(service) === 'BANNER' ? ' / m²' : getServicePrintType(service) === 'SABLON' ? ' / kaos' : ''}</strong><span>{service.estimated_days} hari</span><span>Min. {service.min_quantity || 1}</span></div>
              <div className="admin-catalog-actions">
                <button className="catalog-edit-button" onClick={() => setEditingService(service)} disabled={pendingId === service.service_id}>Edit</button>
                <button className={`catalog-toggle ${isActive ? 'catalog-toggle-on' : ''}`} role="switch" aria-checked={isActive} aria-label={`${isActive ? 'Nonaktifkan' : 'Aktifkan'} ${service.service_name}`} disabled={pendingId === service.service_id} onClick={() => toggleActive(service)}><span /></button>
                {orderCount
                  ? <button className="catalog-archive-button" title="Sudah memiliki riwayat pesanan; nonaktifkan untuk mengarsipkan." disabled={!isActive || pendingId === service.service_id} onClick={() => archiveService(service)}>Arsipkan</button>
                  : <button className="catalog-delete-button" disabled={pendingId === service.service_id} onClick={() => deleteService(service)}>Hapus</button>}
              </div>
            </div>
          </article>
        );
      })}</div> : <div className="empty-state"><span>⌕</span><h3>Tidak ada layanan ditemukan</h3><p>Ubah filter atau tambahkan layanan baru.</p></div>}
      {editingService !== undefined && <ServiceForm key={editingService?.service_id || 'new-service'} service={editingService} studios={db.studios} designers={designers} onClose={() => setEditingService(undefined)} onSave={save} />}
    </div>
  );
}
