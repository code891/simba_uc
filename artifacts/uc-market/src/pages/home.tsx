import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Check, CircleHelp, Copy, Gem, RefreshCw } from 'lucide-react';
import {
  getGetUcProfileQueryKey,
  getListUcOrdersQueryKey,
  useCreateUcOrder,
  useListUcProducts,
  type UcProduct,
} from '@workspace/api-client-react';

const rubles = (value: number) =>
  new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(value) + ' ₽';

const defaultProductImages: Record<number, string> = {
  60: `${import.meta.env.BASE_URL}products/60.webp`,
  325: `${import.meta.env.BASE_URL}products/325.webp`,
  660: `${import.meta.env.BASE_URL}products/660.webp`,
  1800: `${import.meta.env.BASE_URL}products/1800.webp`,
  3850: `${import.meta.env.BASE_URL}products/3850.webp`,
  8100: `${import.meta.env.BASE_URL}products/8100.webp`,
  16200: `${import.meta.env.BASE_URL}products/16200.webp`,
};

function ProductCard({
  product,
  selected,
  onSelect,
}: {
  product: UcProduct;
  selected: boolean;
  onSelect: () => void;
}) {
  const imageUrl = product.imageUrl ?? defaultProductImages[product.ucAmount];

  return (
    <article className={`product-card${selected ? ' selected' : ''}`} data-testid={`card-product-${product.id}`}>
      <div className="product-art">
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={`Пакет ${product.ucAmount} UC`}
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
            <>—<span className="price-note">цена не указана</span></>
          ) : (
            <>{rubles(product.priceRub)}<span className="price-note">за пакет</span></>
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
        {product.priceRub === null ? 'Цена не указана' : selected ? <><Check size={14} /> Выбрано</> : 'Выбрать пакет'}
      </button>
    </article>
  );
}

