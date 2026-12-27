import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Check, CircleHelp, Copy, Gem, LockKeyhole, RefreshCw } from 'lucide-react';
import {
  getGetUcProfileQueryKey,
  getListUcOrdersQueryKey,
  useCreateUcOrder,
  useListUcProducts,
  type UcProduct,
} from '@workspace/api-client-react';

const rubles = (value: number) =>
  new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(value) + ' ₽';

function ProductCard({
  product,
  selected,
  onSelect,
}: {
  product: UcProduct;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <article className={`product-card${selected ? ' selected' : ''}`} data-testid={`card-product-${product.id}`}>
      <div className="product-art">
        {product.imageUrl ? (
          <img
            src={product.imageUrl}
            alt={`${product.ucAmount} UC package`}
            onError={(event) => { event.currentTarget.style.display = 'none'; }}
          />
        ) : (
          <span className="art-monogram" aria-hidden="true">{product.ucAmount}</span>
        )}
        <span className="art-mark"><Gem size={15} aria-hidden="true" /></span>
      </div>
      <div className="product-meta">
        <div>
          <h3 data-testid={`text-product-amount-${product.id}`}>{product.ucAmount.toLocaleString('ru-RU')} UC</h3>
          <p>{product.description}</p>
        </div>
        <div className="product-price" data-testid={`text-product-price-${product.id}`}>
          {product.priceRub === null ? (
            <>—<span className="price-note">Price not set</span></>
          ) : (
            <>{rubles(product.priceRub)}<span className="price-note">one-time</span></>
          )}
        </div>
      </div>
      <button
        className={`select-product${selected ? ' chosen' : ''}`}
        type="button"
        onClick={onSelect}
        disabled={product.priceRub === null}
        aria-pressed={selected}
        data-testid={`button-select-product-${product.id}`}
      >
        {product.priceRub === null ? 'Unavailable' : selected ? <><Check size={14} /> Selected</> : 'Choose package'}
      </button>
    </article>
  );
}

