import { useEffect, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Check, Clock3, ImagePlus, RefreshCw, Save, ShieldAlert, TrendingUp, UsersRound } from 'lucide-react';
import {
  getGetUcAdminSummaryQueryKey,
  getGetUcProfileQueryKey,
  getListUcAdminOrdersQueryKey,
  getListUcAdminProductsQueryKey,
  getListUcOrdersQueryKey,
  getListUcProductsQueryKey,
  useGetUcAdminSummary,
  useListUcAdminOrders,
  useListUcAdminProducts,
  useMarkUcOrderPaid,
  useUpdateUcProduct,
  type UcProduct,
} from '@workspace/api-client-react';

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
        <div className="order-detail" style={{ marginTop: 6 }}>{product.active ? 'Visible in shop' : 'Hidden from shop'}</div>
        {product.imageUrl ? (
          <img src={product.imageUrl} alt={`${product.ucAmount} UC product`} style={{ width: 104, height: 62, objectFit: 'cover', borderRadius: 11, marginTop: 10 }} />
        ) : (
          <div style={{ width: 104, height: 62, borderRadius: 11, marginTop: 10, display: 'grid', placeItems: 'center', color: 'hsl(var(--muted-foreground))', background: 'hsl(var(--muted))' }}>
            <ImagePlus size={18} aria-hidden="true" />
          </div>
        )}
      </div>
      <form onSubmit={submit}>
        <div className="admin-edit-grid">
          <div>
            <label htmlFor={`price-${product.id}`}>Price, RUB</label>
            <input
              id={`price-${product.id}`}
              className="text-input"
              type="number"
              min="0"
              step="0.01"
              value={draft.price}
              placeholder="Not set"
              onChange={(event) => setDraft((current) => ({ ...current, price: event.target.value }))}
              data-testid={`input-product-price-${product.id}`}
            />
          </div>
          <div>
            <label htmlFor={`description-${product.id}`}>Description</label>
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
            <label htmlFor={`image-${product.id}`}>Product photo URL</label>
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
            <Save size={13} /> {saving ? 'Saving' : 'Save'}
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
          Visible in shop
        </label>
      </form>
    </article>
  );
}

