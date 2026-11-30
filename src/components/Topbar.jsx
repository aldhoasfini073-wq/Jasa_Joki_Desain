import Icon from './Icon.jsx';
import { roles } from '../data/mockDatabase.js';
import { humanizeEnum } from '../utils/format.js';

export default function Topbar({ role, onRoleChange, title, onMenuClick }) {
  return (
    <header className="topbar">
      <button className="mobile-menu icon-button" onClick={onMenuClick} aria-label="Buka menu"><span className="hamburger" /></button>
      <div className="breadcrumb"><span>RuangKarya</span><span className="crumb-slash">/</span><strong>{title}</strong></div>
      <div className="topbar-actions">
        <span className="demo-label"><span /> Mode demo</span>
        <div className="role-select-wrap">
          <label htmlFor="role-picker">Lihat sebagai</label>
          <select id="role-picker" value={role} onChange={(event) => onRoleChange(event.target.value)}>
            {roles.map((item) => <option key={item} value={item}>{humanizeEnum(item)}</option>)}
          </select>
          <Icon name="chevron" size={15} />
        </div>
        <div className="avatar">N</div>
      </div>
    </header>
  );
}
