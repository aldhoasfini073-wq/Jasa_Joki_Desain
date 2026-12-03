import Icon from './Icon.jsx';
import { useEffect, useState } from 'react';
import { formatRupiah, humanizeEnum } from '../utils/format.js';
import { getPrintStartingPrice, getServicePrintType } from '../utils/printPricing.js';

const categoryColors = { LOGO: 'peach', POSTER: 'lilac', UI_UX: 'blue', SOSMED: 'pink', SABLON: 'green' };

export default function ServiceCard({ service, studio, designer, onOrder, canOrder }) {
  const className = categoryColors[service.category] || 'green';
  const printType = getServicePrintType(service);
  const [imageFailed, setImageFailed] = useState(false);
  useEffect(() => setImageFailed(false), [service.image_url]);
  return (
    <article className="service-card">
      <div className={`service-visual visual-${className}`}>
        <span className="service-category">{humanizeEnum(service.category)}</span>
        {service.image_url && !imageFailed
          ? <img className="service-image" src={service.image_url} alt={`Contoh ${service.service_name}`} onError={() => setImageFailed(true)} />
          : <div className="visual-art" aria-hidden="true">
          {service.category === 'SABLON' ? <div className="shirt-art"><span>RK</span></div>
            : service.category === 'UI_UX' ? <div className="phone-art"><span /><i /><i /><i /></div>
              : service.category === 'SOSMED' ? <div className="social-art"><span>✳</span><i /><b>01</b></div>
                : service.category === 'POSTER' ? <div className="poster-art"><span>IDE<br />JADI<br />NYATA</span><i /></div>
                  : <div className="logo-art"><span>k.</span><i /></div>}
          </div>}
      </div>
      <div className="service-info">
        <div className="service-studio"><span className="studio-mini-mark">✳</span><strong>{designer?.full_name || 'Desainer Ruang Karya'}</strong><span>·</span>{studio?.studio_name || 'Studio Lokal'}</div>
        <h3>{service.service_name}</h3>
        {service.description && <p className="service-description">{service.description}</p>}
        <div className="service-meta"><span><Icon name="clock" size={14} /> {service.estimated_days} hari</span><span>Min. {service.min_quantity || 1}</span></div>
        {printType !== 'NONE' && <div className="service-print-modes">Desain + cetak <span>·</span> cetak saja</div>}
        <div className="service-bottom"><strong>{printType !== 'NONE' ? 'Cetak saja mulai ' : 'Mulai '}{formatRupiah(getPrintStartingPrice(service))}{printType === 'POSTER' ? ' / lembar' : printType === 'BANNER' ? ' / m²' : printType === 'SABLON' ? ' / kaos' : ''}</strong><button disabled={!canOrder} onClick={() => onOrder(service)}>{canOrder ? <>Pesan Sekarang <Icon name="arrow" size={15} /></> : 'Klien saja'}</button></div>
      </div>
    </article>
  );
}
