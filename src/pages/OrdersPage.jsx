import { useEffect, useMemo, useState } from 'react';
import Icon from '../components/Icon.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import DesignerPortfolioModal from '../components/DesignerPortfolioModal.jsx';
import { formatDate, formatRupiah, humanizeEnum } from '../utils/format.js';
import { getClientDesignInfo, getDesignReferenceInfo, getOrderDeliverableInfo } from '../utils/orderBrief.js';
import { getPrintBriefSummary, getPrintQuantityLabel, getServicePrintType } from '../utils/printPricing.js';
import { calculateDeliveryQuote } from '../utils/geo.js';

export default function OrdersPage({ db, role, currentUser, search = '', categoryFilter = 'ALL', onAddRevision, onToggleRevision, onUpdateOrder, onUpdatePayment, onUpdateDelivery, onSaveDeliverable, onRequestCancellation, onSavePortfolio, onDeletePortfolio, onApproveDesign, onMarkPrintReady, onConfirmPayment }) {
  const [selectedId, setSelectedId] = useState(null);
  const [revisionNote, setRevisionNote] = useState('');
  const [deliverableFile, setDeliverableFile] = useState(null);
  const [deliverableLink, setDeliverableLink] = useState('');
  const [deliverableError, setDeliverableError] = useState('');
  const [isSavingDeliverable, setIsSavingDeliverable] = useState(false);
  const [isApprovingDesign, setIsApprovingDesign] = useState(false);
  const [isConfirmingPayment, setIsConfirmingPayment] = useState(false);
  const [isMarkingPrintReady, setIsMarkingPrintReady] = useState(false);
  const [showCancellationForm, setShowCancellationForm] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelConfirmed, setCancelConfirmed] = useState(false);
  const [cancelError, setCancelError] = useState('');
  const [showPortfolioForm, setShowPortfolioForm] = useState(false);
  const visibleOrders = useMemo(() => {
    let orders;
    if (role === 'ADMIN') orders = db.orders;
    else if (role === 'DESIGNER') orders = db.orders.filter((order) => (
      db.services.find((service) => service.service_id === order.service_id)?.designer_id === currentUser.user_id
      && !getClientDesignInfo(order.brief).isPrintOnly
    ));
    else if (role === 'COURIER') orders = db.orders.filter((order) => db.deliveries.some((delivery) => delivery.order_id === order.order_id));
    else orders = db.orders.filter((order) => order.client_id === currentUser.user_id);

    const query = search.trim().toLocaleLowerCase('id-ID');
    return orders.filter((order) => {
      const service = db.services.find((item) => item.service_id === order.service_id);
      const studio = db.studios.find((item) => item.studio_id === service?.studio_id);
      const client = db.users.find((item) => item.user_id === order.client_id);
      const payment = db.payments.find((item) => item.order_id === order.order_id);
      const categoryMatches = role !== 'DESIGNER' || categoryFilter === 'ALL' || service?.category === categoryFilter;
      const searchMatches = !query || [
        order.order_id,
        order.status,
        order.brief,
        service?.service_name,
        service?.category,
        studio?.studio_name,
        client?.full_name,
        client?.phone_number,
        payment?.payment_status,
      ].some((value) => String(value || '').toLocaleLowerCase('id-ID').includes(query));
      return categoryMatches && searchMatches;
    });
  }, [db, role, currentUser, search, categoryFilter]);
  const activeOrder = visibleOrders.find((order) => order.order_id === selectedId) || visibleOrders[0] || null;
  const service = activeOrder && db.services.find((item) => item.service_id === activeOrder.service_id);
  const studio = service && db.studios.find((item) => item.studio_id === service.studio_id);
  const payment = activeOrder && db.payments.find((item) => item.order_id === activeOrder.order_id);
  const deliveries = activeOrder ? db.deliveries.filter((item) => item.order_id === activeOrder.order_id) : [];
  const revisions = activeOrder ? db.revisions.filter((item) => item.order_id === activeOrder.order_id) : [];
  const activeDesignInfo = activeOrder ? getClientDesignInfo(activeOrder.brief) : null;
  const activeReferenceInfo = activeOrder ? getDesignReferenceInfo(activeOrder.brief) : null;
  const activeDeliverable = activeOrder ? getOrderDeliverableInfo(activeOrder.brief) : null;
  const canProcess = role === 'DESIGNER' || role === 'ADMIN';
  const canDeliver = role === 'COURIER' || role === 'ADMIN';
  const isDigitalService = getServicePrintType(service) === 'NONE';
  const isPhysicalService = getServicePrintType(service) !== 'NONE';
  const orderOnCancellationHold = ['CANCEL_REQUESTED', 'CANCELLED'].includes(activeOrder?.status)
    || activeOrder?.cancel_status === 'PENDING_APPROVAL';
  const hasDesignOutput = Boolean(activeDeliverable?.fileUrl || activeDeliverable?.link);
  const canReviewDesign = role === 'CLIENT' && hasDesignOutput && !activeDesignInfo?.isPrintOnly
    && !activeOrder?.design_approved_at && !orderOnCancellationHold
    && ['PENDING', 'PROCESS', 'REVISION'].includes(activeOrder?.status);
  const showDeliverableSection = !activeDesignInfo?.isPrintOnly && (isDigitalService || isPhysicalService);

  useEffect(() => {
    setDeliverableFile(null);
    setDeliverableLink('');
    setDeliverableError('');
    setShowCancellationForm(false);
    setCancelReason('');
    setCancelConfirmed(false);
    setCancelError('');
  }, [activeOrder?.order_id]);

  const selectDeliverableFile = (file) => {
    setDeliverableError('');
    if (!file) {
      setDeliverableFile(null);
      return;
    }
    const extension = file.name.split('.').pop()?.toLowerCase();
    if (!['pdf', 'png', 'jpg', 'jpeg', 'cdr', 'ai', 'psd', 'zip'].includes(extension)) {
      setDeliverableFile(null);
      setDeliverableError('Format file harus PDF, PNG, JPG/JPEG, CDR, AI, PSD, atau ZIP.');
      return;
    }
    if (file.size > 100 * 1024 * 1024) {
      setDeliverableFile(null);
      setDeliverableError('Ukuran file hasil desain maksimal 100 MB.');
      return;
    }
    setDeliverableFile(file);
  };

  const saveDeliverable = async (event) => {
    event.preventDefault();
    setDeliverableError('');
    if (!deliverableFile && !deliverableLink.trim() && !activeDeliverable?.fileUrl && !activeDeliverable?.link) {
      setDeliverableError('Pilih file hasil desain atau masukkan tautan Google Drive.');
      return;
    }
    if (deliverableLink.trim()) {
      try {
        const url = new URL(deliverableLink.trim());
        if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error();
      } catch {
        setDeliverableError('Masukkan tautan lengkap yang diawali http:// atau https://.');
        return;
      }
    }
    setIsSavingDeliverable(true);
    try {
      const saved = await onSaveDeliverable(activeOrder.order_id, {
        file: deliverableFile,
        link: deliverableLink.trim(),
      });
      if (saved) {
        setDeliverableFile(null);
        setDeliverableLink('');
      } else {
        setDeliverableError('Hasil desain belum tersimpan. Periksa pesan koneksi API.');
      }
    } finally {
      setIsSavingDeliverable(false);
    }
  };

  const submitRevision = async (event) => {
    event.preventDefault();
    if (!revisionNote.trim()) return;
    const saved = await onAddRevision(activeOrder.order_id, revisionNote.trim());
    if (saved) setRevisionNote('');
  };

  const approveDesign = async () => {
    setIsApprovingDesign(true);
    try {
      await onApproveDesign(activeOrder.order_id);
    } finally {
      setIsApprovingDesign(false);
    }
  };

  const confirmPayment = async () => {
    setIsConfirmingPayment(true);
    try {
      await onConfirmPayment(payment.payment_id);
    } finally {
      setIsConfirmingPayment(false);
    }
  };

  const markPrintReady = async () => {
    setIsMarkingPrintReady(true);
    try {
      await onMarkPrintReady(activeOrder.order_id);
    } finally {
      setIsMarkingPrintReady(false);
    }
  };

  const requestOrderCancellation = async (event) => {
    event.preventDefault();
    if (!cancelReason.trim() || !cancelConfirmed) {
      setCancelError('Isi alasan dan konfirmasi bahwa pengajuan menunggu persetujuan Admin.');
      return;
    }
    const saved = await onRequestCancellation(activeOrder.order_id, cancelReason.trim());
    if (saved) {
      setShowCancellationForm(false);
      setCancelReason('');
      setCancelConfirmed(false);
      setCancelError('');
    } else {
      setCancelError('Pengajuan belum tersimpan. Periksa pesan koneksi API.');
    }
  };

  return (
    <div className="page-content">
      <div className="page-heading orders-heading"><div><div className="welcome-overline">{role === 'DESIGNER' ? 'RUANG KERJA DESIGNER' : 'RUANG KARYAMU, TERPANTAU'}</div><h1>{role === 'DESIGNER' ? <>Antrean <span>pengerjaan desain.</span></> : <>Pesanan <span>dan progresnya.</span></>}</h1><p>{role === 'DESIGNER' ? 'Tinjau brief, deadline, dan tindak lanjuti revisi dari klien.' : 'Pantau setiap langkah pesanan dan sampaikan revisi langsung ke partner.'}</p></div>{role === 'DESIGNER' ? <button className="primary-button" type="button" onClick={() => setShowPortfolioForm(true)}>Kelola Portofolio</button> : <div className="order-count"><strong>{visibleOrders.length}</strong><span>pesanan</span></div>}</div>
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
        {activeOrder && <section className={`order-detail-card ${orderOnCancellationHold ? 'order-cancellation-hold' : ''}`}>
          <div className="detail-topline"><span>DETAIL PESANAN <b>#{activeOrder.order_id}</b></span><button className="icon-button" aria-label="Opsi"><span className="more-dots">•••</span></button></div>
          <div className="detail-service"><span className="order-thumb thumb-detail">{service?.category === 'SABLON' ? '▤' : '✳'}</span><div><h2>{service?.service_name}</h2><p>{studio?.studio_name} <i>·</i> Dipesan {formatDate(activeOrder.created_at)}</p></div></div>
          <div className="progress-track"><div className="progress-step progress-complete"><span>✓</span><small>Dipesan</small></div><div className={`progress-step ${['PROCESS', 'REVISION', 'DONE'].includes(activeOrder.status) ? 'progress-complete' : ''}`}><span>2</span><small>Dikerjakan</small></div><div className={`progress-step ${activeOrder.status === 'DONE' ? 'progress-complete' : ''}`}><span>3</span><small>Selesai</small></div></div>
          <div className="detail-status-row"><span>Status pesanan</span><div>{(role === 'ADMIN' || role === 'DESIGNER' && ['PENDING', 'PROCESS', 'REVISION'].includes(activeOrder.status)) && ['PENDING', 'PROCESS', 'REVISION', 'DONE'].includes(activeOrder.status) && activeOrder.cancel_status !== 'PENDING_APPROVAL' ? <select aria-label="Status pesanan" className="inline-select" value={activeOrder.status} onChange={(event) => onUpdateOrder(activeOrder.order_id, event.target.value)}>{(role === 'ADMIN' ? ['PENDING', 'PROCESS', 'REVISION', 'DONE'] : ['PENDING', 'PROCESS', 'REVISION']).map((item) => <option key={item} value={item}>{humanizeEnum(item)}</option>)}</select> : <StatusBadge status={activeOrder.status} />}</div></div>
          {activeOrder.cancel_status && activeOrder.cancel_status !== 'NONE' && <div className="cancellation-status-panel">
            <StatusBadge status={activeOrder.cancel_status} />
            {activeOrder.cancel_status === 'PENDING_APPROVAL' && <p>Pengajuan pembatalan sedang menunggu keputusan Admin.</p>}
            {activeOrder.cancel_status === 'APPROVED' && <p>Pesanan telah dibatalkan oleh Admin.</p>}
            {activeOrder.cancel_status === 'REJECTED' && <p>Alasan pengajuan: {activeOrder.cancel_reason}{activeOrder.cancel_admin_note && <><br /><strong>Catatan Admin:</strong> {activeOrder.cancel_admin_note}</>}</p>}
            {activeOrder.cancel_status === 'APPROVED' && payment?.payment_status === 'PAID' && <p className="refund-follow-up">Pembayaran sudah diterima. Perlu tindak lanjut refund/penyesuaian oleh Admin.</p>}
          </div>}
          {role === 'CLIENT' && ['PENDING', 'PROCESS', 'REVISION'].includes(activeOrder.status)
            && activeOrder.cancel_status !== 'PENDING_APPROVAL' && <section className="cancellation-client-section">
              {!showCancellationForm
                ? <button className="outline-button cancellation-open-button" onClick={() => setShowCancellationForm(true)}>Ajukan Pembatalan</button>
                : <form className="cancellation-client-form" onSubmit={requestOrderCancellation}>
                  <strong>Ajukan pembatalan pesanan</strong>
                  <label className="form-label">Alasan pembatalan <span>*</span><textarea rows="3" maxLength="2000" value={cancelReason} onChange={(event) => setCancelReason(event.target.value)} placeholder="Contoh: salah ukuran banner atau berubah rencana." required /></label>
                  <label className="cancellation-confirm"><input type="checkbox" checked={cancelConfirmed} onChange={(event) => setCancelConfirmed(event.target.checked)} /><span>Saya memahami pesanan belum dibatalkan sampai Admin menyetujuinya.</span></label>
                  {cancelError && <p className="field-validation-error" role="alert">{cancelError}</p>}
                  <div className="cancellation-form-actions"><button type="button" className="outline-button" onClick={() => { setShowCancellationForm(false); setCancelError(''); }}>Kembali</button><button type="submit" className="primary-button" disabled={!cancelReason.trim() || !cancelConfirmed}>Kirim Pengajuan</button></div>
                </form>}
            </section>}
          <div className="detail-section"><div className="detail-section-title"><h3>Brief pesanan</h3><span>{getServicePrintType(service) !== 'NONE' ? getPrintQuantityLabel(getServicePrintType(service), activeOrder.quantity) : `${activeOrder.quantity} ${service?.category === 'SABLON' ? 'pcs' : 'item'}`}</span></div>{activeDesignInfo?.isPrintOnly && <span className="print-only-badge">SIAP CETAK (FILE CLIENT)</span>}<p className="brief-copy">{activeOrder.brief}</p>{(activeDesignInfo?.fileUrl || activeDesignInfo?.link) && <div className="client-design-links">{activeDesignInfo.isImage && <a href={activeDesignInfo.fileUrl} target="_blank" rel="noreferrer"><img src={activeDesignInfo.fileUrl} alt="Pratinjau file desain siap cetak" /></a>}{activeDesignInfo.fileUrl && <a href={activeDesignInfo.fileUrl} target="_blank" rel="noreferrer" download>Download file desain client</a>}{activeDesignInfo.link && <a href={activeDesignInfo.link} target="_blank" rel="noreferrer">Buka tautan desain client</a>}</div>}<div className="deadline-line"><Icon name="clock" size={14} /> Deadline <strong>{formatDate(activeOrder.deadline)}</strong></div></div>
          {activeReferenceInfo?.hasReferences && !activeDesignInfo?.isPrintOnly && <section className={`detail-section design-reference-detail ${role === 'DESIGNER' ? 'designer-reference-detail' : ''}`}>
            <div className="detail-section-title"><h3>File Referensi dari Client</h3><span>{activeReferenceInfo.files.length} file</span></div>
            {activeReferenceInfo.context && <p className="design-reference-context">{activeReferenceInfo.context}</p>}
            {activeReferenceInfo.files.length > 0 && <div className="design-reference-order-files">
              {activeReferenceInfo.files.map((file) => <article className="design-reference-order-file" key={file.url}>
                {file.isImage && <a className="design-reference-order-preview" href={file.url} target="_blank" rel="noreferrer"><img src={file.url} alt={`Pratinjau referensi ${file.name}`} /></a>}
                <strong title={file.name}>{file.name}</strong>
                <div><a href={file.url} target="_blank" rel="noreferrer">Buka</a><a href={file.url} download>Unduh</a></div>
              </article>)}
            </div>}
            {activeReferenceInfo.link && <a className="design-reference-external-link" href={activeReferenceInfo.link} target="_blank" rel="noreferrer">Buka link referensi eksternal</a>}
          </section>}
          {showDeliverableSection && <section className="detail-section digital-deliverable-section">
            <div className="detail-section-title"><h3>{isPhysicalService ? 'Preview hasil desain untuk dicetak' : 'Hasil desain digital'}</h3><span>{hasDesignOutput ? 'Sudah dikirim' : 'Menunggu file hasil'}</span></div>
            {activeDeliverable?.fileUrl || activeDeliverable?.link
              ? <div className="client-design-links">
                {activeDeliverable.isImage && <a href={activeDeliverable.fileUrl} target="_blank" rel="noreferrer"><img src={activeDeliverable.fileUrl} alt="Pratinjau hasil desain" /></a>}
                {activeDeliverable.fileUrl && <a href={activeDeliverable.fileUrl} target="_blank" rel="noreferrer" download>Lihat / unduh file hasil desain</a>}
                {activeDeliverable.link && <a href={activeDeliverable.link} target="_blank" rel="noreferrer">Buka tautan hasil desain</a>}
              </div>
              : role === 'CLIENT' && <p className="digital-deliverable-pending">Desainer akan mengirim file final atau tautan Google Drive di sini setelah selesai.</p>}
            {canProcess && !orderOnCancellationHold && !activeOrder.design_approved_at && <form className="digital-deliverable-form" onSubmit={saveDeliverable}>
              <label className="form-label">Unggah file final (maks. 100 MB)
                <input type="file" accept=".pdf,.png,.jpg,.jpeg,.cdr,.ai,.psd,.zip,application/pdf,image/png,image/jpeg,application/zip" onChange={(event) => selectDeliverableFile(event.target.files[0])} />
              </label>
              {deliverableFile && <small>{deliverableFile.name} · {(deliverableFile.size / 1024 / 1024).toFixed(2)} MB</small>}
              <label className="form-label">Atau tautan Google Drive
                <input type="url" maxLength="2048" value={deliverableLink} onChange={(event) => setDeliverableLink(event.target.value)} placeholder="https://drive.google.com/..." />
              </label>
              {deliverableError && <p className="field-validation-error" role="alert">{deliverableError}</p>}
              <button type="submit" className="outline-button" disabled={isSavingDeliverable || (!deliverableFile && !deliverableLink.trim())}>{isSavingDeliverable ? 'Menyimpan…' : 'Kirim hasil desain'}</button>
            </form>}
          </section>}
          {canReviewDesign && <section className="design-review-actions">
            <div><strong>Periksa hasil desain</strong><p>Setujui hasil ini atau kirim catatan yang perlu diperbaiki oleh Designer.</p></div>
            <form className="revision-form" onSubmit={submitRevision}>
              <textarea value={revisionNote} onChange={(event) => setRevisionNote(event.target.value)} placeholder="Tulis catatan revisi yang spesifik..." rows="2" />
              <div className="design-review-buttons">
                <button className="outline-button" type="submit" disabled={!revisionNote.trim()}>Ajukan Revisi</button>
                <button className="primary-button" type="button" onClick={approveDesign} disabled={isApprovingDesign}>{isApprovingDesign ? 'Menyimpan…' : 'ACC Desain'}</button>
              </div>
            </form>
          </section>}
          {role === 'DESIGNER' && isPhysicalService && activeOrder.design_approved_at
            && <section className="print-ready-panel">
              <div><strong>Desain telah di-ACC klien</strong><p>Silakan cetak pesanan di {studio?.studio_name || 'studio yang ditugaskan'}, lalu teruskan ke kurir.</p></div>
              {activeOrder.print_ready_at
                ? <StatusBadge status="DONE" />
                : <button className="primary-button" type="button" onClick={markPrintReady} disabled={isMarkingPrintReady || orderOnCancellationHold}>{isMarkingPrintReady ? 'Menyimpan…' : 'Tandai selesai cetak & lanjut ke kurir'}</button>}
            </section>}
          <div className="detail-section revision-section"><div className="detail-section-title"><h3>Catatan revisi</h3><span className="revision-count">{revisions.length}</span></div>
            {revisions.length ? <div className="revision-list">{revisions.map((revision) => <div className="revision-item" key={revision.revision_id}><span className="revision-avatar">N</span><div className="revision-copy"><div><strong>{role === 'CLIENT' ? 'Kamu' : currentUser.full_name}</strong><time>{formatDate(revision.requested_at, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</time></div><p>{revision.revision_note}</p><div className="revision-action"><StatusBadge status={revision.status} />{(canProcess || role === 'CLIENT') && <button onClick={() => onToggleRevision(revision.revision_id, revision.status === 'OPEN' ? 'DONE' : 'OPEN')}>{revision.status === 'OPEN' ? 'Tandai selesai' : 'Buka kembali'}</button>}</div></div></div>)}</div> : <p className="no-revisions">Belum ada catatan revisi untuk pesanan ini.</p>}
            {role === 'CLIENT' && !hasDesignOutput && <p className="no-revisions">Opsi revisi akan tersedia setelah Designer mengirimkan hasil desain.</p>}
          </div>
          <div className="detail-section payment-detail"><div className="detail-section-title"><h3>Pembayaran</h3>{payment && (role === 'ADMIN' ? <select className="inline-select" value={payment.payment_status} onChange={(event) => onUpdatePayment(payment.payment_id, event.target.value)}>{['PENDING', 'PAID', 'FAILED'].map((item) => <option key={item}>{item}</option>)}</select> : <StatusBadge status={payment?.payment_status || 'PENDING'} />)}</div><p>{payment ? `${humanizeEnum(payment.method)} · ${formatRupiah(payment.amount)}` : 'Belum ada pembayaran'}</p>
            {payment?.method === 'COD' && payment.payment_status === 'PENDING' && <p className="cod-payment-note">Bayar di tempat saat barang cetak diterima.</p>}
            {role === 'CLIENT' && payment?.method !== 'COD' && payment?.payment_status === 'PENDING'
              && (activeOrder.design_approved_at || activeDesignInfo?.isPrintOnly)
              && <button className="primary-button payment-continue-button" type="button" onClick={confirmPayment} disabled={isConfirmingPayment}>{isConfirmingPayment ? 'Memproses…' : 'Lanjut Pembayaran'}</button>}
          </div>
          {deliveries.map((delivery) => {
            const deliveryQuote = studio && delivery.location
              ? calculateDeliveryQuote(studio.location, delivery.location, studio.service_area)
              : null;
            return <div className="detail-section delivery-detail" key={delivery.delivery_id}><div className="detail-section-title"><h3>Antar-jemput · {humanizeEnum(delivery.delivery_type)}</h3>{canDeliver ? <select className="inline-select" value={delivery.status} onChange={(event) => onUpdateDelivery(delivery.delivery_id, event.target.value)}>{['PENDING', 'ON_THE_WAY', 'DONE'].map((item) => <option key={item} value={item}>{humanizeEnum(item)}</option>)}</select> : <StatusBadge status={delivery.status} />}</div><p><Icon name="pin" size={14} /> {delivery.location.lat.toFixed(4)}, {delivery.location.lng.toFixed(4)} <span>·</span> {formatDate(delivery.scheduled_at)} <b>{formatRupiah(delivery.fee)}</b></p>{deliveryQuote && <p className="delivery-zone-summary"><strong>{deliveryQuote.zone_label}</strong> · {deliveryQuote.distance_km.toFixed(2)} km dari studio</p>}</div>;
          })}
        </section>}
      </div>
      {showPortfolioForm && <DesignerPortfolioModal
        designer={currentUser}
        portfolios={(db.portfolios || []).filter((portfolio) => String(portfolio.designer_id) === String(currentUser.user_id))}
        onClose={() => setShowPortfolioForm(false)}
        onSave={onSavePortfolio}
        onDelete={onDeletePortfolio}
      />}
    </div>
  );
}
