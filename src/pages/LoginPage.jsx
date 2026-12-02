import { useState } from 'react';
import Icon from '../components/Icon.jsx';
import { roles } from '../data/schema.js';
import { humanizeEnum } from '../utils/format.js';

export default function LoginPage({ users, onLogin }) {
  const [phoneNumber, setPhoneNumber] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const demoAccounts = roles
    .map((role) => users.find((user) => user.role === role))
    .filter(Boolean);

  const submit = async (event) => {
    event.preventDefault();
    setIsSubmitting(true);
    setError('');
    try {
      await onLogin(phoneNumber);
    } catch (loginError) {
      setError(loginError.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="login-screen">
      <section className="login-story">
        <a href="#" className="brand login-brand" onClick={(event) => event.preventDefault()}>
          <span className="brand-mark">rk<span>.</span></span>
          <span className="brand-name">ruangkarya<span>lokal, jadi andalan.</span></span>
        </a>
        <div className="login-story-copy">
          <div className="login-eyebrow"><span>✳</span> RUANG KREATIF PANGKALPINANG</div>
          <h1>Karya hebat<br />dimulai dari <em>ide lokal.</em></h1>
          <p>Temukan desainer, studio cetak, dan partner sablon yang dekat denganmu. Semua karya, satu ruang.</p>
        </div>
        <div className="login-art" aria-hidden="true">
          <div className="login-art-sun" />
          <div className="login-art-card login-art-card-back"><span>IDE KECIL</span><strong>✳</strong></div>
          <div className="login-art-card login-art-card-front"><span>BUAT SESUATU<br />YANG BERARTI.</span><i>RK — PNK</i></div>
          <div className="login-art-sticker">KREATOR<br />LOKAL <b>↗</b></div>
          <div className="login-art-line" />
        </div>
        <div className="login-story-footer"><span><i /> Partner kreatif sekitar Pangkalpinang</span><span>01 — 04 <b>✳</b></span></div>
      </section>

      <section className="login-panel">
        <div className="login-card">
          <div className="login-mobile-brand"><span className="brand-mark">rk<span>.</span></span><strong>ruangkarya</strong></div>
          <div className="login-heading">
            <div className="login-heading-icon"><Icon name="bag" size={19} /></div>
            <div className="login-eyebrow">MASUK KE AKUNMU</div>
            <h2>Selamat datang.</h2>
            <p>Masuk dengan nomor telepon yang terdaftar untuk lanjut berkarya.</p>
          </div>
          <form className="login-form" onSubmit={submit}>
            <label htmlFor="login-phone">Nomor telepon</label>
            <div className={`login-phone-wrap ${error ? 'login-input-error' : ''}`}>
              <span className="phone-prefix">ID <b>+62</b></span>
              <input
                autoComplete="tel"
                id="login-phone"
                inputMode="tel"
                onChange={(event) => { setPhoneNumber(event.target.value); setError(''); }}
                placeholder="812 0000 0003"
                required
                type="tel"
                value={phoneNumber}
              />
            </div>
            {error && <p className="login-error" role="alert">{error}</p>}
            <button className="login-submit" type="submit" disabled={isSubmitting}>{isSubmitting ? 'Memeriksa akun…' : 'Masuk ke dashboard'} {!isSubmitting && <Icon name="arrow" size={17} />}</button>
          </form>

          <div className="demo-divider"><span /> <small>ATAU COBA AKUN DEMO</small> <span /></div>
          <div className="demo-account-list">
            {demoAccounts.map((user) => (
              <button className="demo-account" key={user.user_id} onClick={() => { setPhoneNumber(user.phone_number.replace(/^0/, '')); setError(''); }} type="button">
                <span className={`demo-account-avatar demo-${user.role.toLowerCase()}`}>{user.full_name.slice(0, 1)}</span>
                <span className="demo-account-info"><strong>{user.full_name}</strong><small>{humanizeEnum(user.role)} · +62 {user.phone_number.replace(/^0/, '')}</small></span>
                <Icon name="arrow" size={15} />
              </button>
            ))}
          </div>
          <div className="login-disclaimer"><Icon name="pin" size={14} /><span>Nomor dicocokkan ke tabel MySQL <code>users</code>. Dump ini belum menyertakan password.</span></div>
          <div className="login-bottom">Dengan masuk, kamu bergabung dengan komunitas kreatif Pangkalpinang.</div>
        </div>
      </section>
    </main>
  );
}
