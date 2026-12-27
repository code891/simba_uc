import { useEffect, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Check, CircleX, Clock3, ImagePlus, RefreshCw, Save, ShieldAlert, TrendingUp, UsersRound } from 'lucide-react';
import {
  getGetUcAdminSummaryQueryKey,
  getGetUcProfileQueryKey,
  getListUcAdminOrdersQueryKey,
  getListUcAdminProductsQueryKey,
  getListUcOrdersQueryKey,
  getListUcProductsQueryKey,
  useGetUcAdminSummary,
  useCancelUcOrder,
  useListUcAdminOrders,
  useListUcAdminProducts,
  useMarkUcOrderPaid,
  useUpdateUcProduct,
  type UcProduct,
} from '@workspace/api-client-react';
import { useNow } from '@/hooks/use-now';
import { formatPaymentCountdown } from '@/lib/order-payment';

const pendingParams = { status: 'pending' as const };
const rubles = (value: number) =>
  new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(value) + ' ₽';

type ProductDraft = { price: string; description: string; imageUrl: string; active: boolean };

function ProductEditor({
  product,
  onSave,
  saving,
}: {
  product: UcProduct;
  onSave: (id: string, draft: ProductDraft) => void;
  saving: boolean;
}) {
  const [draft, setDraft] = useState<ProductDraft>({
    price: product.priceRub === null ? '' : String(product.priceRub),
    description: product.description,
    imageUrl: product.imageUrl ?? '',
    active: product.active,
  });

  useEffect(() => {
    setDraft({
      price: product.priceRub === null ? '' : String(product.priceRub),
      description: product.description,
      imageUrl: product.imageUrl ?? '',
      active: product.active,
    });
  }, [product.priceRub, product.description, product.imageUrl, product.active]);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSave(product.id, draft);
  };

  return (
    <article className="admin-product" data-testid={`admin-product-${product.id}`}>
      <div>
      <div className="admin-product-title">{product.ucAmount.toLocaleString('ru-RU')} UC</div>
        <div className="order-detail" style={{ marginTop: 6 }}>{product.active ? 'Виден в каталоге' : 'Скрыт из каталога'}</div>
        {product.imageUrl ? (
            <img src={product.imageUrl} alt={`Пакет ${product.ucAmount} UC`} style={{ width: 104, height: 62, objectFit: 'cover', borderRadius: 11, marginTop: 10 }} />
        ) : (
          <div style={{ width: 104, height: 62, borderRadius: 11, marginTop: 10, display: 'grid', placeItems: 'center', color: 'hsl(var(--muted-foreground))', background: 'hsl(var(--muted))' }}>
            <ImagePlus size={18} aria-hidden="true" />
          </div>
        )}
      </div>
      <form onSubmit={submit}>
        <div className="admin-edit-grid">
          <div>
            <label htmlFor={`price-${product.id}`}>Цена, ₽</label>
            <input
              id={`price-${product.id}`}
              className="text-input"
              type="number"
              min="0"
              step="0.01"
              value={draft.price}
              placeholder="Не указана"
              onChange={(event) => setDraft((current) => ({ ...current, price: event.target.value }))}
              data-testid={`input-product-price-${product.id}`}
            />
          </div>
          <div>
            <label htmlFor={`description-${product.id}`}>Описание</label>
            <input
              id={`description-${product.id}`}
              className="text-input"
              maxLength={500}
              value={draft.description}
              onChange={(event) => setDraft((current) => ({ ...current, description: event.target.value }))}
              data-testid={`input-product-description-${product.id}`}
            />
          </div>
          <div>
            <label htmlFor={`image-${product.id}`}>Ссылка на фото</label>
            <input
              id={`image-${product.id}`}
              className="text-input"
              type="url"
              value={draft.imageUrl}
              placeholder="https://…"
              onChange={(event) => setDraft((current) => ({ ...current, imageUrl: event.target.value }))}
              data-testid={`input-product-image-${product.id}`}
            />
          </div>
          <button className="small-button" type="submit" disabled={saving || (draft.price !== '' && Number(draft.price) < 0)} data-testid={`button-save-product-${product.id}`}>
            <Save size={13} /> {saving ? 'Сохраняем' : 'Сохранить'}
          </button>
        </div>
        <label className="toggle-wrap" style={{ marginTop: 13 }}>
          <input
            className="switch"
            type="checkbox"
            checked={draft.active}
            onChange={(event) => setDraft((current) => ({ ...current, active: event.target.checked }))}
            aria-label={`Show ${product.ucAmount} UC in shop`}
            data-testid={`toggle-product-active-${product.id}`}
          />
          Показывать в каталоге
        </label>
      </form>
    </article>
  );
}

