import Order from '../models/Order.js';
import Payment from '../models/Payment.js';
import FollowUp from '../models/FollowUp.js';
import TimelineEvent from '../models/TimelineEvent.js';
import Settings from '../models/Settings.js';
import Customer from '../models/Customer.js';
import Decision from '../models/Decision.js';
import { todayISO, addDays, daysBetween } from '../utils/date.js';
import { groupOrders } from '../services/orderGroups.js';

/** Everything that happened, across all customers, newest first. */
export function getActivity(req, res) {
  const limit = Math.min(300, Math.max(10, Number(req.query.limit) || 120));
  res.json({ events: TimelineEvent.recent(limit) });
}

/** Home screen: today's dispatches, follow-ups due, and money to collect. */
export function getDashboard(req, res) {
  const today = todayISO();
  const soon = addDays(today, 3);
  // One card per order (an order can hold several line items).
  const dispatch = groupOrders(Order.dispatchQueue(today), today)
    .map((g) => ({ ...g, items: g.items.filter((i) => i.status === 'pending') }))
    .sort((a, b) => (a.unscheduled - b.unscheduled) || String(a.delivery_date).localeCompare(String(b.delivery_date)));
  const followups = FollowUp.dueQueue(today).map((f) => ({ ...f, overdue: Boolean(f.due_date && f.due_date < today) }));
  const payments = Payment.pendingQueue().map((p) => ({
    ...p, overdue: Boolean(p.due_date && p.due_date < today), dueToday: p.due_date === today,
    dueSoon: Boolean(p.due_date && p.due_date > today && p.due_date <= soon),
    daysLate: p.due_date && p.due_date < today ? daysBetween(p.due_date, today) : 0,
  }));
  const actionable = payments.filter((p) => p.overdue || p.dueToday || p.dueSoon);
  res.json({
    today,
    merchant: { name: Settings.get('merchantName'), city: Settings.get('merchantCity') },
    totals: {
      toCollect: payments.reduce((s, p) => s + p.amount, 0),
      overdueAmount: payments.filter((p) => p.overdue).reduce((s, p) => s + p.amount, 0),
      dispatchCount: dispatch.length,
      followupCount: followups.length,
      customers: Customer.all().length,
      decisions: Decision.pendingCount(),
    },
    dispatch,
    followups,
    payments: actionable,
    laterPayments: payments.filter((p) => !actionable.includes(p)),
    upcoming: groupOrders(Order.upcoming(today, 12)).slice(0, 5),
    recent: TimelineEvent.recent(6),
  });
}
