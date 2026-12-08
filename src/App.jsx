import { useEffect, useMemo, useState } from 'react';
import ClientTopbar from './components/ClientTopbar.jsx';
import WorkspaceTopbar from './components/WorkspaceTopbar.jsx';
import OrderModal from './components/OrderModal.jsx';
import AuthModal from './components/AuthModal.jsx';
import ExplorePage from './pages/ExplorePage.jsx';
import CatalogPage from './pages/CatalogPage.jsx';
import OrdersPage from './pages/OrdersPage.jsx';
import CourierPage from './pages/CourierPage.jsx';
import AdminPage from './pages/AdminPage.jsx';
import AdminCatalogPage from './pages/AdminCatalogPage.jsx';
import { api } from './services/api.js';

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
  const [catalogCategory, setCatalogCategory] = useState('ALL');
  const [catalogSearch, setCatalogSearch] = useState('');
  const [designerFilter, setDesignerFilter] = useState(null);
  const [workspaceSearch, setWorkspaceSearch] = useState('');
  const [workspaceFilter, setWorkspaceFilter] = useState('ALL');
  const [authMode, setAuthMode] = useState('');
  const [pendingOrderService, setPendingOrderService] = useState(null);
  const [featuredPortfolioId, setFeaturedPortfolioId] = useState(null);
  const [portfolioSuccessMessage, setPortfolioSuccessMessage] = useState('');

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
  const login = async (phoneNumber) => {
    const { user } = await api.login(phoneNumber);
    acceptUser(user);
    return user;
  };
  const acceptUser = (user) => {
    setAuthenticatedUserId(user.user_id);
    setRole(user.role);
    if (user.location) setClientLocation(user.location);
    setApiError('');
    setPage(workspaceForRole[user.role]);
    setAuthMode('');
    if (user.role === 'CLIENT' && pendingOrderService) {
      setOrderService(pendingOrderService);
      setPendingOrderService(null);
    }
  };
  const register = async (details) => {
    const { user } = await api.register(details);
    await refreshDatabase();
    acceptUser(user);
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
    setWorkspaceSearch('');
    setWorkspaceFilter('ALL');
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
    setPage('explore');
    setOrderService(null);
    setWorkspaceSearch('');
    setWorkspaceFilter('ALL');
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
      reference_files: form.reference_files,
      reference_link: form.reference_link,
      reference_context: form.reference_context,
    }));
    if (saved) {
      if (form.delivery?.location) setClientLocation(form.delivery.location);
      setOrderService(null);
      setPage('orders');
    }
    return saved;
  };

  const addRevision = (orderId, revisionNote) => performMutation(
    () => api.addRevision(orderId, revisionNote, currentUser.user_id),
  );
  const toggleRevision = (revisionId, status) => performMutation(
    () => api.updateRevision(revisionId, status),
  );
  const updateOrder = (orderId, status) => performMutation(
    () => api.updateOrder(orderId, status, currentUser.user_id),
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
  const savePortfolio = async (portfolioId, formData) => {
    setApiError('');
    setPortfolioSuccessMessage('');
    try {
      const portfolio = portfolioId
        ? await api.updatePortfolio(portfolioId, formData)
        : await api.createPortfolio(formData);
      if (!portfolio || portfolio.portfolio_id == null) {
        throw new Error('Server tidak mengembalikan data portofolio yang tersimpan.');
      }
      setDb((current) => current && ({
        ...current,
        portfolios: [
          portfolio,
          ...(current.portfolios || []).filter(
            (item) => String(item.portfolio_id) !== String(portfolio.portfolio_id),
          ),
        ],
      }));
      setFeaturedPortfolioId(portfolio.portfolio_id);
      setPortfolioSuccessMessage(`Portofolio "${portfolio.title}" berhasil ${portfolioId ? 'diperbarui' : 'disimpan'} dan siap ditampilkan di Beranda CLIENT.`);
      return true;
    } catch (error) {
      setApiError(error.message);
      throw error;
    }
  };
  const deletePortfolio = async (portfolioId) => {
    setApiError('');
    setPortfolioSuccessMessage('');
    try {
      const result = await api.deletePortfolio(portfolioId, currentUser.user_id);
      if (!result?.deleted) throw new Error('Server tidak mengonfirmasi penghapusan portofolio.');
      setDb((current) => current && ({
        ...current,
        portfolios: (current.portfolios || []).filter(
          (item) => String(item.portfolio_id) !== String(portfolioId),
        ),
      }));
      setFeaturedPortfolioId((current) => String(current) === String(portfolioId) ? null : current);
      setPortfolioSuccessMessage('Portofolio berhasil dihapus.');
      return true;
    } catch (error) {
      setApiError(error.message);
      throw error;
    }
  };
  const setServiceActive = (serviceId, isActive) => performMutation(
    () => api.setServiceActive(serviceId, isActive),
  );
  const deleteService = (serviceId) => performMutation(
    () => api.deleteService(serviceId),
  );
  const changePage = (nextPage) => { setPage(nextPage); };
  const scrollToCatalog = () => {
    setPage('explore');
    requestAnimationFrame(() => document.getElementById('client-catalog')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };
  const changeCatalogCategory = (category) => {
    setCatalogCategory(category);
    scrollToCatalog();
  };
  const changeCatalogSearch = (value) => {
    setCatalogSearch(value);
    if (page !== 'explore') setPage('explore');
  };
  const startOrder = (service) => {
    if (!currentUser) {
      setPendingOrderService(service);
      setAuthMode('login');
      return;
    }
    setOrderService(service);
  };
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
  return (
    <div className={`app-shell ${role === 'CLIENT' ? 'client-app-shell' : ''}`}>
      <main className={`main-column ${role === 'CLIENT' ? 'client-main-column' : ''}`}>
        {role === 'CLIENT'
          ? <ClientTopbar
            users={db.users}
            currentUser={currentUser}
            db={db}
            category={catalogCategory}
            search={catalogSearch}
            onCategoryChange={changeCatalogCategory}
            onSearchChange={changeCatalogSearch}
            onHome={() => { setPage('explore'); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
            onOrders={() => changePage('orders')}
            onUserChange={switchUser}
            onLogout={logout}
            onError={setApiError}
            onRequireAuth={(mode = 'login') => setAuthMode(mode)}
          />
          : <WorkspaceTopbar
            users={db.users}
            db={db}
            currentUser={currentUser}
            role={role}
            page={page}
            search={workspaceSearch}
            workspaceFilter={workspaceFilter}
            onSearchChange={setWorkspaceSearch}
            onWorkspaceFilterChange={setWorkspaceFilter}
            onPageChange={changePage}
            onUserChange={switchUser}
            onLogout={logout}
            onError={setApiError}
          />}
        {apiError && <div className="api-error-banner" role="alert"><span>{apiError}</span><button onClick={() => setApiError('')} aria-label="Tutup pesan">×</button></div>}
        {portfolioSuccessMessage && <div className="portfolio-success-banner" role="status"><span>{portfolioSuccessMessage}</span><button onClick={() => setPortfolioSuccessMessage('')} aria-label="Tutup notifikasi">×</button></div>}
        {role === 'CLIENT' && ['explore', 'catalog'].includes(page) && <ExplorePage
          db={db}
          featuredPortfolioId={featuredPortfolioId}
          clientLocation={clientLocation}
          userLocation={currentUser?.location}
          setClientLocation={updateClientLocation}
          onSeeCatalog={scrollToCatalog}
          category={catalogCategory}
          onCategoryChange={setCatalogCategory}
          search={catalogSearch}
          designerFilter={designerFilter}
          onDesignerFilterChange={setDesignerFilter}
          onOrder={startOrder}
        />}
        {role !== 'CLIENT' && page === 'explore' && <ExplorePage db={db} featuredPortfolioId={featuredPortfolioId} clientLocation={clientLocation} userLocation={currentUser?.location} setClientLocation={updateClientLocation} onSeeCatalog={() => changePage('catalog')} category="ALL" onCategoryChange={() => {}} search="" designerFilter={null} onDesignerFilterChange={() => {}} onOrder={startOrder} />}
        {role !== 'CLIENT' && page === 'catalog' && <CatalogPage db={db} onOrder={(service) => setOrderService(service)} canOrder={role === 'CLIENT'} />}
        {page === 'orders' && currentUser && <OrdersPage db={db} role={role} currentUser={currentUser} search={role === 'DESIGNER' ? workspaceSearch : ''} categoryFilter={role === 'DESIGNER' ? workspaceFilter : 'ALL'} onSavePortfolio={savePortfolio} onDeletePortfolio={deletePortfolio} onAddRevision={addRevision} onApproveDesign={(orderId) => performMutation(() => api.approveDesign(orderId, currentUser.user_id))} onMarkPrintReady={(orderId) => performMutation(() => api.markPrintReady(orderId, currentUser.user_id))} onConfirmPayment={(paymentId) => performMutation(() => api.confirmPayment(paymentId, currentUser.user_id))} onToggleRevision={toggleRevision} onUpdateOrder={updateOrder} onUpdatePayment={updatePayment} onUpdateDelivery={updateDelivery} onSaveDeliverable={saveOrderDeliverable} onRequestCancellation={requestOrderCancellation} />}
        {page === 'courier' && <CourierPage db={db} currentUser={currentUser} search={workspaceSearch} workspaceFilter={workspaceFilter} onWorkspaceFilterChange={setWorkspaceFilter} onClaim={assignCourier} onUpdateDelivery={updateDelivery} />}
        {page === 'admin' && <AdminPage db={db} search={workspaceSearch} workspaceFilter={workspaceFilter} onUpdatePayment={updatePayment} onAssignCourier={assignCourier} onReviewCancellation={reviewOrderCancellation} onOpenCatalog={() => changePage('admin-catalog')} />}
        {page === 'admin-catalog' && <AdminCatalogPage db={db} search={workspaceSearch} onSave={saveService} onSetActive={setServiceActive} onDelete={deleteService} />}
      </main>
      {orderService && currentUser && <OrderModal key={orderService.service_id} service={orderService} studio={db.studios.find((item) => item.studio_id === orderService.studio_id)} clientLocation={clientLocation} currentUser={currentUser} onClose={() => setOrderService(null)} onSubmit={addOrder} />}
      {authMode && <AuthModal users={db.users} mode={authMode} onClose={() => { setAuthMode(''); setPendingOrderService(null); }} onModeChange={setAuthMode} onLogin={login} onRegister={register} />}
    </div>
  );
}
