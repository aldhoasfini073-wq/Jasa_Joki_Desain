import { useEffect, useMemo, useState } from 'react';
import Icon from './Icon.jsx';
import { api } from '../services/api.js';
import { humanizeEnum } from '../utils/format.js';

function readIds(key) {
  try {
    const saved = window.localStorage.getItem(key);
    const parsed = saved ? JSON.parse(saved) : [];
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function getMenuItems(role) {
  if (role === 'DESIGNER') {
    return [
      ['ALL', 'Antrean aktif'],
      ['LOGO', 'Logo'],
      ['POSTER', 'Poster'],
      ['UI_UX', 'UI/UX'],
      ['SOSMED', 'Sosial Media'],
      ['SABLON', 'Sablon'],
    ].map(([filter, label]) => ({ filter, label, page: 'orders' }));
  }
  if (role === 'COURIER') {
    return [
      ['ALL', 'Semua tugas'],
      ['TYPE:ANTAR', 'Antar'],
      ['TYPE:JEMPUT', 'Jemput'],
      ['PENDING', 'Menunggu'],
      ['ON_THE_WAY', 'Dalam perjalanan'],
      ['DONE', 'Selesai'],
    ].map(([filter, label]) => ({ filter, label, page: 'courier' }));
  }
  return [
    { filter: 'ALL', label: 'Ringkasan operasional', page: 'admin' },
    { filter: 'PAYMENT_PENDING', label: 'Verifikasi pembayaran', page: 'admin' },
    { filter: 'CANCELLATION_PENDING', label: 'Persetujuan pembatalan', page: 'admin' },
    { filter: 'DELIVERY_ACTIVE', label: 'Monitoring pengiriman', page: 'admin' },
    { filter: 'ALL', label: 'Kelola katalog layanan', page: 'admin-catalog' },
  ];
}

function userLabel(user) {
  return user.role === 'ADMIN' ? 'Admin' : humanizeEnum(user.role);
}

export default function WorkspaceTopbar({
  users,
  db,
  currentUser,
  role,
  page,
  search,
  workspaceFilter,
  onSearchChange,
  onWorkspaceFilterChange,
  onPageChange,
  onUserChange,
  onLogout,
  onError,
}) {
  const [openPanel, setOpenPanel] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [recipientId, setRecipientId] = useState('');
  const [orderId, setOrderId] = useState('');
  const [messages, setMessages] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [messageText, setMessageText] = useState('');
  const [sending, setSending] = useState(false);
  const [seenMessages, setSeenMessages] = useState(() => readIds(`ruang-karya-messages-${currentUser.user_id}`));
  const [seenNotifications, setSeenNotifications] = useState(() => readIds(`ruang-karya-notifications-${currentUser.user_id}`));
  const menuItems = getMenuItems(role);
  const admin = users.find((user) => user.role === 'ADMIN' && Number(user.user_id) !== Number(currentUser.user_id));
  const relatedOrders = useMemo(() => db.orders.filter((order) => {
    const service = db.services.find((item) => Number(item.service_id) === Number(order.service_id));
    if (role === 'DESIGNER') return Number(service?.designer_id) === Number(currentUser.user_id);
    if (role === 'COURIER') return db.deliveries.some((delivery) => (
      Number(delivery.order_id) === Number(order.order_id)
      && Number(delivery.courier_id) === Number(currentUser.user_id)
    ));
    return true;
  }), [db, role, currentUser.user_id]);
  const recipients = useMemo(() => {
    if (role === 'ADMIN') return users.filter((user) => Number(user.user_id) !== Number(currentUser.user_id));
    const relatedClientIds = new Set(relatedOrders.map((order) => Number(order.client_id)));
    const clients = users.filter((user) => user.role === 'CLIENT' && relatedClientIds.has(Number(user.user_id)));
    return [admin, ...clients].filter(Boolean);
  }, [admin, currentUser.user_id, relatedOrders, role, users]);
  const activeRecipient = recipients.find((user) => Number(user.user_id) === Number(recipientId))
    || recipients[0]
    || null;
  const recipientOrders = activeRecipient?.role === 'CLIENT'
    ? relatedOrders.filter((order) => Number(order.client_id) === Number(activeRecipient.user_id))
    : [];
  const activeOrderId = Number(orderId) || Number(recipientOrders[0]?.order_id || 0);
  const conversation = messages.filter((item) => (
    Number(item.sender_id) === Number(activeRecipient?.user_id)
    || Number(item.recipient_id) === Number(activeRecipient?.user_id)
  ));
  const unreadMessages = messages.filter((item) => (
    Number(item.recipient_id) === Number(currentUser.user_id)
    && !seenMessages.includes(String(item.message_id))
  )).length;
  const unreadNotifications = notifications.filter((item) => (
    !seenNotifications.includes(String(item.notification_id))
  )).length;
  const initials = currentUser.full_name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('');
  const selectedMenuItem = menuItems.find((item) => item.page === page && item.filter === workspaceFilter)
    || menuItems.find((item) => item.page === page)
    || menuItems[0];
  const roleTitle = humanizeEnum(role).toUpperCase();
  const searchPlaceholder = role === 'DESIGNER'
    ? 'Cari pesanan, brief, klien, atau ID...'
    : role === 'COURIER'
      ? 'Cari tugas, alamat, klien, atau ID pesanan...'
      : page === 'admin-catalog'
        ? 'Cari layanan, desainer, atau studio...'
        : 'Cari pesanan, layanan, klien, atau ID...';

  useEffect(() => {
    const messageKey = `ruang-karya-messages-${currentUser.user_id}`;
    const notificationKey = `ruang-karya-notifications-${currentUser.user_id}`;
    setSeenMessages(readIds(messageKey));
    setSeenNotifications(readIds(notificationKey));
  }, [currentUser.user_id]);

  useEffect(() => {
    if (!recipients.some((user) => Number(user.user_id) === Number(recipientId))) {
      setRecipientId(String(recipients[0]?.user_id || ''));
      setOrderId('');
    }
  }, [recipientId, recipients]);

  useEffect(() => {
    let active = true;
    const load = () => api.getMessages(currentUser.user_id)
      .then((items) => { if (active) setMessages(items); })
      .catch((error) => onError(error.message));
    setMessages([]);
    void load();
    const intervalId = window.setInterval(load, 30000);
    return () => { active = false; window.clearInterval(intervalId); };
  }, [currentUser.user_id, onError]);

  useEffect(() => {
    let active = true;
    const load = () => api.getNotifications(currentUser.user_id)
      .then((items) => { if (active) setNotifications(items); })
      .catch((error) => onError(error.message));
    setNotifications([]);
    void load();
    const intervalId = window.setInterval(load, 30000);
    return () => { active = false; window.clearInterval(intervalId); };
  }, [currentUser.user_id, onError]);

  useEffect(() => {
    if (openPanel !== 'messages') return;
    const incomingIds = messages
      .filter((item) => Number(item.recipient_id) === Number(currentUser.user_id))
      .map((item) => String(item.message_id));
    const nextSeen = [...new Set([...seenMessages, ...incomingIds])];
    setSeenMessages(nextSeen);
    window.localStorage.setItem(`ruang-karya-messages-${currentUser.user_id}`, JSON.stringify(nextSeen));
  }, [currentUser.user_id, messages, openPanel]);

  const togglePanel = (panel) => {
    setMenuOpen(false);
    setOpenPanel((active) => active === panel ? '' : panel);
    if (panel === 'notifications') {
      const ids = notifications.map((item) => String(item.notification_id));
      setSeenNotifications(ids);
      window.localStorage.setItem(`ruang-karya-notifications-${currentUser.user_id}`, JSON.stringify(ids));
    }
  };

  const selectMenuItem = (item) => {
    setMenuOpen(false);
    setOpenPanel('');
    onWorkspaceFilterChange(item.filter);
    if (item.page !== page) onPageChange(item.page);
  };

  const sendMessage = async (event) => {
    event.preventDefault();
    const text = messageText.trim();
    if (!text || !activeRecipient) return;
    setSending(true);
    try {
      const saved = await api.sendMessage({
        sender_id: currentUser.user_id,
        recipient_id: activeRecipient.user_id,
        order_id: activeOrderId || null,
        message_text: text,
      });
      setMessages((items) => [...items, saved]);
      setMessageText('');
    } catch (error) {
      onError(error.message);
    } finally {
      setSending(false);
    }
  };

  return (
    <header className="client-topbar workspace-topbar">
      <button className="client-brand workspace-brand" onClick={() => { onPageChange(role === 'ADMIN' ? 'admin' : role === 'COURIER' ? 'courier' : 'orders'); window.scrollTo({ top: 0, behavior: 'smooth' }); }} aria-label="Ruang Karya, ke beranda kerja">
        <span className="client-brand-mark"><Icon name="sparkle" size={18} /></span>
        <span>Ruang Karya</span>
        <span className="workspace-role-badge">{roleTitle}</span>
      </button>
      <div className="client-category-wrap workspace-menu-wrap">
        <button className={`client-category-trigger ${menuOpen ? 'client-control-active' : ''}`} onClick={() => { setOpenPanel(''); setMenuOpen((value) => !value); }} aria-expanded={menuOpen}>
          {selectedMenuItem.label} <Icon name="chevron" size={15} />
        </button>
        {menuOpen && <div className="client-category-menu workspace-menu">
          {menuItems.map((item) => (
            <button key={`${item.page}-${item.filter}-${item.label}`} className={selectedMenuItem === item ? 'client-menu-selected' : ''} onClick={() => selectMenuItem(item)}>
              {item.label}{selectedMenuItem === item && <span>✓</span>}
            </button>
          ))}
        </div>}
      </div>
      <label className="client-search workspace-search">
        <Icon name="search" size={19} />
        <input value={search} onChange={(event) => onSearchChange(event.target.value)} placeholder={searchPlaceholder} aria-label={`Cari ${role.toLowerCase()}`} />
        {search && <button type="button" onClick={() => onSearchChange('')} aria-label="Hapus pencarian"><Icon name="close" size={16} /></button>}
      </label>
      <div className="client-actions">
        <button className={`client-action-button ${openPanel === 'notifications' ? 'client-control-active' : ''}`} onClick={() => togglePanel('notifications')} aria-label="Notifikasi" aria-expanded={openPanel === 'notifications'}>
          <Icon name="bell" size={20} />{unreadNotifications > 0 && <span className="client-action-badge">{unreadNotifications > 9 ? '9+' : unreadNotifications}</span>}
        </button>
        <button className={`client-action-button ${openPanel === 'messages' ? 'client-control-active' : ''}`} onClick={() => togglePanel('messages')} aria-label="Pesan masuk" aria-expanded={openPanel === 'messages'}>
          <Icon name="message" size={20} />{unreadMessages > 0 && <span className="client-action-badge">{unreadMessages > 9 ? '9+' : unreadMessages}</span>}
        </button>
      </div>
      <div className="client-profile-wrap">
        <button className="client-profile-trigger" onClick={() => togglePanel('profile')} aria-expanded={openPanel === 'profile'}>
          <span className="client-avatar">{initials}</span>
          <span className="client-profile-name">{currentUser.full_name}<small>{roleTitle}</small></span>
          <Icon name="chevron" size={15} />
        </button>
      </div>
      {openPanel === 'notifications' && <section className="client-popover client-popover-notifications" aria-label="Notifikasi">
        <div className="client-popover-heading">
          <div><strong>Notifikasi</strong><span>Pembaruan pekerjaan yang relevan</span></div>
          <button onClick={() => setOpenPanel('')} aria-label="Tutup"><Icon name="close" size={17} /></button>
        </div>
        {notifications.length ? <div className="client-popover-list">
          {notifications.slice(0, 10).map((item) => <div className="client-popover-row" key={item.notification_id}>
            <span className="client-notification-dot" /><span><strong>{item.title}</strong><small>{item.kind}: {humanizeEnum(item.status)}</small></span>
          </div>)}
        </div> : <p className="client-popover-empty">Belum ada pembaruan pekerjaan.</p>}
      </section>}
      {openPanel === 'messages' && <section className="client-popover client-popover-messages" aria-label="Inbox">
        <div className="client-popover-heading">
          <div><strong>Inbox</strong><span>Pesan sesuai peran dan pekerjaan aktif</span></div>
          <button onClick={() => setOpenPanel('')} aria-label="Tutup"><Icon name="close" size={17} /></button>
        </div>
        {recipients.length ? <>
          <label className="client-recipient-select">Kirim pesan ke
            <select value={activeRecipient?.user_id || ''} onChange={(event) => { setRecipientId(event.target.value); setOrderId(''); }}>
              {recipients.map((user) => <option key={user.user_id} value={user.user_id}>{userLabel(user)} · {user.full_name}</option>)}
            </select>
          </label>
          {recipientOrders.length > 0 && <label className="client-recipient-select">Konteks pesanan
            <select value={activeOrderId} onChange={(event) => setOrderId(event.target.value)}>
              {recipientOrders.map((order) => {
                const service = db.services.find((item) => Number(item.service_id) === Number(order.service_id));
                return <option key={order.order_id} value={order.order_id}>#{order.order_id} · {service?.service_name || 'Layanan'}</option>;
              })}
            </select>
          </label>}
          <div className="client-message-list">
            {conversation.length ? conversation.map((item) => <article className={`client-message ${Number(item.sender_id) === Number(currentUser.user_id) ? 'client-message-own' : ''}`} key={item.message_id}>
              <span>{Number(item.sender_id) === Number(currentUser.user_id) ? 'Kamu' : userLabel({ role: item.sender_role })}</span>
              <p>{item.message_text}</p>
              <time>{item.created_at ? new Date(item.created_at).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' }) : ''}</time>
            </article>) : <p className="client-popover-empty">Belum ada pesan dengan {activeRecipient?.full_name || 'pengguna ini'}.</p>}
          </div>
          <form className="client-message-form" onSubmit={sendMessage}>
            <input maxLength={2000} value={messageText} onChange={(event) => setMessageText(event.target.value)} placeholder="Tulis pesan singkat..." aria-label="Tulis pesan" />
            <button disabled={sending || !messageText.trim()} aria-label="Kirim pesan"><Icon name="arrow" size={17} /></button>
          </form>
        </> : <p className="client-popover-empty">Belum ada pengguna yang dapat dihubungi untuk pekerjaan ini.</p>}
      </section>}
      {openPanel === 'profile' && <section className="client-popover client-popover-profile workspace-profile" aria-label="Profil pengguna">
        <div className="client-profile-summary"><span className="client-avatar">{initials}</span><div><strong>{currentUser.full_name}</strong><small>{roleTitle} · {currentUser.phone_number || 'Nomor HP belum tersedia'}</small></div></div>
        <label className="client-role-switcher">Ganti akun demo
          <select value={currentUser.user_id} onChange={(event) => { setOpenPanel(''); onUserChange(Number(event.target.value)); }}>
            {users.map((user) => <option key={user.user_id} value={user.user_id}>{user.full_name} · {humanizeEnum(user.role)}</option>)}
          </select>
        </label>
        <button className="client-logout-button" onClick={() => { setOpenPanel(''); onLogout(); }}><Icon name="logout" size={15} /> Keluar</button>
      </section>}
    </header>
  );
}
