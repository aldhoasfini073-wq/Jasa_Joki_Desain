import Icon from './Icon.jsx';

const navigationByRole = {
  CLIENT: [
    { id: 'explore', label: 'Jelajah studio', icon: 'compass' },
    { id: 'catalog', label: 'Katalog layanan', icon: 'grid' },
    { id: 'orders', label: 'Pesanan saya', icon: 'box' },
  ],
  DESIGNER: [{ id: 'orders', label: 'Antrean desain', icon: 'box' }],
  COURIER: [{ id: 'courier', label: 'Tugas pengiriman', icon: 'pin' }],
  ADMIN: [
    { id: 'admin', label: 'Ringkasan admin', icon: 'grid' },
    { id: 'admin-catalog', label: 'Kelola katalog layanan', icon: 'bag' },
  ],
};

export default function Sidebar({ page, setPage, pendingCount, open, role }) {
  const navigation = navigationByRole[role] || navigationByRole.CLIENT;
  return (
    <aside className={`sidebar ${open ? 'sidebar-open' : ''}`}>
      <a href="#" className="brand" onClick={(event) => event.preventDefault()}>
        <span className="brand-mark">rk<span>.</span></span>
        <span className="brand-name">ruangkarya<span>lokal, jadi andalan.</span></span>
      </a>
      <div className="side-label">MENU UTAMA</div>
      <nav className="side-nav">
        {navigation.map((item) => (
          <button key={item.id} className={`nav-item ${page === item.id ? 'nav-active' : ''}`} onClick={() => setPage(item.id)}>
            <Icon name={item.icon} size={19} />
            <span>{item.label}</span>
            {item.id === 'orders' && pendingCount > 0 && <span className="nav-count">{pendingCount}</span>}
          </button>
        ))}
      </nav>
      <div className="sidebar-bottom">
        <div className="help-card">
          <span className="help-icon">✳</span>
          <strong>Butuh bantuan?</strong>
          <p>Tim kami siap bantu temukan partner kreatif terbaik.</p>
          <button onClick={() => setPage(role === 'ADMIN' ? 'admin' : role === 'COURIER' ? 'courier' : role === 'DESIGNER' ? 'orders' : 'catalog')}>Lihat panduan <Icon name="arrow" size={14} /></button>
        </div>
        <div className="city-line"><span className="online-dot" /> Melayani Pangkalpinang</div>
        <div className="side-footer">© 2025 RuangKarya Lokal</div>
      </div>
    </aside>
  );
}
