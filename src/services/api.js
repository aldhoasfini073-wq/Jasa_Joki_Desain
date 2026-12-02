async function request(path, options = {}) {
  const headers = { ...options.headers };
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  if (options.body && !isFormData) headers['Content-Type'] = 'application/json';

  const response = await fetch(`/api${path}`, { ...options, headers });
  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  if (!response.ok) {
    throw new Error(payload?.error || `Permintaan gagal (${response.status}).`);
  }
  return payload;
}

const json = (value) => JSON.stringify(value);

function orderFormData(data) {
  const formData = new FormData();
  for (const [key, value] of Object.entries(data)) {
    if (value === undefined || value === null || key === 'design_file' && !value) continue;
    if (key === 'design_file') {
      formData.append(key, value);
    } else if (['delivery', 'print_spec'].includes(key) && typeof value === 'object') {
      formData.append(key, JSON.stringify(value));
    } else {
      formData.append(key, String(value));
    }
  }
  return formData;
}

export const api = {
  getDatabase: () => request('/bootstrap'),
  login: (phone_number) => request('/auth/login', { method: 'POST', body: json({ phone_number }) }),
  updateUserLocation: (userId, location) => request(`/users/${userId}/location`, { method: 'PATCH', body: json({ location }) }),
  createOrder: (data) => request('/orders', { method: 'POST', body: orderFormData(data) }),
  addRevision: (orderId, revision_note) => request(`/orders/${orderId}/revisions`, { method: 'POST', body: json({ revision_note }) }),
  updateOrder: (orderId, status) => request(`/orders/${orderId}/status`, { method: 'PATCH', body: json({ status }) }),
  updateRevision: (revisionId, status) => request(`/revisions/${revisionId}/status`, { method: 'PATCH', body: json({ status }) }),
  updatePayment: (paymentId, payment_status) => request(`/payments/${paymentId}/status`, { method: 'PATCH', body: json({ payment_status }) }),
  updateDelivery: (deliveryId, status) => request(`/deliveries/${deliveryId}/status`, { method: 'PATCH', body: json({ status }) }),
  assignDelivery: (deliveryId, courierId) => request(`/deliveries/${deliveryId}/assignment`, { method: 'PATCH', body: json({ courier_id: courierId }) }),
  getServices: (includeInactive = false) => request(`/services${includeInactive ? '?include_inactive=true' : ''}`),
  createService: (data) => request('/services', { method: 'POST', body: data }),
  replaceService: (serviceId, data) => request(`/services/${serviceId}`, { method: 'PUT', body: data }),
  setServiceActive: (serviceId, is_active) => request(`/services/${serviceId}/status`, { method: 'PATCH', body: json({ is_active: Number(is_active) }) }),
  deleteService: (serviceId) => request(`/services/${serviceId}`, { method: 'DELETE' }),
};
