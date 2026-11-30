import { useMemo, useState } from 'react';
import Sidebar from './components/Sidebar.jsx';
import Topbar from './components/Topbar.jsx';
import OrderModal from './components/OrderModal.jsx';
import ExplorePage from './pages/ExplorePage.jsx';
import CatalogPage from './pages/CatalogPage.jsx';
import OrdersPage from './pages/OrdersPage.jsx';
import { initialDatabase } from './data/mockDatabase.js';

const pageTitles = { explore: 'Jelajah studio', catalog: 'Katalog layanan', orders: 'Pesanan saya' };

export default function App() {
  const [db, setDb] = useState(initialDatabase);
  const [page, setPage] = useState('explore');
  const [role, setRole] = useState('CLIENT');
  const [clientLocation, setClientLocation] = useState(initialDatabase.users[0].location);
  const [orderService, setOrderService] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const currentUser = useMemo(() => db.users.find((user) => user.role === role) || db.users[0], [db.users, role]);
  const pendingCount = db.orders.filter((order) => order.status === 'PENDING' || order.status === 'PROCESS').length;

  const addOrder = (form) => {
    const orderId = Math.max(...db.orders.map((order) => order.order_id), 1000) + 1;
    const order = { order_id: orderId, client_id: currentUser.user_id, service_id: orderService.service_id, brief: form.brief, quantity: form.quantity, deadline: form.deadline, total_price: form.total, status: 'PENDING', created_at: new Date().toISOString() };
    const payment = { payment_id: Math.max(...db.payments.map((item) => item.payment_id), 0) + 1, order_id: orderId, amount: form.total, method: form.method, payment_status: 'PENDING', paid_at: null };
    const delivery = form.deliveryType ? [{ delivery_id: Math.max(...db.deliveries.map((item) => item.delivery_id), 0) + 1, order_id: orderId, courier_id: 4, delivery_type: form.deliveryType, location: clientLocation, fee: form.deliveryFee, status: 'PENDING', scheduled_at: form.scheduledAt }] : [];
    setDb((current) => ({ ...current, orders: [order, ...current.orders], payments: [payment, ...current.payments], deliveries: [...delivery, ...current.deliveries] }));
    setOrderService(null);
    setPage('orders');
  };

  const addRevision = (orderId, revisionNote) => setDb((current) => ({
    ...current,
    revisions: [{ revision_id: Math.max(...current.revisions.map((item) => item.revision_id), 0) + 1, order_id: orderId, revision_note: revisionNote, requested_at: new Date().toISOString(), status: 'OPEN' }, ...current.revisions],
  }));
  const toggleRevision = (revisionId) => setDb((current) => ({ ...current, revisions: current.revisions.map((item) => item.revision_id === revisionId ? { ...item, status: item.status === 'OPEN' ? 'DONE' : 'OPEN' } : item) }));
  const updateOrder = (orderId, status) => setDb((current) => ({ ...current, orders: current.orders.map((item) => item.order_id === orderId ? { ...item, status } : item) }));
  const updatePayment = (paymentId, payment_status) => setDb((current) => ({ ...current, payments: current.payments.map((item) => item.payment_id === paymentId ? { ...item, payment_status, paid_at: payment_status === 'PAID' ? new Date().toISOString() : null } : item) }));
  const updateDelivery = (deliveryId, status) => setDb((current) => ({ ...current, deliveries: current.deliveries.map((item) => item.delivery_id === deliveryId ? { ...item, status } : item) }));
  const changePage = (nextPage) => { setPage(nextPage); setSidebarOpen(false); };

  return (
    <div className="app-shell">
      {sidebarOpen && <button className="mobile-scrim" aria-label="Tutup menu" onClick={() => setSidebarOpen(false)} />}
      <Sidebar page={page} setPage={changePage} pendingCount={pendingCount} open={sidebarOpen} />
      <main className="main-column">
        <Topbar role={role} onRoleChange={setRole} title={pageTitles[page]} onMenuClick={() => setSidebarOpen((open) => !open)} />
        {page === 'explore' && <ExplorePage db={db} clientLocation={clientLocation} setClientLocation={setClientLocation} onSeeCatalog={() => changePage('catalog')} />}
        {page === 'catalog' && <CatalogPage db={db} onOrder={(service) => setOrderService(service)} canOrder={role === 'CLIENT'} />}
        {page === 'orders' && <OrdersPage db={db} role={role} currentUser={currentUser} onAddRevision={addRevision} onToggleRevision={toggleRevision} onUpdateOrder={updateOrder} onUpdatePayment={updatePayment} onUpdateDelivery={updateDelivery} />}
      </main>
      {orderService && <OrderModal service={orderService} studio={db.studios.find((item) => item.studio_id === orderService.studio_id)} clientLocation={clientLocation} onClose={() => setOrderService(null)} onSubmit={addOrder} />}
    </div>
  );
}
