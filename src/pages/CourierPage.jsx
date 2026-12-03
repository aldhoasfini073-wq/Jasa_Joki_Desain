import { useEffect, useMemo } from 'react';
import L from 'leaflet';
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import Icon from '../components/Icon.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { formatDate, formatRupiah, humanizeEnum } from '../utils/format.js';
import { getPrintQuantityLabel, getServicePrintType } from '../utils/printPricing.js';
import { getDeliveryDetails } from '../utils/deliveryDetails.js';
import { toWhatsAppUrl } from '../utils/phone.js';
import { calculateDeliveryQuote, normalizeMapLocation, pangkalpinangLocation } from '../utils/geo.js';
import 'leaflet/dist/leaflet.css';

const taskIcon = L.divIcon({
  className: 'courier-map-pin',
  html: '<span>↗</span>',
  iconSize: [27, 30],
  iconAnchor: [13, 27],
});

const studioIcon = L.divIcon({
  className: 'courier-studio-pin',
  html: '<span>✳</span>',
  iconSize: [27, 30],
  iconAnchor: [13, 27],
});

function FitCourierBounds({ tasks, studios }) {
  const map = useMap();
  useEffect(() => {
    const points = [
      ...tasks.map((task) => task.location),
      ...studios.map((studio) => studio.location),
    ].filter(Boolean);
    if (points.length > 1) {
      map.fitBounds(points.map((point) => [point.lat, point.lng]), { padding: [28, 28], maxZoom: 13 });
    } else if (points.length === 1) {
      map.setView([points[0].lat, points[0].lng], 13);
    } else {
      map.setView([pangkalpinangLocation.lat, pangkalpinangLocation.lng], 12);
    }
  }, [map, tasks, studios]);
  return null;
}