export default function HomePage({ previewMode = false }: { previewMode?: boolean }) {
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
    if (previewMode) {
      setFeedback({
        kind: 'success',
        text: `Демо-заказ на ${selected.ucAmount.toLocaleString('ru-RU')} UC за ${rubles(selected.priceRub)} проверен. Он не сохранён и не отправлен менеджеру.`,
      });
      return;
    }
    createOrder.mutate(
      { data: { productId: selected.id, playerId: playerId.trim() } },
      {
        onSuccess: (result) => {
          setFeedback({
            kind: 'success',
            text: `Заказ ${result.order.id} создан. Перейдите в чат с менеджером, чтобы договориться об оплате и получении UC.`,
            managerLink: result.managerLink,
          });
          void queryClient.invalidateQueries({ queryKey: getListUcOrdersQueryKey() });
          void queryClient.invalidateQueries({ queryKey: getGetUcProfileQueryKey() });
        },
        onError: () => {
          setFeedback({ kind: 'error', text: 'Не удалось создать заказ. Проверьте данные и попробуйте ещё раз.' });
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
      setFeedback({ kind: 'error', text: 'Не удалось скопировать ID. Скопируйте его вручную.' });
    }
  };

  return (
    <main className="content">
      <section className="hero" aria-labelledby="catalog-title">
        <div className="hero-copy">
          <span className="eyebrow">PUBG MOBILE · UC</span>
          <h1 id="catalog-title">Пополните UC к следующей игре</h1>
          <p>Выберите пакет, укажите игровой ID и оформите заказ у менеджера. Цена известна заранее.</p>
        </div>
      </section>

      <div className="section-heading">
        <div>
          <span className="eyebrow">Каталог</span>
          <h2>Выберите пакет UC</h2>
          <p>Цены указаны в российских рублях.</p>
        </div>
        <span className="section-kicker">01 / 03</span>
      </div>

      {productsQuery.isLoading ? (
        <div className="product-grid" aria-label="Загрузка пакетов">
          {[0, 1, 2].map((item) => <div className="product-card" key={item}><div className="skeleton" style={{ aspectRatio: '1.72' }} /><div className="skeleton" style={{ height: 20, marginTop: 15 }} /><div className="skeleton" style={{ height: 40, marginTop: 16 }} /></div>)}
        </div>
      ) : productsQuery.isError ? (
        <div className="state-card" role="alert">
            <strong>Не удалось загрузить каталог.</strong>
            <p>Проверьте соединение и попробуйте ещё раз.</p>
          <button type="button" className="small-button" onClick={() => void productsQuery.refetch()} data-testid="button-retry-products">
              <RefreshCw size={14} /> Повторить
          </button>
        </div>
      ) : products.length === 0 ? (
        <div className="state-card" data-testid="state-empty-products">
            <strong>Пока нет доступных пакетов.</strong>
            <p>Загляните сюда немного позже.</p>
          <button type="button" className="small-button" onClick={() => void productsQuery.refetch()} data-testid="button-refresh-products">
              <RefreshCw size={14} /> Обновить каталог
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
          <span className="eyebrow">02 / 03 · Данные заказа</span>
          <h2 id="purchase-title">Укажите игровой ID</h2>
          <p>Введите числовой ID из профиля PUBG Mobile. Менеджер использует его для пополнения нужного аккаунта.</p>
          <div className="step-row"><span className="step-dot">1</span> Выберите пакет UC</div>
          <div className="step-row"><span className="step-dot">2</span> Укажите игровой ID</div>
          <div className="step-row"><span className="step-dot">3</span> Перейдите к менеджеру</div>
        </div>
        <form className="purchase-form" onSubmit={submitOrder}>
          <label className="field-label" htmlFor="player-id">Игровой ID PUBG Mobile</label>
          <input
            id="player-id"
            className="text-input"
            value={playerId}
            onChange={(event) => { setPlayerId(event.target.value); setCopied(false); }}
            placeholder="Введите игровой ID"
            minLength={3}
            maxLength={32}
            autoComplete="off"
            inputMode="numeric"
            aria-describedby="player-id-help"
            data-testid="input-player-id"
          />
          <p className="field-help" id="player-id-help">Проверьте ID в профиле игры перед заказом. От 3 до 32 цифр.</p>
          <div className="submit-row">
            <button type="button" className="small-button" onClick={() => void copyPlayerId()} disabled={!validPlayerId} data-testid="button-copy-player-id">
              {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'Скопировано' : 'Копировать ID'}
            </button>
            <div className="form-total">
              {selected ? `Выбрано: ${selected.ucAmount.toLocaleString('ru-RU')} UC` : 'Сначала выберите пакет'}
              <strong>{selected?.priceRub == null ? '—' : rubles(selected.priceRub)}</strong>
            </div>
            <button className="primary-button" type="submit" disabled={!readyToOrder} data-testid="button-place-order">
              {previewMode ? <>Проверить заказ <ArrowRight size={15} /></> : createOrder.isPending ? 'Подготовка…' : <>Продолжить <ArrowRight size={15} /></>}
            </button>
          </div>
          {selected?.priceRub === null && (
            <div className="notice" role="status" style={{ marginTop: 14 }}>
              <CircleHelp size={16} aria-hidden="true" />
              <span><strong>Цена пока не указана</strong>Заказать этот пакет можно будет после того, как продавец установит цену.</span>
            </div>
          )}
          {feedback && (
            <div className={`notice ${feedback.kind}`} role={feedback.kind === 'error' ? 'alert' : 'status'} style={{ marginTop: 15 }} data-testid={`status-order-${feedback.kind}`}>
              {feedback.kind === 'success' ? <Check size={17} aria-hidden="true" /> : <CircleHelp size={17} aria-hidden="true" />}
              <span>
                <strong>{feedback.kind === 'success' ? (previewMode ? 'Проверка пройдена' : 'Заказ создан') : 'Не удалось выполнить действие'}</strong>
                {feedback.text}
                {feedback.managerLink && (
                  <a href={feedback.managerLink} target="_blank" rel="noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, marginTop: 9, color: 'inherit', fontWeight: 700 }} data-testid="link-manager-chat">
                    Написать менеджеру <ArrowRight size={13} />
                  </a>
                )}
              </span>
            </div>
          )}
        </form>
      </section>

      <footer className="page-footer">
        <span>SIMBA UC · магазин UC для PUBG Mobile</span>
        <span>03 / 03 · История заказов — в профиле</span>
      </footer>
    </main>
  );
}
