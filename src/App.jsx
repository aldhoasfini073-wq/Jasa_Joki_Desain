import { useEffect, useMemo, useState } from 'react';
import Sidebar from './components/Sidebar.jsx';
import Topbar from './components/Topbar.jsx';
import OrderModal from './components/OrderModal.jsx';
import ExplorePage from './pages/ExplorePage.jsx';
import CatalogPage from './pages/CatalogPage.jsx';
import OrdersPage from './pages/OrdersPage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import CourierPage from './pages/CourierPage.jsx';
import AdminPage from './pages/AdminPage.jsx';
import AdminCatalogPage from './pages/AdminCatalogPage.jsx';
import { api } from './services/api.js';

const pageTitles = { explore: 'Jelajah studio', catalog: 'Katalog layanan', orders: 'Pesanan saya', courier: 'Tugas pengiriman', admin: 'Ringkasan admin', 'admin-catalog': 'Kelola katalog layanan' };
const workspaceForRole = { CLIENT: 'explore', DESIGNER: 'orders', COURIER: 'courier', ADMIN: 'admin' };

export default function App() {
  const [db, setDb] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [apiError, setApiError] = useState('');
  const [page, setPage] = useState('explore');
  const [role, setRole] = useState('CLIENT');
  const [authenticatedUserId, setAuthenticatedUserId] = useState(null);
  const [clientLocation, setClientLocation] = useState(null);
  const [orderService, setOrderService] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const refreshDatabase = async () => {
    const data = await api.getDatabase();
    setDb(data);
    setClientLocation((current) => current || data.users.find((user) => user.role === 'CLIENT')?.location || null);
    return data;
  };

  useEffect(() => {
    let active = true;
    api.getDatabase()
      .then((data) => {
        if (!active) return;
        setDb(data);
        setClientLocation(data.users.find((user) => user.role === 'CLIENT')?.location || null);
      })
      .catch((error) => {
        if (active) setApiError(error.message);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => { active = false; };
  }, []);

  const authenticatedUser = db?.users.find((user) => user.user_id === authenticatedUserId);
  const currentUser = useMemo(() => authenticatedUser || null, [authenticatedUser]);
  const pendingCount = db?.orders.filter((order) => order.status === 'PENDING' || order.status === 'PROCESS').length || 0;

  const login = async (phoneNumber) => {
    const { user } = await api.login(phoneNumber);
    setAuthenticatedUserId(user.user_id);
    setRole(user.role);
    if (user.location) setClientLocation(user.location);
    setApiError('');
    setPage(workspaceForRole[user.role]);
    return user;
  };

  const switchUser = (userId) => {
    const user = db?.users.find((item) => item.user_id === userId);
    if (!user) return;
    setAuthenticatedUserId(user.user_id);
    setRole(user.role);
    setPage(workspaceForRole[user.role]);
    if (user.location) setClientLocation(user.location);
    setOrderService(null);
  };

  const updateClientLocation = (location) => {
    setClientLocation(location);
    if (role === 'CLIENT' && currentUser) {
      void performMutation(() => api.updateUserLocation(currentUser.user_id, location));
    }
  };

  const logout = () => {
    setAuthenticatedUserId(null);
    setRole('CLIENT');
    setOrderService(null);
    setSidebarOpen(false);
  };

  const performMutation = async (action) => {
    setApiError('');
    try {
      await action();
      await refreshDatabase();
      return true;
    } catch (error) {
      setApiError(error.message);
      return false;
    }
  };

  const addOrder = async (form) => {
    if (!orderService || !currentUser) return false;
    const saved = await performMutation(() => api.createOrder({
      client_id: currentUser.user_id,
      service_id: orderService.service_id,
      brief: form.brief,
      quantity: form.quantity,
      deadline: form.deadline,
      method: form.method,
      print_mode: form.print_mode,
      print_spec: form.print_spec,
      delivery: form.delivery,
      design_file: form.design_file,
      design_link: form.design_link,
    }));
    if (saved) {
      if (form.delivery?.location) setClientLocation(form.delivery.location);
      setOrderService(null);
      setPage('orders');
    }
    return saved;
  };

  const addRevision = (orderId, revisionNote) => performMutation(
    () => api.addRevision(orderId, revisionNote),
  );
  const toggleRevision = (revisionId, status) => performMutation(
    () => api.updateRevision(revisionId, status),
  );
  const updateOrder = (orderId, status) => performMutation(
    () => api.updateOrder(orderId, status),
  );
  const requestOrderCancellation = (orderId, cancel_reason) => performMutation(
    () => api.requestCancellation(orderId, { client_id: currentUser.user_id, cancel_reason }),
  );
  const reviewOrderCancellation = (orderId, action, cancel_admin_note) => performMutation(
    () => api.reviewCancellation(orderId, {
      admin_id: currentUser.user_id,
      action,
      cancel_admin_note,
    }),
  );
  const saveOrderDeliverable = (orderId, data) => performMutation(
    () => api.saveOrderDeliverable(orderId, { ...data, actor_id: currentUser.user_id }),
  );
  const updatePayment = (paymentId, paymentStatus) => performMutation(
    () => api.updatePayment(paymentId, paymentStatus),
  );
  const updateDelivery = (deliveryId, status) => performMutation(
    () => api.updateDelivery(deliveryId, status),
  );
  const assignCourier = (deliveryId, courierId) => performMutation(
    () => api.assignDelivery(deliveryId, courierId),
  );
  const saveService = (serviceId, formData) => performMutation(
    () => serviceId ? api.replaceService(serviceId, formData) : api.createService(formData),
  );
  const setServiceActive = (serviceId, isActive) => performMutation(
    () => api.setServiceActive(serviceId, isActive),
  );
  const deleteService = (serviceId) => performMutation(
    () => api.deleteService(serviceId),
  );
  const changePage = (nextPage) => { setPage(nextPage); setSidebarOpen(false); };
  const retryConnection = async () => {
    setIsLoading(true);
    setApiError('');
    try {
      await refreshDatabase();
    } catch (error) {
      setApiError(error.message);
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoading) {
    return <main className="connection-screen"><div className="connection-card"><span className="connection-spinner" /><h1>Menghubungkan database</h1><p>Mengambil data RuangKarya dari MySQL…</p></div></main>;
  }
  if (!db) {
    return (
      <main className="connection-screen">
        <div className="connection-card">
          <div className="connection-error-icon">!</div>
          <h1>Database belum terhubung</h1>
          <p>{apiError || 'API tidak mengirimkan data database.'}</p>
          <button className="primary-button" onClick={retryConnection}>Coba lagi</button>
          <small>Pastikan MySQL Laragon dan API lokal berjalan.</small>
        </div>
      </main>
    );
  }
  if (!authenticatedUser) return <LoginPage users={db.users} onLogin={login} />;

  return (
    <div className="app-shell">
      {sidebarOpen && <button className="mobile-scrim" aria-label="Tutup menu" onClick={() => setSidebarOpen(false)} />}
      <Sidebar page={page} setPage={changePage} pendingCount={pendingCount} open={sidebarOpen} role={role} />
      <main className="main-column">
        <Topbar users={db.users} currentUser={currentUser} onUserChange={switchUser} title={page === 'orders' && role === 'DESIGNER' ? 'Antrean desain' : pageTitles[page]} onMenuClick={() => setSidebarOpen((open) => !open)} onLogout={logout} />
        {apiError && <div className="api-error-banner" role="alert"><span>{apiError}</span><button onClick={() => setApiError('')} aria-label="Tutup pesan">×</button></div>}
        {page === 'explore' && <ExplorePage db={db} clientLocation={clientLocation} userLocation={currentUser.location} setClientLocation={updateClientLocation} onSeeCatalog={() => changePage('catalog')} />}
        {page === 'catalog' && <CatalogPage db={db} onOrder={(service) => setOrderService(service)} canOrder={role === 'CLIENT'} />}
        {page === 'orders' && <OrdersPage db={db} role={role} currentUser={currentUser} onAddRevision={addRevision} onToggleRevision={toggleRevision} onUpdateOrder={updateOrder} onUpdatePayment={updatePayment} onUpdateDelivery={updateDelivery} onSaveDeliverable={saveOrderDeliverable} onRequestCancellation={requestOrderCancellation} />}
        {page === 'courier' && <CourierPage db={db} currentUser={currentUser} onClaim={assignCourier} onUpdateDelivery={updateDelivery} />}
        {page === 'admin' && <AdminPage db={db} onUpdatePayment={updatePayment} onAssignCourier={assignCourier} onReviewCancellation={reviewOrderCancellation} />}
        {page === 'admin-catalog' && <AdminCatalogPage db={db} onSave={saveService} onSetActive={setServiceActive} onDelete={deleteService} />}
      </main>
      {orderService && <OrderModal key={orderService.service_id} service={orderService} studio={db.studios.find((item) => item.studio_id === orderService.studio_id)} clientLocation={clientLocation} currentUser={currentUser} onClose={() => setOrderService(null)} onSubmit={addOrder} />}
    </div>
  );
}
