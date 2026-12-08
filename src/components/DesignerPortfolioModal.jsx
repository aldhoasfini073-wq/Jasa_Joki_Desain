import { useEffect, useState } from 'react';
import Icon from './Icon.jsx';
import { categories } from '../data/schema.js';
import { humanizeEnum } from '../utils/format.js';

export default function DesignerPortfolioModal({ designer, portfolios = [], onClose, onSave, onDelete }) {
  const [view, setView] = useState('list');
  const [editingPortfolio, setEditingPortfolio] = useState(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('LOGO');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [imageFile, setImageFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  useEffect(() => {
    if (!imageFile) {
      setPreviewUrl('');
      return undefined;
    }
    const url = URL.createObjectURL(imageFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [imageFile]);

  const openNewPortfolio = () => {
    setEditingPortfolio(null);
    setTitle('');
    setCategory('LOGO');
    setDescription('');
    setImageUrl('');
    setImageFile(null);
    setError('');
    setView('form');
  };

  const openEditPortfolio = (portfolio) => {
    setEditingPortfolio(portfolio);
    setTitle(portfolio.title || '');
    setCategory(portfolio.category || 'LOGO');
    setDescription(portfolio.description || '');
    setImageUrl(portfolio.image_url || '');
    setImageFile(null);
    setError('');
    setView('form');
  };

  const selectImage = (file) => {
    setError('');
    if (!file) {
      setImageFile(null);
      return;
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setImageFile(null);
      setError('Pilih gambar JPG, PNG, atau WEBP.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setImageFile(null);
      setError('Ukuran gambar maksimal 10 MB.');
      return;
    }
    setImageFile(file);
    setImageUrl('');
  };

  const submit = async (event) => {
    event.preventDefault();
    if (saving) return;
    if (!imageFile && !imageUrl.trim()) {
      setError('Unggah gambar karya atau masukkan URL gambar.');
      return;
    }
    const formData = new FormData();
    formData.append('designer_id', String(designer.user_id));
    formData.append('title', title.trim());
    formData.append('category', category);
    formData.append('description', description.trim());
    formData.append('image_url', imageUrl.trim());
    if (imageFile) formData.append('image', imageFile);
    setSaving(true);
    setError('');
    try {
      const saved = await onSave(editingPortfolio?.portfolio_id ?? null, formData);
      if (saved) {
        setView('list');
        setEditingPortfolio(null);
      } else {
        setError('Portofolio belum tersimpan. Periksa pesan koneksi API.');
      }
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Portofolio gagal disimpan. Coba lagi.');
    } finally {
      setSaving(false);
    }
  };

  const removePortfolio = async (portfolio) => {
    if (!window.confirm(`Hapus portofolio "${portfolio.title}"?`)) return;
    setDeletingId(portfolio.portfolio_id);
    setError('');
    try {
      const deleted = await onDelete(portfolio.portfolio_id);
      if (!deleted) setError('Portofolio belum terhapus. Periksa pesan koneksi API.');
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Portofolio gagal dihapus. Coba lagi.');
    } finally {
      setDeletingId(null);
    }
  };

  const isEditing = Boolean(editingPortfolio);

  return (
    <div className="modal-backdrop designer-portfolio-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="designer-portfolio-modal" role="dialog" aria-modal="true" aria-labelledby="portfolio-form-title">
        <header className="catalog-modal-heading">
          <div>
            <div className="section-eyebrow">PORTOFOLIO DESIGNER</div>
            <h2 id="portfolio-form-title">{view === 'list' ? 'Kelola Portofolio' : isEditing ? 'Edit Portofolio' : 'Tambah Portofolio ke Beranda'}</h2>
            <p>{view === 'list' ? 'Karya ini ditampilkan di banner Beranda.' : 'Perbarui informasi dan gambar karya yang ditampilkan.'}</p>
          </div>
          {view === 'list' && <button className="primary-button portfolio-add-button" type="button" onClick={openNewPortfolio}>Tambah Karya</button>}
          <button className="icon-button" type="button" onClick={onClose} aria-label="Tutup"><Icon name="close" /></button>
        </header>
        {view === 'list' ? (
          <div className="designer-portfolio-list-body">
            {portfolios.length ? portfolios.map((portfolio) => (
              <article className="designer-portfolio-list-item" key={portfolio.portfolio_id}>
                {portfolio.image_url
                  ? <img src={portfolio.image_url} alt="" />
                  : <div className="designer-portfolio-list-placeholder">Karya</div>}
                <div className="designer-portfolio-list-copy">
                  <strong>{portfolio.title}</strong>
                  <span>{humanizeEnum(portfolio.category)}</span>
                </div>
                <div className="designer-portfolio-list-actions">
                  <button className="outline-button" type="button" onClick={() => openEditPortfolio(portfolio)}>Edit</button>
                  <button
                    className="outline-button portfolio-delete-button"
                    type="button"
                    onClick={() => removePortfolio(portfolio)}
                    disabled={deletingId === portfolio.portfolio_id}
                  >
                    {deletingId === portfolio.portfolio_id ? 'Menghapus…' : 'Hapus'}
                  </button>
                </div>
              </article>
            )) : <p className="designer-portfolio-empty">Belum ada portofolio. Tambahkan karya pertamamu.</p>}
            {error && <p className="form-submit-error" role="alert">{error}</p>}
          </div>
        ) : (
          <form className="designer-portfolio-form" onSubmit={submit}>
            <div className="designer-portfolio-form-body">
              <label className="form-label">Judul karya <span>*</span><input maxLength="120" value={title} onChange={(event) => setTitle(event.target.value)} required /></label>
              <label className="form-label">Kategori <span>*</span><select value={category} onChange={(event) => setCategory(event.target.value)}>{categories.map((item) => <option key={item} value={item}>{humanizeEnum(item)}</option>)}</select></label>
              <label className="form-label">Deskripsi singkat<textarea rows="3" maxLength="1000" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Ceritakan konsep atau detail karya." /></label>
              <label className="form-label">Upload gambar karya (JPG, PNG, WEBP · maks. 10 MB)
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => selectImage(event.target.files[0])} />
              </label>
              {(previewUrl || imageUrl) && <img className="designer-portfolio-preview" src={previewUrl || imageUrl} alt="Pratinjau karya" onError={() => setError('URL gambar tidak dapat dimuat.')} />}
              <label className="form-label">Atau URL gambar
                <input type="text" inputMode="url" maxLength="255" value={imageUrl} onChange={(event) => { setImageFile(null); setImageUrl(event.target.value); setError(''); }} placeholder="https://... atau /uploads/portfolios/..." />
              </label>
              <div className="designer-portfolio-author"><span className="client-avatar">{designer.full_name.slice(0, 1)}</span><span>Karya oleh <strong>{designer.full_name}</strong></span></div>
              {error && <p className="form-submit-error" role="alert">{error}</p>}
            </div>
            <footer className="designer-portfolio-form-footer">
              <button className="outline-button" type="button" onClick={() => { setView('list'); setEditingPortfolio(null); setError(''); }}>Kembali</button>
              <button className="primary-button" type="submit" disabled={saving}>{saving ? 'Menyimpan…' : isEditing ? 'Simpan Perubahan' : 'Simpan Portofolio'}</button>
            </footer>
          </form>
        )}
      </section>
    </div>
  );
}