export default function AdminPage({ confirmed, loading, previewMode = false }: { confirmed: boolean; loading: boolean; previewMode?: boolean }) {
  const queryClient = useQueryClient();
  const summary = useGetUcAdminSummary({
    query: {
      enabled: confirmed,
      queryKey: getGetUcAdminSummaryQueryKey(),
      retry: false,
      refetchOnMount: 'always',
    },
  });
  const ordersQuery = useListUcAdminOrders(pendingParams, {
    query: {
      enabled: confirmed,
      queryKey: getListUcAdminOrdersQueryKey(pendingParams),
      refetchOnMount: 'always',
      refetchInterval: 10_000,
    },
  });
  const productsQuery = useListUcAdminProducts({
    query: {
      enabled: confirmed,
      queryKey: getListUcAdminProductsQueryKey(),
      refetchOnMount: 'always',
    },
  });
  const markPaid = useMarkUcOrderPaid();
  const cancelOrder = useCancelUcOrder();
  const updateProduct = useUpdateUcProduct();
  const now = useNow();
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  if (previewMode) {
    return (
      <main className="content">
        <div className="page-title">
          <div><span className="eyebrow">Управление магазином</span><h1>Админ-панель</h1></div>
        </div>
        <div className="state-card">
          <strong>Редактирование доступно в Telegram.</strong>
          <p>В предпросмотре в браузере админ-действия отключены. Откройте бота от имени администратора, чтобы менять каталог и подтверждать оплату.</p>
        </div>
      </main>
    );
  }

  const invalidateAdminData = () => {
    void queryClient.invalidateQueries({ queryKey: getGetUcAdminSummaryQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getListUcAdminOrdersQueryKey(pendingParams) });
    void queryClient.invalidateQueries({ queryKey: getListUcAdminProductsQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getListUcProductsQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getListUcOrdersQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getGetUcProfileQueryKey() });
  };

  const saveProduct = (id: string, draft: ProductDraft) => {
    const price = draft.price.trim() === '' ? null : Number(draft.price);
    if (price !== null && !Number.isFinite(price)) {
      setFeedback({ kind: 'error', text: 'Укажите корректную цену или оставьте поле пустым.' });
      return;
    }
    setFeedback(null);
    updateProduct.mutate(
      {
        id,
        data: {
          priceRub: price,
          description: draft.description,
          imageUrl: draft.imageUrl.trim() || null,
          active: draft.active,
        },
      },
      {
        onSuccess: () => {
          setFeedback({ kind: 'success', text: 'Данные пакета сохранены.' });
          invalidateAdminData();
        },
        onError: () => setFeedback({ kind: 'error', text: 'Не удалось сохранить данные пакета. Проверьте соединение и повторите попытку.' }),
      },
    );
  };

  const confirmPayment = (id: string) => {
    setFeedback(null);
    markPaid.mutate(
      { id },
      {
        onSuccess: () => {
          setFeedback({ kind: 'success', text: `Заказ ${id} отмечен оплаченным.` });
          invalidateAdminData();
        },
        onError: () => setFeedback({ kind: 'error', text: 'Не удалось подтвердить оплату. Обновите страницу и попробуйте снова.' }),
      },
    );
  };

  const cancelPendingOrder = (id: string) => {
    setFeedback(null);
    cancelOrder.mutate(
      { id },
      {
        onSuccess: () => {
          setFeedback({ kind: 'success', text: `Заказ ${id} отменён.` });
          invalidateAdminData();
        },
        onError: () => setFeedback({ kind: 'error', text: 'Не удалось отменить заказ. Обновите страницу и попробуйте снова.' }),
      },
    );
  };

  if (loading) {
    return <main className="content"><div className="page-title"><div><span className="eyebrow">Панель продавца</span><h1>Обзор магазина</h1></div></div><div className="admin-metrics">{[0, 1, 2, 3].map((i) => <div className="admin-metric" key={i}><div className="skeleton" style={{ height: 55 }} /></div>)}</div></main>;
  }

  if (!confirmed) {
    return (
      <main className="content">
        <div className="notice" role="alert"><ShieldAlert size={18} /><span><strong>Нет доступа администратора.</strong>Управление магазином доступно только для аккаунта Telegram, назначенного администратором.</span></div>
      </main>
    );
  }

  return (
    <main className="content">
      <div className="page-title">
        <div><span className="eyebrow">Панель продавца</span><h1>Обзор магазина</h1><p>Обрабатывайте заказы и обновляйте каталог UC.</p></div>
        <span className="status-pill paid"><ShieldAlert size={13} aria-hidden="true" /> Доступ администратора подтверждён</span>
      </div>
      {feedback && (
        <div className={`notice ${feedback.kind}`} role={feedback.kind === 'error' ? 'alert' : 'status'} style={{ marginBottom: 18 }} data-testid={`status-admin-${feedback.kind}`}>
          {feedback.kind === 'success' ? <Check size={16} /> : <ShieldAlert size={16} />}
          <span><strong>{feedback.kind === 'success' ? 'Готово' : 'Не удалось выполнить действие'}</strong>{feedback.text}</span>
        </div>
      )}
      {summary.isLoading ? (
        <div className="admin-metrics">{[0, 1, 2, 3].map((i) => <div className="admin-metric" key={i}><div className="skeleton" style={{ height: 55 }} /></div>)}</div>
      ) : summary.isError || !summary.data ? (
        <div className="state-card" role="alert">
          <strong>Сводка продаж недоступна.</strong>
          <button type="button" className="small-button" onClick={() => void summary.refetch()} data-testid="button-retry-summary"><RefreshCw size={14} /> Повторить</button>
        </div>
      ) : (
          <section className="admin-metrics" aria-label="Сводка продаж">
          <article className="admin-metric"><div className="stat-caption"><Clock3 size={12} /> Ждут оплаты</div><div className="stat-value" data-testid="text-admin-pending">{summary.data.pendingOrders.toLocaleString('ru-RU')}</div></article>
          <article className="admin-metric"><div className="stat-caption"><Check size={12} /> Оплачено заказов</div><div className="stat-value" data-testid="text-admin-paid">{summary.data.paidOrders.toLocaleString('ru-RU')}</div></article>
          <article className="admin-metric"><div className="stat-caption"><TrendingUp size={12} /> Выручка</div><div className="stat-value" data-testid="text-admin-revenue">{rubles(summary.data.totalRevenueRub)}</div></article>
          <article className="admin-metric"><div className="stat-caption"><UsersRound size={12} /> Продано UC</div><div className="stat-value" data-testid="text-admin-uc-sold">{summary.data.totalUcSold.toLocaleString('ru-RU')}</div></article>
        </section>
      )}

      <section className="admin-section">
        <h2>Заказы на подтверждение</h2>
        <p className="order-detail" style={{ marginTop: -6, marginBottom: 14 }}>Отмечайте заказ оплаченным только после проверки поступления оплаты.</p>
        {ordersQuery.isLoading ? (
          <div className="history-list">{[0, 1].map((i) => <div className="state-card" key={i}><div className="skeleton" style={{ height: 25 }} /></div>)}</div>
        ) : ordersQuery.isError ? (
          <div className="state-card" role="alert"><strong>Не удалось загрузить ожидающие заказы.</strong><button type="button" className="small-button" onClick={() => void ordersQuery.refetch()} data-testid="button-retry-admin-orders"><RefreshCw size={14} /> Обновить</button></div>
        ) : (ordersQuery.data ?? []).length === 0 ? (
          <div className="state-card" data-testid="state-empty-pending"><strong>Нет заказов, ожидающих оплаты.</strong><p>Новые заказы появятся здесь.</p></div>
        ) : (
          ordersQuery.data?.map((order) => (
            <article className="admin-order" key={order.id} data-testid={`admin-order-${order.id}`}>
              <div>
                <div className="order-id">{order.id}</div>
                <div className="order-amount">{order.ucAmount.toLocaleString('ru-RU')} UC · {rubles(order.priceRub)}</div>
                <div className="order-items-summary">
                  {order.items.map((item) => `${item.ucAmount.toLocaleString('ru-RU')} UC × ${item.quantity}`).join(' · ')}
                </div>
              </div>
              <div><div className="order-amount" style={{ fontSize: 12 }}>{order.displayName}{order.username ? ` · @${order.username}` : ''}</div><div className="order-detail">Игровой ID {order.playerId}</div></div>
              <div>
                <span className="status-pill pending"><Clock3 size={12} /> Ожидает оплаты</span>
                <div className="order-detail payment-countdown">
                  {formatPaymentCountdown(order.expiresAt, now) === '00:00'
                    ? 'Срок истёк, отменяем…'
                    : `Оплатить за ${formatPaymentCountdown(order.expiresAt, now)}`}
                </div>
              </div>
              <div className="admin-order-actions">
                <button
                  type="button"
                  className="small-button"
                  onClick={() => confirmPayment(order.id)}
                  disabled={markPaid.isPending || cancelOrder.isPending || formatPaymentCountdown(order.expiresAt, now) === '00:00'}
                  data-testid={`button-mark-paid-${order.id}`}
                >
                  <Check size={13} /> {markPaid.isPending ? 'Обновляем' : 'Оплачено'}
                </button>
                <button
                  type="button"
                  className="small-button cancel-order-button"
                  onClick={() => cancelPendingOrder(order.id)}
                  disabled={markPaid.isPending || cancelOrder.isPending}
                  data-testid={`button-cancel-order-${order.id}`}
                >
                  <CircleX size={13} /> {cancelOrder.isPending ? 'Отменяем' : 'Отменить'}
                </button>
              </div>
            </article>
          ))
        )}
      </section>

      <section className="admin-section">
        <h2>Пакеты UC</h2>
        <p className="order-detail" style={{ marginTop: -6, marginBottom: 14 }}>Меняйте цену, описание, ссылку на фото и видимость товара.</p>
        {productsQuery.isLoading ? (
          <div className="history-list">{[0, 1].map((i) => <div className="state-card" key={i}><div className="skeleton" style={{ height: 65 }} /></div>)}</div>
        ) : productsQuery.isError ? (
          <div className="state-card" role="alert"><strong>Не удалось загрузить пакеты.</strong><button type="button" className="small-button" onClick={() => void productsQuery.refetch()} data-testid="button-retry-admin-products"><RefreshCw size={14} /> Повторить</button></div>
        ) : (productsQuery.data ?? []).length === 0 ? (
          <div className="state-card"><strong>Нет пакетов для редактирования.</strong><p>Здесь появится каталог товаров.</p></div>
        ) : (
          productsQuery.data?.map((product) => (
            <ProductEditor key={product.id} product={product} onSave={saveProduct} saving={updateProduct.isPending} />
          ))
        )}
      </section>
      <footer className="page-footer"><span>Панель продавца · изменения сохраняются в магазине.</span><span>Проверяйте оплату до подтверждения.</span></footer>
    </main>
  );
}
