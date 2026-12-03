import { HttpError } from './http.js';

export const ENUMS = Object.freeze({
  role: ['CLIENT', 'DESIGNER', 'COURIER', 'ADMIN'],
  category: ['LOGO', 'POSTER', 'UI_UX', 'SOSMED', 'SABLON'],
  orderStatus: ['PENDING', 'PROCESS', 'REVISION', 'DONE', 'CANCEL_REQUESTED', 'CANCELLED'],
  cancellationStatus: ['NONE', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED'],
  revisionStatus: ['OPEN', 'DONE'],
  paymentMethod: ['TRANSFER', 'EWALLET', 'QRIS', 'COD'],
  paymentStatus: ['PENDING', 'PAID', 'FAILED'],
  deliveryType: ['JEMPUT', 'ANTAR'],
  deliveryStatus: ['PENDING', 'ON_THE_WAY', 'DONE', 'CANCELLED'],
});

export function assertEnum(value, allowed, fieldName) {
  if (!allowed.includes(value)) {
    throw new HttpError(400, `Nilai ${fieldName} tidak valid.`);
  }
  return value;
}
