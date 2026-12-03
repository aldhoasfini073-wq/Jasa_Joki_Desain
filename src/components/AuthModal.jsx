import { useState } from 'react';
import Icon from './Icon.jsx';
import { humanizeEnum } from '../utils/format.js';

export default function AuthModal({ users, mode, onClose, onModeChange, onLogin, onRegister }) {
  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setIsSubmitting(true);
    try {
      if (mode === 'register') await onRegister({ full_name: fullName, phone_number: phoneNumber });
      else await onLogin(phoneNumber);
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const quickLogin = async (user) => {
    setError('');
    setIsSubmitting(true);
    try {
      await onLogin(user.phone_number);
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="auth-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-modal-title">
        <button className="auth-modal-close" type="button" onClick={onClose} aria-label="Tutup"><Icon name="close" size={18} /></button>
        <span className="auth-modal-mark"><Icon name="sparkle" size={18} /></span>
        <div className="section-eyebrow">RUANG KARYA · AKUN</div>
        <h2 id="auth-modal-title">{mode === 'register' ? 'Buat akun baru' : 'Selamat datang kembali'}</h2>
        <p>{mode === 'register' ? 'Daftar sebagai klien untuk menyimpan pesanan dan menghubungi desainer.' : 'Masuk untuk memesan layanan, melihat inbox, dan memantau progres.'}</p>
        <form className="auth-modal-form" onSubmit={submit}>
          {mode === 'register' && <label className="form-label">Nama lengkap
            <input autoComplete="name" maxLength="100" value={fullName} onChange={(event) => setFullName(event.target.value)} required />
          </label>}
          <label className="form-label">Nomor telepon
            <input autoComplete="tel" inputMode="tel" type="tel" value={phoneNumber} onChange={(event) => setPhoneNumber(event.target.value)} placeholder="08xxxxxxxxxx" required />
          </label>
          {error && <p className="auth-modal-error" role="alert">{error}</p>}
          <button className="primary-button" type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Memproses…' : mode === 'register' ? 'Daftar sebagai klien' : 'Masuk'}
          </button>
        </form>
        <button className="auth-mode-toggle" type="button" onClick={() => { setError(''); onModeChange(mode === 'register' ? 'login' : 'register'); }}>
          {mode === 'register' ? 'Sudah punya akun? Masuk' : 'Belum punya akun? Daftar'}
        </button>
        {mode === 'login' && <div className="auth-demo-list">
          <span>Akun demo</span>
          <div>{users.map((user) => <button type="button" key={user.user_id} disabled={isSubmitting} onClick={() => quickLogin(user)}>
            <strong>{user.full_name}</strong><small>{humanizeEnum(user.role)}</small>
          </button>)}</div>
        </div>}
        <small className="auth-modal-note">Akses demo menggunakan nomor telepon; sistem ini belum memakai kata sandi.</small>
      </section>
    </div>
  );
}
