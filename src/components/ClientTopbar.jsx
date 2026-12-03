import { useEffect, useState } from 'react';
import Icon from './Icon.jsx';
import { api } from '../services/api.js';
import { humanizeEnum } from '../utils/format.js';
import { getDeliveryDetails } from '../utils/deliveryDetails.js';

const categoryOptions = [
  ['ALL', 'Semua'],
  ['LOGO', 'Logo'],
  ['POSTER', 'Poster'],
  ['UI_UX', 'UI/UX'],
  ['SOSMED', 'Sosial Media'],
  ['SABLON', 'Sablon'],
  ['PRINT_ONLY', 'Cetak Saja'],
];

function storedIds(key) {
  const value = window.localStorage.getItem(key);
  if (!value) return null;
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export default function ClientTopbar({
  users,
  currentUser,
  db,
  category,
  search,
  onCategoryChange,
  onSearchChange,
  onHome,
  onOrders,
  onUserChange,
  onLogout,
  onError,
  onRequireAuth,
}) {
  const [openPanel, setOpenPanel] = useState('');
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [selectedRecipientId, setSelectedRecipientId] = useState('');
  const [messages, setMessages] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [messageText, setMessageText] = useState('');
  const [sending, setSending] = useState(false);
  const [seenNotifications, setSeenNotifications] = useState([]);
  const [seenMessages, setSeenMessages] = useState([]);
  const [notificationsLoaded, setNotificationsLoaded] = useState(false);
  const [notificationsClientId, setNotificationsClientId] = useState(null);
  const initials = currentUser?.full_name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('') || 'G';
  const admin = users.find((user) => user.role === 'ADMIN');
  const designers = users.filter((user) => user.role === 'DESIGNER');
  const recipients = [admin, ...designers].filter(Boolean);
  const recipientId = Number(selectedRecipientId) || Number(admin?.user_id || designers[0]?.user_id || 0);
  const unreadNotifications = currentUser ? notifications.filter((item) => !seenNotifications.includes(String(item.notification_id))).length : 0;
  const unreadMessages = currentUser ? messages.filter((item) => (
    Number(item.recipient_id) === Number(currentUser.user_id)
    && !seenMessages.includes(String(item.message_id))
  )).length : 0;
  const activeOrders = currentUser ? db.orders.filter((order) => (
    Number(order.client_id) === Number(currentUser.user_id)
    && !['DONE', 'CANCELLED'].includes(order.status)
  )) : [];
  const savedAddress = currentUser && db.orders
    .filter((order) => Number(order.client_id) === Number(currentUser.user_id))
    .map((order) => getDeliveryDetails(order.brief, currentUser.phone_number).address)
    .find(Boolean);
  const deliveryCity = savedAddress?.split(',').map((part) => part.trim())[2]
    || (currentUser?.location ? 'Kota Pangkal Pinang' : 'Atur lokasi pengiriman');
  const conversation = currentUser ? messages.filter((item) => (
    Number(item.sender_id) === recipientId || Number(item.recipient_id) === recipientId
  )) : [];

  useEffect(() => {
    if (!currentUser) {
      setSeenNotifications([]);
      setSeenMessages([]);
      return;
    }
    const notificationKey = `ruang-karya-notifications-${currentUser.user_id}`;
    const messageKey = `ruang-karya-messages-${currentUser.user_id}`;
    const savedNotifications = storedIds(notificationKey);
    const savedMessages = storedIds(messageKey);
    setSeenMessages(savedMessages || []);
    if (notificationsClientId !== Number(currentUser.user_id)) {
      setSeenNotifications(savedNotifications || []);
      return;
    }
    if (notificationsLoaded && !savedNotifications) {
      const ids = notifications.map((item) => String(item.notification_id));
      setSeenNotifications(ids);
      window.localStorage.setItem(notificationKey, JSON.stringify(ids));
    } else {
      setSeenNotifications(savedNotifications || []);
    }
  }, [currentUser?.user_id, notificationsLoaded, notificationsClientId]);

  useEffect(() => {
    if (!currentUser) {
      setNotifications([]);
      setNotificationsLoaded(false);
      setNotificationsClientId(null);
      return undefined;
    }
    let active = true;
    const loadNotifications = () => api.getNotifications(currentUser.user_id)
      .then((items) => {
        if (active) {
          setNotifications(items);
          setNotificationsLoaded(true);
          setNotificationsClientId(Number(currentUser.user_id));
        }
      })
      .catch((error) => onError(error.message));
    setNotifications([]);
    setNotificationsLoaded(false);
    setNotificationsClientId(null);
    void loadNotifications();
    const intervalId = window.setInterval(loadNotifications, 30000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [currentUser?.user_id, onError]);

  useEffect(() => {
    if (!currentUser) {
      setMessages([]);
      return undefined;
    }
    let active = true;
    const loadMessages = () => api.getMessages(currentUser.user_id)
      .then((items) => {
        if (active) setMessages(items);
      })
      .catch((error) => onError(error.message));
    void loadMessages();
    const intervalId = window.setInterval(loadMessages, 30000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [currentUser?.user_id, onError]);

  useEffect(() => {
    if (!currentUser || openPanel !== 'messages' || messages.length === 0) return;
    const incomingIds = messages
      .filter((item) => Number(item.recipient_id) === Number(currentUser.user_id))
      .map((item) => String(item.message_id));
    const nextSeen = [...new Set([...seenMessages, ...incomingIds])];
    setSeenMessages(nextSeen);
    window.localStorage.setItem(`ruang-karya-messages-${currentUser.user_id}`, JSON.stringify(nextSeen));
  }, [openPanel, messages, currentUser?.user_id]);

  const togglePanel = (name) => {
    if (!currentUser) {
      onRequireAuth('login');
      return;
    }
    setCategoryOpen(false);
    setOpenPanel((current) => current === name ? '' : name);
    if (name === 'notifications') {
      const ids = notifications.map((item) => String(item.notification_id));
      setSeenNotifications(ids);
      window.localStorage.setItem(`ruang-karya-notifications-${currentUser.user_id}`, JSON.stringify(ids));
    }
  };

  const sendMessage = async (event) => {
    event.preventDefault();
    const text = messageText.trim();
    if (!currentUser || !text || !recipientId) return;
    setSending(true);
    try {
      const saved = await api.sendMessage({
        client_id: currentUser.user_id,
        sender_id: currentUser.user_id,
        recipient_id: recipientId,
        message_text: text,
      });
      setMessages((current) => [...current, saved]);
      setMessageText('');
    } catch (error) {
      onError(error.message);
    } finally {
      setSending(false);
    }
  };

  return (
    <header className="client-topbar">
      <button className="client-brand" onClick={() => { setOpenPanel(''); setCategoryOpen(false); onHome(); }} aria-label="Ruang Karya, kembali ke Beranda">
        <span className="client-brand-mark"><Icon name="sparkle" size={18} /></span>
        <span>Ruang Karya</span>
      </button>
      <div className="client-category-wrap">
        <button className={`client-category-trigger ${categoryOpen ? 'client-control-active' : ''}`} onClick={() => { setOpenPanel(''); setCategoryOpen((value) => !value); }} aria-expanded={categoryOpen}>
          Kategori <Icon name="chevron" size={15} />
        </button>
        {categoryOpen && <div className="client-category-menu">
          {categoryOptions.map(([value, label]) => (
            <button key={value} className={category === value ? 'client-menu-selected' : ''} onClick={() => { onCategoryChange(value); setCategoryOpen(false); }}>
              {label}{category === value && <span>✓</span>}
            </button>
          ))}
        </div>}
      </div>
      <label className="client-search">
        <Icon name="search" size={19} />
        <input value={search} onChange={(event) => onSearchChange(event.target.value)} placeholder="Cari jasa desain, cetak banner, sablon, atau nama desainer..." aria-label="Cari layanan" />
        {search && <button type="button" onClick={() => onSearchChange('')} aria-label="Hapus pencarian"><Icon name="close" size={16} /></button>}
      </label>
      <div className="client-actions">
        <button className={`client-action-button ${openPanel === 'cart' ? 'client-control-active' : ''}`} onClick={() => togglePanel('cart')} aria-label="Keranjang dan pesanan aktif" aria-expanded={openPanel === 'cart'}>
          <Icon name="bag" size={20} />{activeOrders.length > 0 && <span className="client-action-badge">{activeOrders.length}</span>}
        </button>
        <button className={`client-action-button ${openPanel === 'notifications' ? 'client-control-active' : ''}`} onClick={() => togglePanel('notifications')} aria-label="Notifikasi" aria-expanded={openPanel === 'notifications'}>
          <Icon name="bell" size={20} />{unreadNotifications > 0 && <span className="client-action-badge">{unreadNotifications > 9 ? '9+' : unreadNotifications}</span>}
        </button>
        <button className={`client-action-button ${openPanel === 'messages' ? 'client-control-active' : ''}`} onClick={() => togglePanel('messages')} aria-label="Pesan masuk" aria-expanded={openPanel === 'messages'}>
          <Icon name="message" size={20} />{unreadMessages > 0 && <span className="client-action-badge">{unreadMessages > 9 ? '9+' : unreadMessages}</span>}
        </button>
      </div>
      {currentUser ? <div className={`client-profile-wrap ${openPanel === 'profile' ? 'client-profile-open' : ''}`}>
        <button className="client-profile-trigger" onClick={() => togglePanel('profile')} aria-expanded={openPanel === 'profile'}>
          <span className="client-avatar">{initials}</span>
          <span className="client-profile-name">{currentUser.full_name}<small>Klien</small></span>
          <Icon name="chevron" size={15} />
        </button>
        <span className="client-delivery-location"><Icon name="pin" size={12} /> Dikirim ke <strong>{deliveryCity}</strong></span>
      </div> : <div className="client-guest-actions">
        <button type="button" onClick={() => onRequireAuth('login')}>Masuk</button>
        <button type="button" onClick={() => onRequireAuth('register')}>Daftar</button>
      </div>}
      {openPanel && openPanel !== 'profile' && openPanel !== 'messages' && (
        <section className={`client-popover client-popover-${openPanel}`} aria-label={openPanel === 'cart' ? 'Pesanan aktif' : 'Notifikasi'}>
          <div className="client-popover-heading">
            <div><strong>{openPanel === 'cart' ? 'Pesanan aktif' : 'Notifikasi'}</strong><span>{openPanel === 'cart' ? 'Ringkasan pesananmu' : 'Pembaruan dari Ruang Karya'}</span></div>
            <button onClick={() => setOpenPanel('')} aria-label="Tutup"><Icon name="close" size={17} /></button>
          </div>
          {openPanel === 'cart' ? activeOrders.length ? <div className="client-popover-list">
            {activeOrders.slice(0, 6).map((order) => {
              const service = db.services.find((item) => item.service_id === order.service_id);
              return <button className="client-popover-row" key={order.order_id} onClick={() => { setOpenPanel(''); onOrders(); }}>
                <span className="client-popover-icon"><Icon name="bag" size={16} /></span><span><strong>{service?.service_name || `Pesanan #${order.order_id}`}</strong><small>{humanizeEnum(order.status)} · #{order.order_id}</small></span><Icon name="arrow" size={15} />
              </button>;
            })}
          </div> : <p className="client-popover-empty">Belum ada pesanan aktif. Pilih layanan untuk mulai memesan.</p>
            : notifications.length ? <div className="client-popover-list">
              {notifications.slice(0, 8).map((item) => <div className="client-popover-row" key={item.notification_id}>
                <span className="client-notification-dot" /><span><strong>{item.title}</strong><small>{item.kind === 'ORDER' ? 'Status pesanan' : item.kind === 'CANCELLATION' ? 'Persetujuan pembatalan' : item.kind === 'PAYMENT' ? 'Pembayaran' : 'Pengantaran'}: {humanizeEnum(item.status)}</small></span>
              </div>)}
            </div> : <p className="client-popover-empty">Belum ada pembaruan pesanan.</p>}
          {openPanel === 'cart' && <button className="client-popover-link" onClick={() => { setOpenPanel(''); onOrders(); }}>Lihat semua pesanan <Icon name="arrow" size={14} /></button>}
        </section>
      )}
      {openPanel === 'messages' && (
        <section className="client-popover client-popover-messages" aria-label="Inbox">
          <div className="client-popover-heading">
            <div><strong>Inbox</strong><span>Pesan dengan Admin dan Designer</span></div>
            <button onClick={() => setOpenPanel('')} aria-label="Tutup"><Icon name="close" size={17} /></button>
          </div>
          <label className="client-recipient-select">Kirim pesan ke
            <select value={recipientId} onChange={(event) => setSelectedRecipientId(event.target.value)}>
              {recipients.map((user) => <option key={user.user_id} value={user.user_id}>{user.role === 'ADMIN' ? 'Admin' : 'Designer'} · {user.full_name}</option>)}
            </select>
          </label>
          <div className="client-message-list">
            {conversation.length ? conversation.map((item) => <article className={`client-message ${Number(item.sender_id) === Number(currentUser.user_id) ? 'client-message-own' : ''}`} key={item.message_id}>
              <span>{Number(item.sender_id) === Number(currentUser.user_id) ? 'Kamu' : item.sender_role === 'ADMIN' ? 'Admin' : 'Designer'}</span>
              <p>{item.message_text}</p>
              <time>{item.created_at ? new Date(item.created_at).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' }) : ''}</time>
            </article>) : <p className="client-popover-empty">Belum ada pesan dengan {recipients.find((user) => Number(user.user_id) === recipientId)?.full_name || 'Admin'}.</p>}
          </div>
          <form className="client-message-form" onSubmit={sendMessage}>
            <input maxLength={2000} value={messageText} onChange={(event) => setMessageText(event.target.value)} placeholder="Tulis pesan singkat..." aria-label="Tulis pesan" />
            <button disabled={sending || !messageText.trim()} aria-label="Kirim pesan"><Icon name="arrow" size={17} /></button>
          </form>
        </section>
      )}
      {currentUser && openPanel === 'profile' && (
        <section className="client-popover client-popover-profile" aria-label="Profil klien">
          <div className="client-profile-summary"><span className="client-avatar">{initials}</span><div><strong>{currentUser.full_name}</strong><small>{currentUser.phone_number || 'Nomor HP belum tersedia'}</small></div></div>
          <div className="client-profile-address"><strong>Alamat tersimpan</strong><span>{savedAddress || (currentUser.location ? `Lokasi tersimpan · ${Number(currentUser.location.lat).toFixed(4)}, ${Number(currentUser.location.lng).toFixed(4)}` : 'Belum ada lokasi tersimpan')}</span></div>
          <button className="client-profile-orders" onClick={() => { setOpenPanel(''); onOrders(); }}><Icon name="box" size={16} /> Riwayat pesanan saya <Icon name="arrow" size={14} /></button>
          <label className="client-role-switcher">Ganti akun demo
            <select value={currentUser.user_id} onChange={(event) => { setOpenPanel(''); onUserChange(Number(event.target.value)); }}>
              {users.map((user) => <option key={user.user_id} value={user.user_id}>{user.full_name} · {humanizeEnum(user.role)}</option>)}
            </select>
          </label>
          <button className="client-logout-button" onClick={() => { setOpenPanel(''); onLogout(); }}><Icon name="logout" size={15} /> Keluar</button>
        </section>
      )}
    </header>
  );
}
