import { useState } from 'react';
import Icon from '../components/Icon.jsx';
import InteractiveLeafletMap from '../components/InteractiveLeafletMap.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { formatDate, formatRupiah, humanizeEnum } from '../utils/format.js';
import { getPrintBriefSummary, getPrintQuantityLabel, getPrintStartingPrice, getServicePrintType } from '../utils/printPricing.js';
import { getDeliveryDetails } from '../utils/deliveryDetails.js';
import { toWhatsAppUrl } from '../utils/phone.js';
import { getClientDesignInfo, getDesignReferenceInfo } from '../utils/orderBrief.js';
import { calculateDeliveryQuote, normalizeMapLocation, pangkalpinangLocation } from '../utils/geo.js';

const adminSections = [
  ['actions', 'Tindakan Admin', 'bell', 'admin-actions'],
  ['transactions', 'Transaksi', 'box', 'admin-transactions'],
  ['logistics', 'Logistik', 'arrow', 'admin-deliveries'],
  ['studios', 'Studio & Jangkauan', 'map', 'admin-studios'],
  ['catalog', 'Katalog Aktif', 'grid', null],
  ['summary', 'Pengguna / Ringkasan', 'compass', 'admin-overview'],
];

export default function AdminPage({ db, search = '', workspaceFilter = 'ALL', onUpdatePayment, onAssignCourier, onReviewCancellation, onOpenCatalog }) {
  const [cancellationNotes, setCancellationNotes] = useState({});
  const [selectedStudioId, setSelectedStudioId] = useState(db.studios[0]?.studio_id ?? null);
  const paidTotal = db.payments.filter((payment) => payment.payment_status === 'PAID').reduce((total, payment) => total + Number(payment.amount), 0);
  const pendingPayments = db.payments.filter((payment) => payment.payment_status === 'PENDING').length;
  const activeDeliveries = db.deliveries.filter((delivery) => {
    const order = db.orders.find((item) => item.order_id === delivery.order_id);
    return !['DONE', 'CANCELLED'].includes(delivery.status)
      && !['CANCEL_REQUESTED', 'CANCELLED'].includes(order?.status);
  }).length;
  const unassignedDeliveries = db.deliveries.filter((delivery) => {
    const order = db.orders.find((item) => item.order_id === delivery.order_id);
    return delivery.courier_id === null && delivery.status === 'PENDING'
      && !['CANCEL_REQUESTED', 'CANCELLED'].includes(order?.status);
  }).length;
  const couriers = db.users.filter((user) => user.role === 'COURIER');
  const selectedStudio = db.studios.find((studio) => studio.studio_id === selectedStudioId) || db.studios[0] || null;
  const mapStudios = db.studios.map((studio) => ({
    ...studio,
    location: normalizeMapLocation(studio.location),
    service_area: Array.isArray(studio.service_area) ? studio.service_area : [],
  }));
  const selectedMapStudio = mapStudios.find((studio) => studio.studio_id === selectedStudio?.studio_id) || mapStudios[0] || null;
  const pendingPaymentRows = db.payments.filter((payment) => payment.payment_status === 'PENDING')
    .map((payment) => ({
      payment,
      order: db.orders.find((order) => order.order_id === payment.order_id),
    }))
    .filter(({ order }) => order);
  const query = search.trim().toLocaleLowerCase('id-ID');
  const matchesSearch = (...values) => !query || values.some((value) => String(value || '').toLocaleLowerCase('id-ID').includes(query));
  const cancellationRequests = db.orders.filter((order) => {
    if (order.cancel_status !== 'PENDING_APPROVAL'
      || !['ALL', 'CANCELLATION_PENDING'].includes(workspaceFilter)) return false;
    const service = db.services.find((item) => item.service_id === order.service_id);
    const client = db.users.find((item) => item.user_id === order.client_id);
    return matchesSearch(order.order_id, order.cancel_reason, service?.service_name, client?.full_name, client?.phone_number);
  });
  const visibleOrders = db.orders.filter((order) => {
    const service = db.services.find((item) => item.service_id === order.service_id);
    const client = db.users.find((item) => item.user_id === order.client_id);
    const payment = db.payments.find((item) => item.order_id === order.order_id);
    const delivery = db.deliveries.find((item) => item.order_id === order.order_id);
    const filterMatches = workspaceFilter === 'ALL'
      || workspaceFilter === 'PAYMENT_PENDING' && payment?.payment_status === 'PENDING'
      || workspaceFilter === 'CANCELLATION_PENDING' && order.cancel_status === 'PENDING_APPROVAL'
      || workspaceFilter === 'DELIVERY_ACTIVE' && delivery && !['DONE', 'CANCELLED'].includes(delivery.status);
    return filterMatches && matchesSearch(
      order.order_id,
      order.status,
      order.brief,
      service?.service_name,
      service?.category,
      client?.full_name,
      client?.phone_number,
      payment?.payment_status,
    );
  });
  const visibleDeliveries = db.deliveries.filter((delivery) => {
    const order = db.orders.find((item) => item.order_id === delivery.order_id);
    const client = db.users.find((item) => item.user_id === order?.client_id);
    const service = db.services.find((item) => item.service_id === order?.service_id);
    const courier = couriers.find((item) => item.user_id === delivery.courier_id);
    const filterMatches = workspaceFilter === 'ALL'
      || workspaceFilter === 'DELIVERY_ACTIVE' && !['DONE', 'CANCELLED'].includes(delivery.status);
    return filterMatches && matchesSearch(
      delivery.delivery_id,
      delivery.order_id,
      delivery.delivery_type,
      delivery.status,
      order?.brief,
      service?.service_name,
      client?.full_name,
      client?.phone_number,
      courier?.full_name,
    );
  });
  const reviewCancellation = (orderId, action) => onReviewCancellation(
    orderId,
    action,
    cancellationNotes[orderId] || '',
  );
  const openAdminSection = (section) => {
    if (section === 'catalog') {
      onOpenCatalog();
      return;
    }
    document.getElementById(section)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="page-content admin-page">
      <div className="page-heading role-page-heading"><div><div className="welcome-overline">RUANG KERJA ADMIN</div><h1>Operasional <span>RuangKarya.</span></h1><p>Pantau transaksi, partner, dan kelancaran pengiriman di satu tempat.</p></div><div className="admin-live"><i /> Data langsung dari MySQL</div></div>
      <nav className="admin-section-nav" aria-label="Navigasi Admin">
        {adminSections.map(([id, label, icon, target]) => <button key={id} type="button" onClick={() => openAdminSection(target || id)} aria-label={label}>
          <Icon name={icon} size={22} /><span>{label}</span>
        </button>)}
      </nav>
      <section className="admin-overview" id="admin-overview">
        <div className="admin-metrics">
        <article className="admin-metric"><span className="admin-metric-icon metric-green"><Icon name="box" /></span><div><small>Total pesanan</small><strong>{db.orders.length}</strong><span>{db.orders.filter((order) => order.status === 'PENDING').length} menunggu proses</span></div></article>
        <article className="admin-metric"><span className="admin-metric-icon metric-blue"><Icon name="grid" /></span><div><small>Pembayaran diterima</small><strong>{formatRupiah(paidTotal)}</strong><span>{pendingPayments} pembayaran menunggu</span></div></article>
        <article className="admin-metric"><span className="admin-metric-icon metric-amber"><Icon name="pin" /></span><div><small>Pengiriman aktif</small><strong>{activeDeliveries}</strong><span>{unassignedDeliveries} belum ditugaskan</span></div></article>
        <article className="admin-metric"><span className="admin-metric-icon metric-purple"><Icon name="compass" /></span><div><small>Partner & layanan</small><strong>{db.studios.length} <em>·</em> {db.services.filter((item) => Number(item.is_active) === 1).length}</strong><span>studio · layanan aktif</span></div></article>
        </div>
        <section className="admin-panel admin-users-panel">
          <div className="admin-panel-heading"><div><div className="section-eyebrow">PENGGUNA</div><h2>Akun Ruang Karya</h2><p>Ringkasan akun klien, designer, kurir, dan admin.</p></div><span className="panel-counter">{db.users.length}</span></div>
          <div className="admin-user-grid">{db.users.map((user) => <article className="admin-user-row" key={user.user_id}>
            <span className="admin-user-avatar">{user.full_name.slice(0, 1)}</span>
            <span><strong>{user.full_name}</strong><small>{user.phone_number}</small></span>
            <b>{humanizeEnum(user.role)}</b>
          </article>)}</div>
        </section>
      </section>

      <section className="admin-panel cancellation-approval-panel" id="admin-actions">
        <div className="admin-panel-heading">
          <div><div className="section-eyebrow">TINDAKAN ADMIN</div><h2>Persetujuan Pembatalan</h2><p>Tinjau alasan, pembayaran, dan pengiriman sebelum mengambil keputusan.</p></div>
          <span className="panel-counter">{cancellationRequests.length}</span>
        </div>
        {cancellationRequests.length ? <div className="cancellation-request-list">
          {cancellationRequests.map((order) => {
            const service = db.services.find((item) => item.service_id === order.service_id);
            const client = db.users.find((item) => item.user_id === order.client_id);
            const payment = db.payments.find((item) => item.order_id === order.order_id);
            const delivery = db.deliveries.find((item) => item.order_id === order.order_id);
            return <article className="cancellation-request-card" key={order.order_id}>
              <div className="cancellation-request-heading">
                <div><strong>#{order.order_id} · {service?.service_name || 'Layanan'}</strong><small>{client?.full_name || 'Klien'} · {formatDate(order.cancel_requested_at)}</small></div>
                <StatusBadge status="PENDING_APPROVAL" />
              </div>
              <div className="cancellation-request-facts">
                <span>Total pesanan <strong>{formatRupiah(order.total_price)}</strong></span>
                <span>Pembayaran <strong>{payment ? `${humanizeEnum(payment.payment_status)} · ${humanizeEnum(payment.method)}` : 'Belum ada'}</strong></span>
                <span>Pengiriman <strong>{delivery ? `${humanizeEnum(delivery.status)} · ${humanizeEnum(delivery.delivery_type)}` : 'Tidak ada kurir'}</strong></span>
              </div>
              <div className="cancellation-reason"><small>ALASAN KLIEN</small><p>{order.cancel_reason}</p></div>
              {payment?.payment_status === 'PAID' && <p className="refund-follow-up">Pembayaran sudah PAID. Jika pembatalan disetujui, perlu tindak lanjut refund/penyesuaian oleh Admin.</p>}
              <label className="form-label">Catatan Admin <span className="optional">opsional</span>
                <textarea rows="2" maxLength="2000" value={cancellationNotes[order.order_id] || ''} onChange={(event) => setCancellationNotes((current) => ({ ...current, [order.order_id]: event.target.value }))} placeholder="Catatan persetujuan atau alasan penolakan" />
              </label>
              <div className="cancellation-form-actions">
                <button className="outline-button cancellation-reject-button" onClick={() => reviewCancellation(order.order_id, 'REJECT')}>Tolak Pembatalan</button>
                <button className="primary-button" onClick={() => reviewCancellation(order.order_id, 'APPROVE')}>Setujui Pembatalan</button>
              </div>
            </article>;
          })}
        </div> : <div className="cancellation-empty-state">Tidak ada pengajuan pembatalan yang menunggu persetujuan.</div>}
        <div className="admin-payment-review">
          <div className="admin-payment-review-heading"><div><h3>Verifikasi pembayaran</h3><p>Pembayaran yang menunggu konfirmasi Admin.</p></div><span className="panel-counter">{pendingPaymentRows.length}</span></div>
          {pendingPaymentRows.length ? pendingPaymentRows.map(({ payment, order }) => {
            const service = db.services.find((item) => item.service_id === order.service_id);
            const client = db.users.find((item) => item.user_id === order.client_id);
            return <article className="admin-payment-review-row" key={payment.payment_id}>
              <span><strong>#{order.order_id} · {service?.service_name || 'Layanan'}</strong><small>{client?.full_name || 'Klien'} · {humanizeEnum(payment.method)} · {formatRupiah(payment.amount)}</small></span>
              <div><button type="button" className="outline-button" onClick={() => onUpdatePayment(payment.payment_id, 'FAILED')}>Tolak</button><button type="button" className="primary-button" onClick={() => onUpdatePayment(payment.payment_id, 'PAID')}>Konfirmasi PAID</button></div>
            </article>;
          }) : <p className="admin-empty">Tidak ada pembayaran yang menunggu verifikasi.</p>}
        </div>
      </section>

      <div className="admin-grid">
        <section className="admin-panel admin-orders-panel" id="admin-transactions">
          <div className="admin-panel-heading"><div><div className="section-eyebrow">TRANSAKSI</div><h2>Pesanan & pembayaran</h2><p>Pembaruan status pembayaran langsung tersimpan.</p></div><span className="panel-counter">{visibleOrders.length}</span></div>
          <div className="admin-order-list">{visibleOrders.length ? visibleOrders.map((order) => {
            const service = db.services.find((item) => item.service_id === order.service_id);
            const client = db.users.find((item) => item.user_id === order.client_id);
            const payment = db.payments.find((item) => item.order_id === order.order_id);
            const designInfo = getClientDesignInfo(order.brief);
            const referenceInfo = getDesignReferenceInfo(order.brief);
            const orderPrintType = getServicePrintType(service);
            return <article className="admin-order-row" key={order.order_id}>
              <span className={`order-thumb thumb-${service?.category?.toLowerCase() || 'logo'}`}>{service?.category === 'SABLON' ? '▤' : service?.category === 'POSTER' ? '▧' : '✳'}</span>
              <div className="admin-order-copy">
                <strong>#{order.order_id} · {service?.service_name}</strong>
                <small>{client?.full_name} · {formatDate(order.created_at)}</small>
                {orderPrintType !== 'NONE' && <small>{getPrintQuantityLabel(orderPrintType, order.quantity)} · {getPrintBriefSummary(order.brief)}</small>}
                {designInfo.isPrintOnly && <><small><b className="print-only-badge">SIAP CETAK (FILE CLIENT)</b></small><div className="admin-design-links">{designInfo.fileUrl && <a href={designInfo.fileUrl} target="_blank" rel="noreferrer" download>Download file desain client</a>}{designInfo.link && <a href={designInfo.link} target="_blank" rel="noreferrer">Lihat tautan desain client</a>}</div></>}
                {referenceInfo.hasReferences && !designInfo.isPrintOnly && <div className="admin-reference-file-links">
                  <strong>Referensi dari Client</strong>
                  {referenceInfo.files.map((file) => <div key={file.url}>
                    {file.isImage && <a href={file.url} target="_blank" rel="noreferrer"><img src={file.url} alt={`Pratinjau ${file.name}`} /></a>}
                    <a href={file.url} target="_blank" rel="noreferrer" download>{file.name} · Buka / Unduh</a>
                  </div>)}
                  {referenceInfo.link && <a href={referenceInfo.link} target="_blank" rel="noreferrer">Link referensi eksternal</a>}
                  {referenceInfo.context && <small>{referenceInfo.context}</small>}
                </div>}
                <span><StatusBadge status={order.status} /> <StatusBadge status={payment?.payment_status || 'PENDING'} /></span>
              </div>
              <div className="admin-order-payment"><strong>{formatRupiah(order.total_price)}</strong>{payment ? <select aria-label={`Pembayaran pesanan ${order.order_id}`} value={payment.payment_status} onChange={(event) => onUpdatePayment(payment.payment_id, event.target.value)}>{['PENDING', 'PAID', 'FAILED'].map((status) => <option value={status} key={status}>{humanizeEnum(status)}</option>)}</select> : <small>Belum ada pembayaran</small>}</div>
            </article>;
          }) : <p className="admin-empty">Tidak ada pesanan yang cocok dengan pencarian atau filter.</p>}</div>
        </section>

        <section className="admin-panel" id="admin-deliveries">
          <div className="admin-panel-heading"><div><div className="section-eyebrow">LOGISTIK</div><h2>Penugasan kurir</h2><p>Tetapkan kurir untuk setiap titik jemput atau antar.</p></div><Icon name="pin" className="admin-heading-icon" /></div>
          <div className="admin-delivery-list">{visibleDeliveries.length ? visibleDeliveries.map((delivery) => {
            const order = db.orders.find((item) => item.order_id === delivery.order_id);
            const client = db.users.find((item) => item.user_id === order?.client_id);
            const courier = couriers.find((item) => item.user_id === delivery.courier_id);
            const orderService = db.services.find((item) => item.service_id === order?.service_id);
            const studio = db.studios.find((item) => item.studio_id === orderService?.studio_id);
            const deliveryQuote = studio && delivery.location
              ? calculateDeliveryQuote(studio.location, delivery.location, studio.service_area)
              : null;
            const contact = getDeliveryDetails(order?.brief, client?.phone_number);
            const whatsAppUrl = toWhatsAppUrl(contact.phoneNumber);
            return <article className="admin-delivery-row" key={delivery.delivery_id}>
              <span className="delivery-type-icon">{delivery.delivery_type === 'JEMPUT' ? '↓' : '↑'}</span>
              <div className="admin-delivery-copy"><strong>{humanizeEnum(delivery.delivery_type)} · #{delivery.order_id}</strong><small title={contact.address || order?.brief}>{contact.address || order?.brief}</small><StatusBadge status={delivery.status} />{deliveryQuote && <small>{deliveryQuote.zone_label} · {deliveryQuote.distance_km.toFixed(2)} km · Ongkir {formatRupiah(delivery.fee)}</small>}<div className="admin-delivery-links">{delivery.location && <a href={`https://www.google.com/maps?q=${delivery.location.lat},${delivery.location.lng}`} target="_blank" rel="noreferrer">Buka di Google Maps</a>}{whatsAppUrl && <a href={whatsAppUrl} target="_blank" rel="noreferrer">Hubungi via WhatsApp</a>}</div></div>
              <label className="assign-courier-label">KURIR<select aria-label={`Kurir pengiriman ${delivery.delivery_id}`} value={delivery.courier_id ?? ''} disabled={delivery.status !== 'PENDING'} onChange={(event) => onAssignCourier(delivery.delivery_id, event.target.value ? Number(event.target.value) : null)}><option value="">Belum ditugaskan</option>{couriers.map((item) => <option key={item.user_id} value={item.user_id}>{item.full_name}</option>)}</select></label>
              {courier && <span className="assigned-courier">Ditangani {courier.full_name}</span>}
            </article>;
          }) : <p className="admin-empty">Belum ada data pengiriman yang cocok dengan pencarian atau filter.</p>}</div>
        </section>
      </div>

      <div className="admin-grid admin-reference-grid">
        <section className="admin-panel" id="admin-studios">
          <div className="admin-panel-heading"><div><div className="section-eyebrow">PARTNER TERDAFTAR</div><h2>Studio & jangkauan</h2><p>Koordinat studio dan jumlah titik area layanan.</p></div></div>
          {selectedMapStudio && <>
            <div className="admin-studio-map-legend" aria-label="Legenda peta studio">
              <span><i className="admin-map-area-key" /> Area layanan</span>
              <span><i className="admin-map-studio-key">✳</i> Lokasi studio</span>
            </div>
            <div className="admin-studio-map">
              <InteractiveLeafletMap
                studios={mapStudios}
                clientLocation={normalizeMapLocation(selectedMapStudio.location, pangkalpinangLocation)}
                setClientLocation={() => {}}
                selectedStudio={selectedMapStudio}
                setSelectedStudio={(studio) => setSelectedStudioId(studio.studio_id)}
                showClientMarker={false}
                showAllServiceAreas
              />
            </div>
          </>}
          <div className="admin-studio-list">{db.studios.map((studio) => <button className={`admin-studio-row ${studio.studio_id === selectedStudio?.studio_id ? 'admin-studio-row-active' : ''}`} key={studio.studio_id} onClick={() => setSelectedStudioId(studio.studio_id)}>
            <span className="studio-avatar studio-avatar-1">✳</span><span className="admin-studio-copy"><strong>{studio.studio_name}</strong><small>{studio.address}</small><span><Icon name="pin" size={12} /> {normalizeMapLocation(studio.location).lat.toFixed(5)}, {normalizeMapLocation(studio.location).lng.toFixed(5)} <b>·</b> {Array.isArray(studio.service_area) ? studio.service_area.length : 0} titik polygon</span></span>
          </button>)}</div>
        </section>
        <section className="admin-panel" id="admin-services">
          <div className="admin-panel-heading"><div><div className="section-eyebrow">KATALOG AKTIF</div><h2>Layanan per studio</h2><p>Harga dan estimasi bersumber dari tabel services.</p></div></div>
          <div className="admin-service-list">{db.services.filter((item) => Number(item.is_active) === 1).map((service) => {
            const studio = db.studios.find((item) => item.studio_id === service.studio_id);
            const designer = db.users.find((item) => item.user_id === service.designer_id);
            const printType = getServicePrintType(service);
            return <article className="admin-service-row" key={service.service_id}><span className="service-category-admin">{humanizeEnum(service.category)}</span><div><strong>{service.service_name}</strong><small>{studio?.studio_name} · {designer?.full_name}</small></div><span className="admin-service-price">{formatRupiah(getPrintStartingPrice(service))}<small>{printType === 'POSTER' ? '/ lembar' : printType === 'BANNER' ? '/ m²' : printType === 'SABLON' ? '/ kaos' : `${service.estimated_days} hari`}</small></span></article>;
          })}</div>
        </section>
      </div>
    </div>
  );
}