export default function CourierPage({ db, currentUser, search = '', workspaceFilter = 'ALL', onWorkspaceFilterChange = () => {}, onClaim, onUpdateDelivery }) {
  const filter = workspaceFilter;
  const query = search.trim().toLocaleLowerCase('id-ID');
  const cancelledOrderIds = new Set(db.orders
    .filter((order) => ['CANCEL_REQUESTED', 'CANCELLED'].includes(order.status))
    .map((order) => order.order_id));
  const tasks = useMemo(() => db.deliveries
    .map((delivery) => ({
      ...delivery,
      location: normalizeMapLocation(delivery.location),
      order: db.orders.find((order) => order.order_id === delivery.order_id),
    }))
    .filter((delivery) => delivery.order)
    .filter((delivery) => delivery.courier_id === currentUser.user_id || delivery.courier_id === null)
    .filter((delivery) => {
      if (filter.startsWith('TYPE:')) return delivery.delivery_type === filter.slice(5);
      return filter === 'ALL' || delivery.status === filter;
    })
    .filter((delivery) => {
      if (!query) return true;
      const service = db.services.find((item) => item.service_id === delivery.order.service_id);
      const client = db.users.find((item) => item.user_id === delivery.order.client_id);
      const contact = getDeliveryDetails(delivery.order.brief, client?.phone_number);
      return [
        delivery.order_id,
        delivery.delivery_type,
        delivery.status,
        delivery.order.status,
        delivery.order.brief,
        service?.service_name,
        service?.category,
        client?.full_name,
        client?.phone_number,
        contact.address,
      ].some((value) => String(value || '').toLocaleLowerCase('id-ID').includes(query));
    }), [db, currentUser.user_id, filter, query]);
  const activeCount = db.deliveries.filter((delivery) => delivery.courier_id === currentUser.user_id
    && !['DONE', 'CANCELLED'].includes(delivery.status) && !cancelledOrderIds.has(delivery.order_id)).length;
  const availableCount = db.deliveries.filter((delivery) => delivery.courier_id === null
    && delivery.status === 'PENDING' && !cancelledOrderIds.has(delivery.order_id)).length;
  const center = normalizeMapLocation(tasks[0]?.location || currentUser.location);
  const mapStudios = useMemo(() => {
    const studioIds = new Set(tasks.map((task) => (
      db.services.find((service) => service.service_id === task.order.service_id)?.studio_id
    )).filter(Boolean));
    return db.studios.filter((studio) => studioIds.has(studio.studio_id))
      .map((studio) => ({ ...studio, location: normalizeMapLocation(studio.location) }));
  }, [db.services, db.studios, tasks]);

  const nextStatus = (status) => status === 'PENDING' ? 'ON_THE_WAY' : 'DONE';

  return (
    <div className="page-content">
      <div className="page-heading role-page-heading">
        <div><div className="welcome-overline">RUANG KERJA KURIR</div><h1>Tugas antar-jemput <span>hari ini.</span></h1><p>Ambil tugas yang tersedia, lihat lokasi, lalu perbarui status perjalanan.</p></div>
        <div className="order-count"><strong>{activeCount}</strong><span>tugas aktifmu</span></div>
      </div>
      <div className="courier-stats">
        <div className="courier-stat"><span className="stat-icon stat-mint"><Icon name="pin" /></span><span><strong>{db.deliveries.filter((item) => item.courier_id === currentUser.user_id).length}</strong><small>Semua tugas</small></span></div>
        <div className="courier-stat"><span className="stat-icon stat-blue"><Icon name="arrow" /></span><span><strong>{db.deliveries.filter((item) => item.courier_id === currentUser.user_id && item.status === 'ON_THE_WAY').length}</strong><small>Sedang di jalan</small></span></div>
        <div className="courier-stat"><span className="stat-icon stat-peach"><Icon name="clock" /></span><span><strong>{availableCount}</strong><small>Tugas tersedia</small></span></div>
      </div>

      <section className="courier-map-card">
        <div className="nearby-heading"><div><div className="section-eyebrow"><Icon name="pin" size={13} /> PETA TUGAS</div><h2>Lokasi antar-jemput</h2></div><span className="courier-map-label"><i /> {tasks.length} titik</span></div>
        <div className="courier-map">
          <MapContainer center={[center.lat, center.lng]} zoom={12} scrollWheelZoom={false}>
            <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
            {mapStudios.map((studio) => <Marker key={studio.studio_id} position={[studio.location.lat, studio.location.lng]} icon={studioIcon}>
              <Popup>{studio.studio_name}<br /><a href={`https://www.google.com/maps?q=${studio.location.lat},${studio.location.lng}`} target="_blank" rel="noreferrer">Buka studio di Google Maps</a></Popup>
            </Marker>)}
            {tasks.filter((task) => task.location).map((task) => <Marker key={task.delivery_id} position={[task.location.lat, task.location.lng]} icon={taskIcon}>
              <Popup>#{task.order_id} · {humanizeEnum(task.delivery_type)}<br />{task.order.brief}<br /><a href={`https://www.google.com/maps?q=${task.location.lat},${task.location.lng}`} target="_blank" rel="noreferrer">Buka di Google Maps</a></Popup>
            </Marker>)}
            <FitCourierBounds tasks={tasks} studios={mapStudios} />
          </MapContainer>
        </div>
        <div className="courier-map-caption"><span><i className="online-dot" /> Lokasi dari `deliveries.location`</span><span>Jangan mulai ANTAR sebelum order berstatus DONE.</span></div>
      </section>

      <section className="courier-tasks-card">
        <div className="list-card-heading">
          <div><h2>Daftar tugas</h2><span>Tugas yang ditetapkan kepadamu dan yang belum diambil</span></div>
          <div className="courier-filters">
            {['ALL', 'PENDING', 'ON_THE_WAY', 'DONE', 'TYPE:ANTAR', 'TYPE:JEMPUT'].map((value) => {
              const label = value === 'ALL' ? 'Semua' : value === 'TYPE:ANTAR' ? 'Antar' : value === 'TYPE:JEMPUT' ? 'Jemput' : humanizeEnum(value);
              return <button key={value} className={filter === value ? 'courier-filter-active' : ''} onClick={() => onWorkspaceFilterChange(value)}>{label}</button>;
            })}
          </div>
        </div>
        {tasks.length ? <div className="courier-task-list">{tasks.map((task) => {
          const service = db.services.find((item) => item.service_id === task.order.service_id);
          const studio = db.studios.find((item) => item.studio_id === service?.studio_id);
          const deliveryQuote = studio && task.location
            ? calculateDeliveryQuote(studio.location, task.location, studio.service_area)
            : null;
          const client = db.users.find((item) => item.user_id === task.order.client_id);
          const contact = getDeliveryDetails(task.order.brief, client?.phone_number);
          const whatsAppUrl = toWhatsAppUrl(contact.phoneNumber);
          const printType = getServicePrintType(service);
          const itemSummary = printType !== 'NONE'
            ? getPrintQuantityLabel(printType, task.order.quantity)
            : `${task.order.quantity} item`;
          const assigned = task.courier_id === currentUser.user_id;
          const cancelled = ['CANCEL_REQUESTED', 'CANCELLED'].includes(task.order.status) || task.status === 'CANCELLED';
          const blockedAntar = task.delivery_type === 'ANTAR' && task.order.status !== 'DONE';
          const canStart = task.status === 'PENDING' && !blockedAntar && !cancelled;
          return (
            <article className="courier-task" key={task.delivery_id}>
              <div className={`courier-task-icon ${task.delivery_type === 'JEMPUT' ? 'task-pickup' : 'task-dropoff'}`}><Icon name="pin" size={19} /></div>
              <div className="courier-task-main">
                <div className="courier-task-title"><strong>{humanizeEnum(task.delivery_type)} · Pesanan #{task.order_id}</strong><span className="courier-task-statuses"><StatusBadge status={task.order.status} /><StatusBadge status={task.status} /></span></div>
                <p><strong>{service?.service_name} · {itemSummary}</strong><br />{task.order.brief}</p>
                {(contact.address || whatsAppUrl) && <div className="courier-contact-details">{contact.address && <span>{contact.address}</span>}{whatsAppUrl && <a className="courier-contact-link" href={whatsAppUrl} target="_blank" rel="noreferrer">Hubungi via WhatsApp</a>}</div>}
                <div className="courier-task-meta"><span><Icon name="clock" size={13} /> {formatDate(task.scheduled_at, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span><b>{formatRupiah(task.fee)}</b></div>
                {deliveryQuote && <div className="courier-delivery-quote"><strong>{deliveryQuote.zone_label}</strong><span>{deliveryQuote.distance_km.toFixed(2)} km dari studio · Ongkir {formatRupiah(task.fee)}</span></div>}
                <div className="courier-route"><span><i className="route-point route-origin" />{task.delivery_type === 'ANTAR' ? studio?.studio_name : 'Titik jemput klien'}</span><Icon name="arrow" size={13} /><span><i className="route-point route-destination" />{task.delivery_type === 'ANTAR' ? 'Titik antar klien' : studio?.studio_name}</span></div>
                {task.location && <a className="courier-map-link" href={`https://www.google.com/maps?q=${task.location.lat},${task.location.lng}`} target="_blank" rel="noreferrer"><Icon name="pin" size={13} /> Buka di Google Maps</a>}
                {cancelled && <div className="route-blocked">Pengiriman dihentikan karena pembatalan pesanan sedang diproses atau sudah disetujui.</div>}
                {!cancelled && blockedAntar && <div className="route-blocked">Menunggu hasil desain: order harus DONE sebelum pengantaran dimulai.</div>}
              </div>
              <div className="courier-task-actions">
                {cancelled ? <StatusBadge status="CANCELLED" />
                  : assigned ? <button className="primary-button" disabled={task.status === 'DONE' || (!canStart && task.status === 'PENDING')} onClick={() => onUpdateDelivery(task.delivery_id, nextStatus(task.status))}>{task.status === 'PENDING' ? 'Mulai perjalanan' : task.status === 'ON_THE_WAY' ? 'Tandai selesai' : 'Selesai'}</button>
                    : <button className="outline-button" onClick={() => onClaim(task.delivery_id, currentUser.user_id)}>Ambil tugas</button>}
                {!cancelled && <small>{assigned ? currentUser.full_name : 'Tugas terbuka'}</small>}
              </div>
            </article>
          );
        })}</div> : <div className="empty-state compact-empty"><span>✓</span><h3>Tidak ada tugas di filter ini</h3><p>Tugas pengiriman baru akan muncul di sini.</p></div>}
      </section>
    </div>
  );
}