export default function AdminPage({ confirmed, loading }: { confirmed: boolean; loading: boolean }) {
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
  const updateProduct = useUpdateUcProduct();
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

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
      setFeedback({ kind: 'error', text: 'Enter a valid price or leave the price field empty.' });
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
          setFeedback({ kind: 'success', text: 'Package details saved.' });
          invalidateAdminData();
        },
        onError: (error) => setFeedback({ kind: 'error', text: error instanceof Error ? error.message : 'Package details could not be saved.' }),
      },
    );
  };

  const confirmPayment = (id: string) => {
    setFeedback(null);
    markPaid.mutate(
      { id },
      {
        onSuccess: () => {
          setFeedback({ kind: 'success', text: `Order ${id} marked as paid.` });
          invalidateAdminData();
        },
        onError: (error) => setFeedback({ kind: 'error', text: error instanceof Error ? error.message : 'Payment could not be confirmed.' }),
      },
    );
  };

  if (loading) {
    return <main className="content"><div className="page-title"><div><span className="eyebrow">Seller desk</span><h1>Shop overview</h1></div></div><div className="admin-metrics">{[0, 1, 2, 3].map((i) => <div className="admin-metric" key={i}><div className="skeleton" style={{ height: 55 }} /></div>)}</div></main>;
  }

  if (!confirmed) {
    return (
      <main className="content">
        <div className="notice" role="alert"><ShieldAlert size={18} /><span><strong>Admin access isn’t available.</strong>This route is shown only after the API confirms seller access for this Telegram account.</span></div>
      </main>
    );
  }

  return (
    <main className="content">
      <div className="page-title">
        <div><span className="eyebrow">Seller desk</span><h1>Shop overview</h1><p>Keep orders moving and the UC shelf up to date.</p></div>
        <span className="status-pill paid"><ShieldAlert size={13} aria-hidden="true" /> Admin access confirmed</span>
      </div>
      {feedback && (
        <div className={`notice ${feedback.kind}`} role={feedback.kind === 'error' ? 'alert' : 'status'} style={{ marginBottom: 18 }} data-testid={`status-admin-${feedback.kind}`}>
          {feedback.kind === 'success' ? <Check size={16} /> : <ShieldAlert size={16} />}
          <span><strong>{feedback.kind === 'success' ? 'Done' : 'Could not complete that action'}</strong>{feedback.text}</span>
        </div>
      )}
      {summary.isLoading ? (
        <div className="admin-metrics">{[0, 1, 2, 3].map((i) => <div className="admin-metric" key={i}><div className="skeleton" style={{ height: 55 }} /></div>)}</div>
      ) : summary.isError || !summary.data ? (
        <div className="state-card" role="alert">
          <strong>Sales summary is unavailable.</strong>
          <button type="button" className="small-button" onClick={() => void summary.refetch()} data-testid="button-retry-summary"><RefreshCw size={14} /> Try again</button>
        </div>
      ) : (
        <section className="admin-metrics" aria-label="Sales summary">
          <article className="admin-metric"><div className="stat-caption"><Clock3 size={12} /> Pending orders</div><div className="stat-value" data-testid="text-admin-pending">{summary.data.pendingOrders.toLocaleString('ru-RU')}</div></article>
          <article className="admin-metric"><div className="stat-caption"><Check size={12} /> Paid orders</div><div className="stat-value" data-testid="text-admin-paid">{summary.data.paidOrders.toLocaleString('ru-RU')}</div></article>
          <article className="admin-metric"><div className="stat-caption"><TrendingUp size={12} /> Total revenue</div><div className="stat-value" data-testid="text-admin-revenue">{rubles(summary.data.totalRevenueRub)}</div></article>
          <article className="admin-metric"><div className="stat-caption"><UsersRound size={12} /> UC sold</div><div className="stat-value" data-testid="text-admin-uc-sold">{summary.data.totalUcSold.toLocaleString('ru-RU')}</div></article>
        </section>
      )}

      <section className="admin-section">
        <h2>Orders to confirm</h2>
        <p className="order-detail" style={{ marginTop: -6, marginBottom: 14 }}>Mark an order paid only after payment is confirmed.</p>
        {ordersQuery.isLoading ? (
          <div className="history-list">{[0, 1].map((i) => <div className="state-card" key={i}><div className="skeleton" style={{ height: 25 }} /></div>)}</div>
        ) : ordersQuery.isError ? (
          <div className="state-card" role="alert"><strong>Pending orders could not be loaded.</strong><button type="button" className="small-button" onClick={() => void ordersQuery.refetch()} data-testid="button-retry-admin-orders"><RefreshCw size={14} /> Reload</button></div>
        ) : (ordersQuery.data ?? []).length === 0 ? (
          <div className="state-card" data-testid="state-empty-pending"><strong>Nothing waiting for payment.</strong><p>New orders will show up here as they arrive.</p></div>
        ) : (
          ordersQuery.data?.map((order) => (
            <article className="admin-order" key={order.id} data-testid={`admin-order-${order.id}`}>
              <div><div className="order-id">{order.id}</div><div className="order-amount">{order.ucAmount.toLocaleString('ru-RU')} UC · {rubles(order.priceRub)}</div></div>
              <div><div className="order-amount" style={{ fontSize: 12 }}>{order.displayName}{order.username ? ` · @${order.username}` : ''}</div><div className="order-detail">Player ID {order.playerId}</div></div>
              <span className="status-pill pending"><Clock3 size={12} /> Pending</span>
              <button type="button" className="small-button" onClick={() => confirmPayment(order.id)} disabled={markPaid.isPending} data-testid={`button-mark-paid-${order.id}`}>
                <Check size={13} /> {markPaid.isPending ? 'Updating' : 'Mark paid'}
              </button>
            </article>
          ))
        )}
      </section>

      <section className="admin-section">
        <h2>UC packages</h2>
        <p className="order-detail" style={{ marginTop: -6, marginBottom: 14 }}>Update the price, description, photo URL, or shop visibility.</p>
        {productsQuery.isLoading ? (
          <div className="history-list">{[0, 1].map((i) => <div className="state-card" key={i}><div className="skeleton" style={{ height: 65 }} /></div>)}</div>
        ) : productsQuery.isError ? (
          <div className="state-card" role="alert"><strong>Packages could not be loaded.</strong><button type="button" className="small-button" onClick={() => void productsQuery.refetch()} data-testid="button-retry-admin-products"><RefreshCw size={14} /> Try again</button></div>
        ) : (productsQuery.data ?? []).length === 0 ? (
          <div className="state-card"><strong>No packages are available to edit.</strong><p>The full product catalog will appear here when it has been set up.</p></div>
        ) : (
          productsQuery.data?.map((product) => (
            <ProductEditor key={product.id} product={product} onSave={saveProduct} saving={updateProduct.isPending} />
          ))
        )}
      </section>
      <footer className="page-footer"><span>Seller workspace · Updates are saved to the shop API.</span><span>Review payment before confirming.</span></footer>
    </main>
  );
}
