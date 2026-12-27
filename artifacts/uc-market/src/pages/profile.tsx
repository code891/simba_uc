import { useState, type CSSProperties } from 'react';
import { Award, CalendarDays, ChevronDown, CircleUserRound, Clock3, RefreshCw, Search, ShieldCheck, CircleX, SlidersHorizontal } from 'lucide-react';
import {
  getGetUcProfileQueryKey,
  getListUcOrdersQueryKey,
  useGetUcProfile,
  useListUcOrders,
  type UcOrder,
} from '@workspace/api-client-react';
import { useNow } from '@/hooks/use-now';
import { formatPaymentCountdown } from '@/lib/order-payment';
import { OrderDetailsDialog } from '@/components/profile/order-details-dialog';
import { getUcLevelProgress, MAX_UC_LEVEL } from '@/lib/uc-levels';

const rubles = (value: number) =>
  new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(value) + ' ₽';

const dateLabel = (iso: string) =>
  new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    .format(new Date(iso));

function localDateKey(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function orderStatusLabel(status: UcOrder['status']): string {
  if (status === 'paid') return 'оплачен';
  if (status === 'cancelled') return 'отменён';
  return 'ожидает оплаты';
}

function OrderItem({ order, now, onOpen }: { order: UcOrder; now: number; onOpen: () => void }) {
  const paid = order.status === 'paid';
  const cancelled = order.status === 'cancelled';
  const timeLeft = formatPaymentCountdown(order.expiresAt, now);
  return (
    <article className="order-row" data-testid={`row-order-${order.id}`}>
      <div>
        <div className="order-id">Заказ · {order.id}</div>
        <div className="order-amount">{order.ucAmount.toLocaleString('ru-RU')} UC</div>
        <div className="order-items-summary">
          {order.items.map((item) => `${item.ucAmount.toLocaleString('ru-RU')} UC × ${item.quantity}`).join(' · ')}
        </div>
      </div>
      <div>
        <div className="order-detail">Игровой ID</div>
        <div className="order-amount" style={{ fontSize: 12 }}>{order.playerId}</div>
      </div>
      <div>
        <div className="order-detail">{dateLabel(order.createdAt)}</div>
        <div className="order-amount" style={{ fontSize: 12 }}>{rubles(order.priceRub)}</div>
      </div>
      <div>
        <span className={`status-pill ${paid ? 'paid' : cancelled ? 'cancelled' : 'pending'}`} data-testid={`status-order-${order.id}`}>
          {paid ? <ShieldCheck size={13} aria-hidden="true" /> : cancelled ? <CircleX size={13} aria-hidden="true" /> : <Clock3 size={13} aria-hidden="true" />}
          {paid ? 'Оплачен' : cancelled ? 'Отменён' : 'Ожидает оплаты'}
        </span>
        {!paid && !cancelled && (
          <div className="order-detail payment-countdown">
            {timeLeft === '00:00' ? 'Срок оплаты истёк' : `Осталось ${timeLeft}`}
          </div>
        )}
      </div>
      <button type="button" className="small-button order-open-button" onClick={onOpen} data-testid={`button-open-order-${order.id}`}>
        Открыть
      </button>
    </article>
  );
}

export default function ProfilePage({ previewMode = false }: { previewMode?: boolean }) {
  const now = useNow();
  const [photoFailed, setPhotoFailed] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | UcOrder['status']>('all');
  const [openedOrder, setOpenedOrder] = useState<UcOrder | null>(null);
  const profileQuery = useGetUcProfile({
    query: { enabled: !previewMode, queryKey: getGetUcProfileQueryKey() },
  });
  const ordersQuery = useListUcOrders({
    query: {
      enabled: !previewMode,
      queryKey: getListUcOrdersQueryKey(),
      refetchInterval: 10_000,
    },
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
  const level = getUcLevelProgress(profile.totalUc);
  const levelStyle = { '--level-hue': level.hue } as CSSProperties;
  const normalizedSearch = searchText.trim().toLocaleLowerCase('ru-RU');
  const filteredOrders = orders.filter((order) => {
    const searchMatches =
      !normalizedSearch ||
      [
        order.id,
        order.playerId,
        String(order.ucAmount),
        String(order.priceRub),
        orderStatusLabel(order.status),
      ].some((value) => value.toLocaleLowerCase('ru-RU').includes(normalizedSearch));
    const orderDate = localDateKey(order.createdAt);
    return (
      searchMatches &&
      (!dateFrom || orderDate >= dateFrom) &&
      (!dateTo || orderDate <= dateTo) &&
      (statusFilter === 'all' || order.status === statusFilter)
    );
  });
  const hasActiveFilters = Boolean(searchText || dateFrom || dateTo || statusFilter !== 'all');
  const hasAdvancedFilters = Boolean(dateFrom || dateTo || statusFilter !== 'all');
  const clearFilters = () => {
    setSearchText('');
    setDateFrom('');
    setDateTo('');
    setStatusFilter('all');
  };

  return (
    <main className="content">
      <div className="page-title">
        <div><span className="eyebrow">Личный кабинет</span><h1>Профиль и заказы</h1><p>История заказов и подтверждённых оплат.</p></div>
      </div>
      <section className="profile-banner" aria-label="Профиль Telegram">
        <div className="profile-initial" role="img" aria-label={`Фото профиля Telegram: ${profile.displayName}`} data-testid="img-telegram-avatar">
          {profile.photoUrl && !photoFailed ? (
            <img src={profile.photoUrl} alt="" onError={() => setPhotoFailed(true)} />
          ) : (
            <span aria-hidden="true">{initial}</span>
          )}
        </div>
        <div>
          <span className="eyebrow">Аккаунт Telegram</span>
          <h2 data-testid="text-display-name">{profile.displayName}</h2>
          <p data-testid="text-username">{profile.username ? `@${profile.username}` : 'Профиль Telegram'}</p>
        </div>
        <CircleUserRound size={21} style={{ marginLeft: 'auto', color: 'hsl(var(--primary))' }} aria-hidden="true" />
      </section>
      <section className="level-card" style={levelStyle} aria-label={`Уровень ${level.level} из ${MAX_UC_LEVEL}`} data-testid="card-uc-level">
        <div className="level-progress-content">
          <div className="level-progress-heading">
            <h2><Award size={17} aria-hidden="true" /> Уровень {level.level} <span>/ {MAX_UC_LEVEL}</span></h2>
            <span className="level-bonus-note">Без бонусов · ваш прогресс</span>
          </div>
          <div
            className="level-progress-track"
            role="progressbar"
            aria-label="Прогресс до следующего уровня"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(level.progress * 100)}
          >
            <div className="level-progress-fill" style={{ width: `${Math.round(level.progress * 100)}%` }} />
          </div>
          <div className="level-progress-meta">
            <span>
              {level.nextThreshold === null
                ? 'Максимальный уровень достигнут'
                : `До уровня ${level.level + 1} ещё ${Math.max(0, level.nextThreshold - profile.totalUc).toLocaleString('ru-RU')} UC`}
            </span>
            <span>{Math.round(level.progress * 100)}%</span>
          </div>
        </div>
      </section>
      <section className="stat-grid" aria-label="Итоги покупок">
        <article className="stat-card">
          <div className="stat-caption">UC куплено</div>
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
        <div><span className="eyebrow">История покупок</span><h2>Заказы</h2><p>Ищите покупки, выбирайте даты и открывайте подробности заказа.</p></div>
        <span className="section-kicker">{filteredOrders.length} / {orders.length}</span>
      </div>
      <div className="history-filter-toolbar">
        <label className="history-search">
          <Search size={15} aria-hidden="true" />
          <input
            type="search"
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            placeholder="Номер заказа, ID игрока, UC"
            aria-label="Найти покупку"
            data-testid="input-search-orders"
          />
        </label>
        <details className="history-filter-disclosure" data-testid="disclosure-order-filters">
          <summary data-testid="summary-order-filters">
            <SlidersHorizontal size={14} aria-hidden="true" />
            <span>Фильтры</span>
            {hasAdvancedFilters && <span className="filter-active-mark">Активны</span>}
            <ChevronDown className="filter-chevron" size={14} aria-hidden="true" />
          </summary>
          <div className="history-filters" aria-label="Фильтры покупок">
            <label className="history-date-filter">
              <span><CalendarDays size={13} aria-hidden="true" /> С даты</span>
              <input
                type="date"
                value={dateFrom}
                max={dateTo || undefined}
                onChange={(event) => setDateFrom(event.target.value)}
                aria-label="Покупки начиная с даты"
                data-testid="input-orders-date-from"
              />
            </label>
            <label className="history-date-filter">
              <span><CalendarDays size={13} aria-hidden="true" /> По дату</span>
              <input
                type="date"
                value={dateTo}
                min={dateFrom || undefined}
                onChange={(event) => setDateTo(event.target.value)}
                aria-label="Покупки по дату включительно"
                data-testid="input-orders-date-to"
              />
            </label>
            <select
              className="history-status-filter"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value as 'all' | UcOrder['status'])}
              aria-label="Фильтр по статусу заказа"
              data-testid="select-orders-status"
            >
              <option value="all">Все статусы</option>
              <option value="pending">Ожидают оплаты</option>
              <option value="paid">Оплачены</option>
              <option value="cancelled">Отменены</option>
            </select>
            <button
              type="button"
              className="small-button history-reset"
              onClick={clearFilters}
              disabled={!hasActiveFilters}
              data-testid="button-reset-order-filters"
            >
              <RefreshCw size={13} aria-hidden="true" /> Сбросить
            </button>
          </div>
        </details>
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
      ) : filteredOrders.length === 0 ? (
        <div className="state-card" data-testid="state-no-filtered-orders">
          <strong>Покупки не найдены.</strong>
          <p>Измените запрос или период дат.</p>
          <button type="button" className="small-button" onClick={clearFilters} data-testid="button-clear-order-filters">
            <RefreshCw size={13} aria-hidden="true" /> Сбросить фильтры
          </button>
        </div>
      ) : (
        <div className="history-list">
          {filteredOrders.map((order) => (
            <OrderItem key={order.id} order={order} now={now} onOpen={() => setOpenedOrder(order)} />
          ))}
        </div>
      )}
      <footer className="page-footer">
        <span>Данные аккаунта передаёт Telegram.</span>
        <span>В итогах учитываются только подтверждённые оплаты.</span>
      </footer>
      <OrderDetailsDialog order={openedOrder} now={now} onClose={() => setOpenedOrder(null)} />
    </main>
  );
}
