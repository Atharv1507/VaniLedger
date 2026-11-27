/**
 * Line items that share a group_id form one order. These helpers fold item rows into orders
 * for the dashboard, the customer profile and the order editor.
 */
export function groupOrders(rows, today = null) {
  const map = new Map();
  for (const r of rows) {
    const key = r.group_id || r.id;
    if (!map.has(key)) {
      map.set(key, {
        group_id: key, customer_id: r.customer_id, customer_name: r.customer_name, phone_key: r.phone_key,
        display_phone: r.display_phone, source: r.source, created_at: r.created_at, delivery_date: r.delivery_date, items: [],
      });
    }
    const g = map.get(key);
    g.items.push({ id: r.id, product_id: r.product_id, product_name: r.product_name, sku: r.sku, qty: r.qty, unit: r.unit, status: r.status, unit_price: r.unit_price });
    if (r.delivery_date && (!g.delivery_date || r.delivery_date < g.delivery_date)) g.delivery_date = r.delivery_date;
    if (r.created_at < g.created_at) g.created_at = r.created_at;
  }
  return [...map.values()].map((g) => {
    const statuses = new Set(g.items.map((i) => i.status));
    const status = statuses.has('pending') ? 'pending' : statuses.has('dispatched') ? 'dispatched' : 'cancelled';
    const extra = today ? {
      overdue: Boolean(g.delivery_date && g.delivery_date < today),
      unscheduled: !g.delivery_date,
      daysLate: g.delivery_date && g.delivery_date < today ? Math.round((new Date(`${today}T12:00:00Z`) - new Date(`${g.delivery_date}T12:00:00Z`)) / 86400000) : 0,
    } : {};
    g.items.sort((a, b) => a.id - b.id);
    return { ...g, id: g.group_id, status, ...extra };
  });
}

export const itemsLabel = (items) => items.map((i) => `${i.qty ?? ''} ${i.unit || ''} ${i.product_name || ''}`.replace(/\s+/g, ' ').trim()).join(', ');
