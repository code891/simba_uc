import { CircleUserRound, Clock3, RefreshCw, ShieldCheck } from 'lucide-react';
import {
  useGetUcProfile,
  useListUcOrders,
  type UcOrder,
} from '@workspace/api-client-react';

const rubles = (value: number) =>
  new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(value) + ' ₽';

const dateLabel = (iso: string) =>
  new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    .format(new Date(iso));

function OrderItem({ order }: { order: UcOrder }) {
  const paid = order.status === 'paid';
  return (
    <article className="order-row" data-testid={`row-order-${order.id}`}>
      <div>
        <div className="order-id">Order · {order.id}</div>
        <div className="order-amount">{order.ucAmount.toLocaleString('ru-RU')} UC</div>
      </div>
      <div>
        <div className="order-detail">Player ID</div>
        <div className="order-amount" style={{ fontSize: 12 }}>{order.playerId}</div>
      </div>
      <div>
        <div className="order-detail">{dateLabel(order.createdAt)}</div>
        <div className="order-amount" style={{ fontSize: 12 }}>{rubles(order.priceRub)}</div>
      </div>
      <span className={`status-pill ${paid ? 'paid' : 'pending'}`} data-testid={`status-order-${order.id}`}>
        {paid ? <ShieldCheck size={13} aria-hidden="true" /> : <Clock3 size={13} aria-hidden="true" />}
        {paid ? 'Paid' : 'Pending'}
      </span>
    </article>
  );
}

export default function ProfilePage() {
  const profileQuery = useGetUcProfile();
  const ordersQuery = useListUcOrders();

  if (profileQuery.isLoading) {
    return (
      <main className="content">
        <div className="page-title"><div><span className="eyebrow">Your corner</span><h1>Profile & orders</h1></div></div>
        <div className="skeleton" style={{ height: 100, borderRadius: 24, marginBottom: 18 }} />
        <div className="stat-grid">{[0, 1, 2].map((item) => <div className="stat-card" key={item}><div className="skeleton" style={{ height: 11, width: '45%' }} /><div className="skeleton" style={{ height: 24, width: '70%', marginTop: 13 }} /></div>)}</div>
      </main>
    );
  }

  if (profileQuery.isError || !profileQuery.data) {
    return (
      <main className="content">
        <div className="page-title"><div><span className="eyebrow">Your corner</span><h1>Profile & orders</h1></div></div>
        <div className="state-card" role="alert">
          <strong>Your profile could not be loaded.</strong>
          <p>Try again in a moment. Your account details are never kept in this browser.</p>
          <button type="button" className="small-button" onClick={() => void profileQuery.refetch()} data-testid="button-retry-profile">
            <RefreshCw size={14} /> Try again
          </button>
        </div>
      </main>
    );
  }

  const profile = profileQuery.data;
  const orders = [...(ordersQuery.data ?? [])].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const initial = profile.displayName.trim().charAt(0).toLocaleUpperCase() || '?';

  return (
    <main className="content">
      <div className="page-title">
        <div><span className="eyebrow">Your corner</span><h1>Profile & orders</h1><p>A clear record of every UC order, paid or still in progress.</p></div>
      </div>
      <section className="profile-banner" aria-label="Telegram profile">
        <div className="profile-initial" aria-hidden="true">{initial}</div>
        <div>
          <span className="eyebrow">Telegram account</span>
          <h2 data-testid="text-display-name">{profile.displayName}</h2>
          <p data-testid="text-username">{profile.username ? `@${profile.username}` : 'Telegram profile'}</p>
        </div>
        <CircleUserRound size={21} style={{ marginLeft: 'auto', color: 'hsl(var(--primary))' }} aria-hidden="true" />
      </section>
      <section className="stat-grid" aria-label="Your shop totals">
        <article className="stat-card">
          <div className="stat-caption">Paid UC</div>
          <div className="stat-value" data-testid="text-total-uc">{profile.totalUc.toLocaleString('ru-RU')}</div>
        </article>
        <article className="stat-card">
          <div className="stat-caption">Total spent</div>
          <div className="stat-value" data-testid="text-total-spent">{rubles(profile.totalSpentRub)}</div>
        </article>
        <article className="stat-card">
          <div className="stat-caption">Paid orders</div>
          <div className="stat-value" data-testid="text-paid-count">{profile.paidOrderCount.toLocaleString('ru-RU')}</div>
        </article>
      </section>
      <div className="section-heading">
        <div><span className="eyebrow">Your history</span><h2>Orders</h2><p>Pending orders remain visible until the seller confirms payment.</p></div>
        <span className="section-kicker">{ordersQuery.data?.length ?? 0} TOTAL</span>
      </div>
      {ordersQuery.isLoading ? (
        <div className="history-list" aria-label="Loading orders">
          {[0, 1].map((item) => <div className="state-card" key={item}><div className="skeleton" style={{ height: 28 }} /></div>)}
        </div>
      ) : ordersQuery.isError ? (
        <div className="state-card" role="alert">
          <strong>Order history is temporarily unavailable.</strong>
          <p>Your profile totals are still available above.</p>
          <button type="button" className="small-button" onClick={() => void ordersQuery.refetch()} data-testid="button-retry-orders">
            <RefreshCw size={14} /> Reload history
          </button>
        </div>
      ) : orders.length === 0 ? (
        <div className="state-card" data-testid="state-empty-orders">
          <strong>Your order history starts here.</strong>
          <p>Choose a UC package in the shop and it will appear here as soon as it is placed.</p>
        </div>
      ) : (
        <div className="history-list">
          {orders.map((order) => <OrderItem key={order.id} order={order} />)}
        </div>
      )}
      <footer className="page-footer">
        <span>Your account details come from Telegram securely.</span>
        <span>Only confirmed payments count toward totals.</span>
      </footer>
    </main>
  );
}
