import { CircleUserRound, Clock3, RefreshCw, ShieldCheck } from 'lucide-react';
import {
  getGetUcProfileQueryKey,
  getListUcOrdersQueryKey,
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
        <div className="order-id">Заказ · {order.id}</div>
        <div className="order-amount">{order.ucAmount.toLocaleString('ru-RU')} UC</div>
      </div>
      <div>
        <div className="order-detail">Игровой ID</div>
        <div className="order-amount" style={{ fontSize: 12 }}>{order.playerId}</div>
      </div>
      <div>
        <div className="order-detail">{dateLabel(order.createdAt)}</div>
        <div className="order-amount" style={{ fontSize: 12 }}>{rubles(order.priceRub)}</div>
      </div>
      <span className={`status-pill ${paid ? 'paid' : 'pending'}`} data-testid={`status-order-${order.id}`}>
        {paid ? <ShieldCheck size={13} aria-hidden="true" /> : <Clock3 size={13} aria-hidden="true" />}
        {paid ? 'Оплачен' : 'Ожидает оплаты'}
      </span>
    </article>
  );
}

export default function ProfilePage({ previewMode = false }: { previewMode?: boolean }) {
  const profileQuery = useGetUcProfile({
    query: { enabled: !previewMode, queryKey: getGetUcProfileQueryKey() },
  });
  const ordersQuery = useListUcOrders({
    query: { enabled: !previewMode, queryKey: getListUcOrdersQueryKey() },
  });

  if (previewMode) {
    return (
      <main className="content">
        <div className="page-title">
          <div><span className="eyebrow">Личный кабинет</span><h1>Профиль и заказы</h1><p>Профиль Telegram и история появятся после запуска Mini App из Telegram.</p></div>
        </div>
        <div className="state-card">
          <strong>В предпросмотре нет данных Telegram.</strong>
          <p>В каталоге можно проверить выбор пакета и форму заказа. Демо-заказы здесь не сохраняются и не отправляются менеджеру.</p>
        </div>
      </main>
    );
  }

  if (profileQuery.isLoading) {
    return (
      <main className="content">
        <div className="page-title"><div><span className="eyebrow">Личный кабинет</span><h1>Профиль и заказы</h1></div></div>
        <div className="skeleton" style={{ height: 100, borderRadius: 24, marginBottom: 18 }} />
        <div className="stat-grid">{[0, 1, 2].map((item) => <div className="stat-card" key={item}><div className="skeleton" style={{ height: 11, width: '45%' }} /><div className="skeleton" style={{ height: 24, width: '70%', marginTop: 13 }} /></div>)}</div>
      </main>
    );
  }

  if (profileQuery.isError || !profileQuery.data) {
    return (
      <main className="content">
        <div className="page-title"><div><span className="eyebrow">Личный кабинет</span><h1>Профиль и заказы</h1></div></div>
        <div className="state-card" role="alert">
            <strong>Не удалось загрузить профиль.</strong>
            <p>Попробуйте ещё раз. Данные Telegram не сохраняются в браузере.</p>
          <button type="button" className="small-button" onClick={() => void profileQuery.refetch()} data-testid="button-retry-profile">
            <RefreshCw size={14} /> Повторить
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
        <div><span className="eyebrow">Личный кабинет</span><h1>Профиль и заказы</h1><p>История заказов и подтверждённых оплат.</p></div>
      </div>
      <section className="profile-banner" aria-label="Профиль Telegram">
        <div className="profile-initial" aria-hidden="true">{initial}</div>
        <div>
          <span className="eyebrow">Аккаунт Telegram</span>
          <h2 data-testid="text-display-name">{profile.displayName}</h2>
          <p data-testid="text-username">{profile.username ? `@${profile.username}` : 'Профиль Telegram'}</p>
        </div>
        <CircleUserRound size={21} style={{ marginLeft: 'auto', color: 'hsl(var(--primary))' }} aria-hidden="true" />
      </section>
      <section className="stat-grid" aria-label="Итоги покупок">
        <article className="stat-card">
          <div className="stat-caption">Оплачено UC</div>
          <div className="stat-value" data-testid="text-total-uc">{profile.totalUc.toLocaleString('ru-RU')}</div>
        </article>
        <article className="stat-card">
          <div className="stat-caption">Потрачено</div>
          <div className="stat-value" data-testid="text-total-spent">{rubles(profile.totalSpentRub)}</div>
        </article>
        <article className="stat-card">
          <div className="stat-caption">Оплачено заказов</div>
          <div className="stat-value" data-testid="text-paid-count">{profile.paidOrderCount.toLocaleString('ru-RU')}</div>
        </article>
      </section>
      <div className="section-heading">
        <div><span className="eyebrow">История покупок</span><h2>Заказы</h2><p>Заказы ожидают подтверждения оплаты менеджером.</p></div>
        <span className="section-kicker">{ordersQuery.data?.length ?? 0} ВСЕГО</span>
      </div>
      {ordersQuery.isLoading ? (
        <div className="history-list" aria-label="Загрузка заказов">
          {[0, 1].map((item) => <div className="state-card" key={item}><div className="skeleton" style={{ height: 28 }} /></div>)}
        </div>
      ) : ordersQuery.isError ? (
        <div className="state-card" role="alert">
            <strong>Не удалось загрузить историю заказов.</strong>
            <p>Итоги покупок по-прежнему доступны выше.</p>
          <button type="button" className="small-button" onClick={() => void ordersQuery.refetch()} data-testid="button-retry-orders">
            <RefreshCw size={14} /> Обновить историю
          </button>
        </div>
      ) : orders.length === 0 ? (
        <div className="state-card" data-testid="state-empty-orders">
            <strong>Здесь появится история покупок.</strong>
            <p>После оформления заказа он появится в этом списке.</p>
        </div>
      ) : (
        <div className="history-list">
          {orders.map((order) => <OrderItem key={order.id} order={order} />)}
        </div>
      )}
      <footer className="page-footer">
        <span>Данные аккаунта передаёт Telegram.</span>
        <span>В итогах учитываются только подтверждённые оплаты.</span>
      </footer>
    </main>
  );
}
