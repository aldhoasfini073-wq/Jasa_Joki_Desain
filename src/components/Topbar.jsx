import Icon from './Icon.jsx';
import { humanizeEnum } from '../utils/format.js';

export default function Topbar({ users, currentUser, onUserChange, title, onMenuClick, onLogout }) {
  const initials = currentUser.full_name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('');
  return (
    <header className="topbar">
      <button className="mobile-menu icon-button" onClick={onMenuClick} aria-label="Buka menu"><span className="hamburger" /></button>
      <div className="breadcrumb"><span>RuangKarya</span><span className="crumb-slash">/</span><strong>{title}</strong></div>
      <div className="topbar-actions">
        <span className="demo-label"><span /> Mode demo</span>
        <div className="role-select-wrap">
          <label htmlFor="account-picker">Akun demo</label>
          <select id="account-picker" value={currentUser.user_id} onChange={(event) => onUserChange(Number(event.target.value))}>
            {users.map((user) => <option key={user.user_id} value={user.user_id}>{user.full_name} · {humanizeEnum(user.role)}</option>)}
          </select>
          <Icon name="chevron" size={15} />
        </div>
        <div className="avatar" aria-label={currentUser.full_name}>{initials}</div>
        <button className="logout-button" onClick={onLogout} aria-label="Keluar" title="Keluar">
          <Icon name="logout" size={15} /><span>Keluar</span>
        </button>
      </div>
    </header>
  );
}