export default function HomePage() {
  const queryClient = useQueryClient();
  const productsQuery = useListUcProducts();
  const createOrder = useCreateUcOrder();
  const products = [...(productsQuery.data ?? [])]
    .filter((product) => product.active)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const [selectedId, setSelectedId] = useState('');
  const [playerId, setPlayerId] = useState('');
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string; managerLink?: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const selected = products.find((product) => product.id === selectedId);
  const validPlayerId = playerId.trim().length >= 3 && playerId.trim().length <= 32;
  const readyToOrder = Boolean(selected && selected.priceRub !== null && validPlayerId && !createOrder.isPending);

  const submitOrder = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selected || selected.priceRub === null || !validPlayerId) return;
    setFeedback(null);
    createOrder.mutate(
      { data: { productId: selected.id, playerId: playerId.trim() } },
      {
        onSuccess: (result) => {
          setFeedback({
            kind: 'success',
            text: `Order ${result.order.id} is ready. Continue in the manager chat to arrange payment and delivery.`,
            managerLink: result.managerLink,
          });
          void queryClient.invalidateQueries({ queryKey: getListUcOrdersQueryKey() });
          void queryClient.invalidateQueries({ queryKey: getGetUcProfileQueryKey() });
        },
        onError: (error) => {
          setFeedback({ kind: 'error', text: error instanceof Error ? error.message : 'Order could not be created. Try again.' });
        },
      },
    );
  };

  const copyPlayerId = async () => {
    if (!validPlayerId) return;
    try {
      await navigator.clipboard.writeText(playerId.trim());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setFeedback({ kind: 'error', text: 'Clipboard access is unavailable in this Telegram session.' });
    }
  };

  return (
    <main className="content">
      <section className="hero" aria-labelledby="catalog-title">
        <div className="hero-copy">
          <span className="eyebrow">Your UC, sorted</span>
          <h1 id="catalog-title">A little boost for your next drop.</h1>
          <p>Pick your UC, add your player ID, and keep every order in one tidy place. Real person, clear prices, no guesswork.</p>
        </div>
        <aside className="hero-note" aria-label="Order process">
          <div className="note-top">
            <span className="note-label">Small shop. Straight answers.</span>
            <span className="note-icon"><LockKeyhole size={18} aria-hidden="true" /></span>
          </div>
          <div>
            <h2>Pay only what you see.</h2>
            <p>Your total is set before you place the order. Delivery details are confirmed in chat.</p>
          </div>
        </aside>
      </section>

      <div className="section-heading">
        <div>
          <span className="eyebrow">The shelf</span>
          <h2>Choose a UC pack</h2>
          <p>Only currently available packages are shown.</p>
        </div>
        <span className="section-kicker">01 / 03</span>
      </div>

      {productsQuery.isLoading ? (
        <div className="product-grid" aria-label="Loading packages">
          {[0, 1, 2].map((item) => <div className="product-card" key={item}><div className="skeleton" style={{ aspectRatio: '1.72' }} /><div className="skeleton" style={{ height: 20, marginTop: 15 }} /><div className="skeleton" style={{ height: 40, marginTop: 16 }} /></div>)}
        </div>
      ) : productsQuery.isError ? (
        <div className="state-card" role="alert">
          <strong>Packages did not load.</strong>
          <p>Check your connection and try again.</p>
          <button type="button" className="small-button" onClick={() => void productsQuery.refetch()} data-testid="button-retry-products">
            <RefreshCw size={14} /> Try again
          </button>
        </div>
      ) : products.length === 0 ? (
        <div className="state-card" data-testid="state-empty-products">
          <strong>The shelf is quiet for a moment.</strong>
          <p>No UC packages are available right now. Please check back soon.</p>
          <button type="button" className="small-button" onClick={() => void productsQuery.refetch()} data-testid="button-refresh-products">
            <RefreshCw size={14} /> Refresh packages
          </button>
        </div>
      ) : (
        <div className="product-grid">
          {products.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              selected={selectedId === product.id}
              onSelect={() => { setSelectedId(product.id); setFeedback(null); }}
            />
          ))}
        </div>
      )}

      <section className="purchase-panel" aria-labelledby="purchase-title">
        <div className="purchase-intro">
          <span className="eyebrow">02 / 03 · Your details</span>
          <h2 id="purchase-title">One ID, then you’re set.</h2>
          <p>Use the numeric player ID from your PUBG Mobile profile. We’ll attach it to the order so delivery goes to the right account.</p>
          <div className="step-row"><span className="step-dot">1</span> Choose your package</div>
          <div className="step-row"><span className="step-dot">2</span> Confirm your player ID</div>
          <div className="step-row"><span className="step-dot">3</span> Continue with the seller</div>
        </div>
        <form className="purchase-form" onSubmit={submitOrder}>
          <label className="field-label" htmlFor="player-id">PUBG Mobile player ID</label>
          <input
            id="player-id"
            className="text-input"
            value={playerId}
            onChange={(event) => { setPlayerId(event.target.value); setCopied(false); }}
            placeholder="Enter your player ID"
            minLength={3}
            maxLength={32}
            autoComplete="off"
            inputMode="numeric"
            aria-describedby="player-id-help"
            data-testid="input-player-id"
          />
          <p className="field-help" id="player-id-help">Check the ID on your in-game profile before placing an order. 3–32 characters.</p>
          <div className="submit-row">
            <button type="button" className="small-button" onClick={() => void copyPlayerId()} disabled={!validPlayerId} data-testid="button-copy-player-id">
              {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'Copied' : 'Copy ID'}
            </button>
            <div className="form-total">
              {selected ? `${selected.ucAmount.toLocaleString('ru-RU')} UC selected` : 'Choose a package above'}
              <strong>{selected?.priceRub == null ? '—' : rubles(selected.priceRub)}</strong>
            </div>
            <button className="primary-button" type="submit" disabled={!readyToOrder} data-testid="button-place-order">
              {createOrder.isPending ? 'Preparing…' : <>Continue <ArrowRight size={15} /></>}
            </button>
          </div>
          {selected?.priceRub === null && (
            <div className="notice" role="status" style={{ marginTop: 14 }}>
              <CircleHelp size={16} aria-hidden="true" />
              <span><strong>Price not available yet</strong>This package cannot be ordered until the seller sets a price.</span>
            </div>
          )}
          {feedback && (
            <div className={`notice ${feedback.kind}`} role={feedback.kind === 'error' ? 'alert' : 'status'} style={{ marginTop: 15 }} data-testid={`status-order-${feedback.kind}`}>
              {feedback.kind === 'success' ? <Check size={17} aria-hidden="true" /> : <CircleHelp size={17} aria-hidden="true" />}
              <span>
                <strong>{feedback.kind === 'success' ? 'Order created' : 'Something needs a look'}</strong>
                {feedback.text}
                {feedback.managerLink && (
                  <a href={feedback.managerLink} target="_blank" rel="noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, marginTop: 9, color: 'inherit', fontWeight: 700 }} data-testid="link-manager-chat">
                    Open manager chat <ArrowRight size={13} />
                  </a>
                )}
              </span>
            </div>
          )}
        </form>
      </section>

      <footer className="page-footer">
        <span>Peach Drop · Your small, dependable UC shop</span>
        <span>03 / 03 · Order history lives in your profile</span>
      </footer>
    </main>
  );
}
