import { useMemo, useState } from 'react';
import Icon from '../components/Icon.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { formatDate, formatRupiah, humanizeEnum } from '../utils/format.js';
import { getClientDesignInfo } from '../utils/orderBrief.js';
import { getPrintBriefSummary, getPrintQuantityLabel, getServicePrintType } from '../utils/printPricing.js';
import { calculateDeliveryQuote } from '../utils/geo.js';

export default function OrdersPage({ db, role, currentUser, onAddRevision, onToggleRevision, onUpdateOrder, onUpdatePayment, onUpdateDelivery }) {
  const [selectedId, setSelectedId] = useState(null);
  const [revisionNote, setRevisionNote] = useState('');
  const visibleOrders = useMemo(() => {
    if (role === 'ADMIN') return db.orders;
    if (role === 'DESIGNER') return db.orders.filter((order) => (
      db.services.find((service) => service.service_id === order.service_id)?.designer_id === currentUser.user_id
      && !getClientDesignInfo(order.brief).isPrintOnly
    ));
    if (role === 'COURIER') return db.orders.filter((order) => db.deliveries.some((delivery) => delivery.order_id === order.order_id));
    return db.orders.filter((order) => order.client_id === currentUser.user_id);
  }, [db, role, currentUser]);
  const activeOrder = visibleOrders.find((order) => order.order_id === selectedId) || visibleOrders[0] || null;
  const service = activeOrder && db.services.find((item) => item.service_id === activeOrder.service_id);
  const studio = service && db.studios.find((item) => item.studio_id === service.studio_id);
  const payment = activeOrder && db.payments.find((item) => item.order_id === activeOrder.order_id);
  const deliveries = activeOrder ? db.deliveries.filter((item) => item.order_id === activeOrder.order_id) : [];
  const revisions = activeOrder ? db.revisions.filter((item) => item.order_id === activeOrder.order_id) : [];
  const activeDesignInfo = activeOrder ? getClientDesignInfo(activeOrder.brief) : null;
  const canProcess = role === 'DESIGNER' || role === 'ADMIN';
  const canDeliver = role === 'COURIER' || role === 'ADMIN';

  return (
    <div className="page-content">
      <div className="page-heading orders-heading"><div><div className="welcome-overline">{role === 'DESIGNER' ? 'RUANG KERJA DESIGNER' : 'RUANG KARYAMU, TERPANTAU'}</div><h1>{role === 'DESIGNER' ? <>Antrean <span>pengerjaan desain.</span></> : <>Pesanan <span>dan progresnya.</span></>}</h1><p>{role === 'DESIGNER' ? 'Tinjau brief, deadline, dan tindak lanjuti revisi dari klien.' : 'Pantau setiap langkah pesanan dan sampaikan revisi langsung ke partner.'}</p></div><div className="order-count"><strong>{visibleOrders.length}</strong><span>{role === 'DESIGNER' ? 'tugas desain' : 'pesanan'}</span></div></div>
      <div className="order-workspace">
        <section className="orders-list-card"><div className="list-card-heading"><div><h2>Semua pesanan</h2><span>{visibleOrders.length} pesanan ditemukan</span></div><button className="filter-small"><Icon name="grid" size={14} /> Terbaru <Icon name="chevron" size={13} /></button></div>
          {visibleOrders.length ? visibleOrders.map((order) => {
            const orderService = db.services.find((item) => item.service_id === order.service_id);
            const orderStudio = db.studios.find((item) => item.studio_id === orderService?.studio_id);
            const orderPayment = db.payments.find((item) => item.order_id === order.order_id);
            const designInfo = getClientDesignInfo(order.brief);
            const orderPrintType = getServicePrintType(orderService);
            return <button className={`order-list-item ${activeOrder?.order_id === order.order_id ? 'order-item-active' : ''}`} key={order.order_id} onClick={() => setSelectedId(order.order_id)}>
              <span className={`order-thumb thumb-${orderService?.category?.toLowerCase() || 'logo'}`}>{orderService?.category === 'SABLON' ? '▤' : orderService?.category === 'POSTER' ? '▧' : orderService?.category === 'UI_UX' ? '▣' : '✳'}</span>
              <span className="order-list-copy"><strong>{orderService?.service_name || 'Layanan kreatif'}</strong><small>#{order.order_id} <i>·</i> {orderStudio?.studio_name}</small>{orderPrintType !== 'NONE' && <small>{getPrintQuantityLabel(orderPrintType, order.quantity)}{getPrintBriefSummary(order.brief) ? ` · ${getPrintBriefSummary(order.brief)}` : ''}</small>}{designInfo.isPrintOnly && <small><b className="print-only-badge">SIAP CETAK (FILE CLIENT)</b></small>}<span><StatusBadge status={order.status} /><StatusBadge status={orderPayment?.payment_status || 'PENDING'} /></span></span>
              <span className="order-list-right"><strong>{formatRupiah(order.total_price)}</strong><small>{formatDate(order.created_at)}</small><Icon name="chevron" size={15} /></span>
            </button>;
          }) : <div className="empty-state compact-empty"><span>▤</span><h3>Belum ada pesanan</h3><p>Pesanan yang relevan dengan peran ini akan muncul di sini.</p></div>}
        </section>
        {activeOrder && <section className="order-detail-card">
          <div className="detail-topline"><span>DETAIL PESANAN <b>#{activeOrder.order_id}</b></span><button className="icon-button" aria-label="Opsi"><span className="more-dots">•••</span></button></div>
          <div className="detail-service"><span className="order-thumb thumb-detail">{service?.category === 'SABLON' ? '▤' : '✳'}</span><div><h2>{service?.service_name}</h2><p>{studio?.studio_name} <i>·</i> Dipesan {formatDate(activeOrder.created_at)}</p></div></div>
          <div className="progress-track"><div className="progress-step progress-complete"><span>✓</span><small>Dipesan</small></div><div className={`progress-step ${['PROCESS', 'REVISION', 'DONE'].includes(activeOrder.status) ? 'progress-complete' : ''}`}><span>2</span><small>Dikerjakan</small></div><div className={`progress-step ${activeOrder.status === 'DONE' ? 'progress-complete' : ''}`}><span>3</span><small>Selesai</small></div></div>
          <div className="detail-status-row"><span>Status pesanan</span><div>{canProcess ? <select aria-label="Status pesanan" className="inline-select" value={activeOrder.status} onChange={(event) => onUpdateOrder(activeOrder.order_id, event.target.value)}>{['PENDING', 'PROCESS', 'REVISION', 'DONE'].map((item) => <option key={item} value={item}>{humanizeEnum(item)}</option>)}</select> : <StatusBadge status={activeOrder.status} />}</div></div>
          <div className="detail-section"><div className="detail-section-title"><h3>Brief pesanan</h3><span>{getServicePrintType(service) !== 'NONE' ? getPrintQuantityLabel(getServicePrintType(service), activeOrder.quantity) : `${activeOrder.quantity} ${service?.category === 'SABLON' ? 'pcs' : 'item'}`}</span></div>{activeDesignInfo?.isPrintOnly && <span className="print-only-badge">SIAP CETAK (FILE CLIENT)</span>}<p className="brief-copy">{activeOrder.brief}</p>{(activeDesignInfo?.fileUrl || activeDesignInfo?.link) && <div className="client-design-links">{activeDesignInfo.isImage && <a href={activeDesignInfo.fileUrl} target="_blank" rel="noreferrer"><img src={activeDesignInfo.fileUrl} alt="Pratinjau file desain siap cetak" /></a>}{activeDesignInfo.fileUrl && <a href={activeDesignInfo.fileUrl} target="_blank" rel="noreferrer" download>Download file desain client</a>}{activeDesignInfo.link && <a href={activeDesignInfo.link} target="_blank" rel="noreferrer">Buka tautan desain client</a>}</div>}<div className="deadline-line"><Icon name="clock" size={14} /> Deadline <strong>{formatDate(activeOrder.deadline)}</strong></div></div>
          <div className="detail-section revision-section"><div className="detail-section-title"><h3>Catatan revisi</h3><span className="revision-count">{revisions.length}</span></div>
            {revisions.length ? <div className="revision-list">{revisions.map((revision) => <div className="revision-item" key={revision.revision_id}><span className="revision-avatar">N</span><div className="revision-copy"><div><strong>{role === 'CLIENT' ? 'Kamu' : currentUser.full_name}</strong><time>{formatDate(revision.requested_at, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</time></div><p>{revision.revision_note}</p><div className="revision-action"><StatusBadge status={revision.status} />{(canProcess || role === 'CLIENT') && <button onClick={() => onToggleRevision(revision.revision_id, revision.status === 'OPEN' ? 'DONE' : 'OPEN')}>{revision.status === 'OPEN' ? 'Tandai selesai' : 'Buka kembali'}</button>}</div></div></div>)}</div> : <p className="no-revisions">Belum ada catatan revisi untuk pesanan ini.</p>}
            {role === 'CLIENT' && <form className="revision-form" onSubmit={async (event) => { event.preventDefault(); if (!revisionNote.trim()) return; const saved = await onAddRevision(activeOrder.order_id, revisionNote.trim()); if (saved) setRevisionNote(''); }}><textarea value={revisionNote} onChange={(event) => setRevisionNote(event.target.value)} placeholder="Tulis catatan revisi..." rows="2" /><button type="submit" disabled={!revisionNote.trim()}><Icon name="plus" size={15} /> Tambah catatan</button></form>}
          </div>
          <div className="detail-section payment-detail"><div className="detail-section-title"><h3>Pembayaran</h3>{payment && (role === 'ADMIN' ? <select className="inline-select" value={payment.payment_status} onChange={(event) => onUpdatePayment(payment.payment_id, event.target.value)}>{['PENDING', 'PAID', 'FAILED'].map((item) => <option key={item}>{item}</option>)}</select> : <StatusBadge status={payment?.payment_status || 'PENDING'} />)}</div><p>{payment ? `${humanizeEnum(payment.method)} · ${formatRupiah(payment.amount)}` : 'Belum ada pembayaran'}</p></div>
          {deliveries.map((delivery) => {
            const deliveryQuote = studio && delivery.location
              ? calculateDeliveryQuote(studio.location, delivery.location, studio.service_area)
              : null;
            return <div className="detail-section delivery-detail" key={delivery.delivery_id}><div className="detail-section-title"><h3>Antar-jemput · {humanizeEnum(delivery.delivery_type)}</h3>{canDeliver ? <select className="inline-select" value={delivery.status} onChange={(event) => onUpdateDelivery(delivery.delivery_id, event.target.value)}>{['PENDING', 'ON_THE_WAY', 'DONE'].map((item) => <option key={item} value={item}>{humanizeEnum(item)}</option>)}</select> : <StatusBadge status={delivery.status} />}</div><p><Icon name="pin" size={14} /> {delivery.location.lat.toFixed(4)}, {delivery.location.lng.toFixed(4)} <span>·</span> {formatDate(delivery.scheduled_at)} <b>{formatRupiah(delivery.fee)}</b></p>{deliveryQuote && <p className="delivery-zone-summary"><strong>{deliveryQuote.zone_label}</strong> · {deliveryQuote.distance_km.toFixed(2)} km dari studio</p>}</div>;
          })}
        </section>}
      </div>
    </div>
  );
}
