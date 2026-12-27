import { useMemo, useState } from 'react';
import { ArrowRight, Check, CircleUserRound, Copy, Gamepad2, Gem, Minus, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import './_group.css';

type Product = { amount: number; price: number; description: string };
const PRODUCTS: Product[] = [
  { amount: 60, price: 85, description: 'Небольшой пакет UC' },
  { amount: 325, price: 300, description: 'Популярный пакет UC' },
  { amount: 660, price: 450, description: 'Выгодный пакет UC' },
  { amount: 1800, price: 850, description: 'Большой пакет UC' },
  { amount: 3850, price: 2100, description: 'Пакет для больших покупок' },
  { amount: 8100, price: 4350, description: 'Максимальный пакет UC' },
  { amount: 16200, price: 8500, description: 'Самый большой пакет UC' },
];
const rubles = (value: number) => new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(value) + ' ₽';
const pluralize = (count: number, one: string, few: string, many: string) => {
  const lastTwo = count % 100;
  const last = count % 10;
  if (lastTwo >= 11 && lastTwo <= 14) return many;
  if (last === 1) return one;
  if (last >= 2 && last <= 4) return few;
  return many;
};

export function Current() {
  const [cart, setCart] = useState<Record<number, number>>({});
  const [playerId, setPlayerId] = useState('');
  const [verified, setVerified] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const validId = /^\d{6,15}$/.test(playerId.trim());
  const cartItems = useMemo(() => PRODUCTS.filter((p) => (cart[p.amount] ?? 0) > 0), [cart]);
  const packageCount = cartItems.reduce((sum, p) => sum + cart[p.amount], 0);
  const ucTotal = cartItems.reduce((sum, p) => sum + p.amount * cart[p.amount], 0);
  const priceTotal = cartItems.reduce((sum, p) => sum + p.price * cart[p.amount], 0);

  const changeQuantity = (amount: number, delta: number) => {
    setCart((current) => {
      const quantity = Math.min(99, (current[amount] ?? 0) + delta);
      const next = { ...current };
      if (quantity <= 0) delete next[amount];
      else next[amount] = quantity;
      return next;
    });
    setSubmitted(false);
  };

  return (
    <div className="uc-current">
      <header className="topbar">
        <a href="#catalog" className="brand">
          <span className="brand-mark"><img src="/__mockup/images/uc-products/simba-logo.webp" alt="" /></span>
          <span><span className="brand-title">SIMBA UC</span><span className="brand-caption">PUBG Mobile</span></span>
        </a>
        <nav className="nav-links" aria-label="Основная навигация">
          <a href="#catalog" className="nav-link active"><Gamepad2 size={16} aria-hidden="true" /> Каталог</a>
          <a href="#purchase" className="nav-link"><CircleUserRound size={16} aria-hidden="true" /> Профиль</a>
          <a href="#purchase" className="nav-link"><ShieldCheck size={16} aria-hidden="true" /> Админ</a>
        </nav>
      </header>
      <div className="preview-banner" role="status">Предпросмотр · заказы не сохраняются</div>

      <main className="content">
        <section className="hero" aria-labelledby="catalog-title">
          <div className="hero-copy">
            <span className="eyebrow">PUBG MOBILE · UC</span>
            <h1 id="catalog-title">Пополните UC</h1>
            <p>Добавьте в корзину один или несколько пакетов, укажите игровой ID и оформите заказ у менеджера.</p>
          </div>
        </section>

        <section id="catalog">
          <div className="section-heading">
            <div><span className="eyebrow">Каталог</span><h2>Добавьте пакеты UC</h2><p>В одном заказе можно сочетать разные пакеты и менять их количество.</p></div>
            <span className="section-kicker">01 / 03</span>
          </div>
          <div className="product-grid">
            {PRODUCTS.map((product) => {
              const quantity = cart[product.amount] ?? 0;
              return (
                <article className={`product-card${quantity > 0 ? ' selected' : ''}`} key={product.amount}>
                  <div className="product-art">
                    <img src={`/__mockup/images/uc-products/${product.amount}.webp`} alt={`Пакет ${product.amount} UC`} />
                    <span className="art-mark"><Gem size={15} aria-hidden="true" /></span>
                  </div>
                  <div className="product-meta">
                    <div><h3>{product.amount.toLocaleString('ru-RU')} UC</h3><p>{product.description}</p></div>
                    <div className="product-price">{rubles(product.price)}<span className="price-note">за пакет</span></div>
                  </div>
                  <button className={`select-product${quantity > 0 ? ' chosen' : ''}`} type="button" onClick={() => changeQuantity(product.amount, 1)}>
                    <Plus size={14} /> Добавить{quantity > 0 ? ` · ${quantity} в корзине` : ''}
                  </button>
                </article>
              );
            })}
          </div>
        </section>

        {cartItems.length > 0 && (
          <section className="cart-panel" aria-label="Корзина">
            <div className="cart-heading">
              <div><span className="eyebrow">Корзина</span><h2>Состав заказа</h2></div>
              <button type="button" className="small-button" onClick={() => { setCart({}); setSubmitted(false); }}><Trash2 size={13} /> Очистить</button>
            </div>
            <div className="cart-lines">
              {cartItems.map((product) => (
                <div className="cart-line" key={product.amount}>
                  <div className="cart-line-product"><strong>{product.amount.toLocaleString('ru-RU')} UC</strong><span>{rubles(product.price)} за пакет</span></div>
                  <div className="cart-quantity-control" aria-label={`Количество пакетов ${product.amount} UC`}>
                    <button type="button" className="cart-stepper" aria-label="Уменьшить количество" onClick={() => changeQuantity(product.amount, -1)}><Minus size={13} /></button>
                    <span>{cart[product.amount]}</span>
                    <button type="button" className="cart-stepper" aria-label="Увеличить количество" onClick={() => changeQuantity(product.amount, 1)}><Plus size={13} /></button>
                  </div>
                  <strong className="cart-line-total">{rubles(product.price * cart[product.amount])}</strong>
                </div>
              ))}
            </div>
            <div className="cart-total"><span>{ucTotal.toLocaleString('ru-RU')} UC · {packageCount} {pluralize(packageCount, 'пакет', 'пакета', 'пакетов')}</span><strong>{rubles(priceTotal)}</strong></div>
          </section>
        )}

        <section className="purchase-panel" id="purchase" aria-labelledby="purchase-title">
          <div className="purchase-intro">
            <span className="eyebrow">02 / 03 · Данные заказа</span>
            <h2 id="purchase-title">Укажите игровой ID</h2>
            <p>Введите ID из профиля PUBG Mobile, проверьте найденный ник и подтвердите, что это ваш аккаунт.</p>
            <div className="step-row"><span className="step-dot">1</span> Добавьте пакеты в корзину</div>
            <div className="step-row"><span className="step-dot">2</span> Укажите игровой ID</div>
            <div className="step-row"><span className="step-dot">3</span> Проверьте ник и подтвердите, что он ваш</div>
            <div className="step-row"><span className="step-dot">4</span> Перейдите к менеджеру</div>
          </div>
          <form className="purchase-form" onSubmit={(event) => { event.preventDefault(); if (cartItems.length && validId && verified && confirmed) setSubmitted(true); }}>
            <div className="purchase-player-field">
              <label className="field-label" htmlFor="player-id">Игровой ID PUBG Mobile</label>
              <input
                id="player-id" className="text-input" value={playerId}
                onChange={(event) => { setPlayerId(event.target.value); setVerified(false); setConfirmed(false); setSubmitted(false); setCopied(false); }}
                placeholder="Введите игровой ID" minLength={6} maxLength={15} autoComplete="off" inputMode="numeric"
              />
              <p className="field-help">Укажите от 6 до 15 цифр из профиля игры.</p>
            </div>
            <div className="player-lookup-actions">
              <button type="button" className="small-button" disabled={!validId || verified} onClick={() => { setVerified(true); setConfirmed(false); }}>
                {verified ? 'Ник проверен' : 'Проверить ник'}
              </button>
              <p>В Preview показан пример; реальная проверка Rantey работает при запуске из Telegram.</p>
            </div>
            {verified && (
              <>
                <div className="player-lookup-result" role="status">
                  <span>Пример ника · Preview</span><strong>Демо-ник</strong><p>Если это не ваш ник, измените ID и проверьте ещё раз.</p>
                </div>
                <label className="id-confirmation">
                  <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />
                  <span className="id-confirmation-copy"><strong>Да, это мой ник и мой аккаунт</strong><p>Заказ можно оформить после подтверждения найденного ника.</p></span>
                </label>
              </>
            )}
            <div className="submit-row">
              <button type="button" className="small-button" disabled={!validId} onClick={() => setCopied(true)}>
                {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'Скопировано' : 'Копировать ID'}
              </button>
              <div className="form-total">
                {cartItems.length > 0 ? `${cartItems.length} ${pluralize(cartItems.length, 'товар', 'товара', 'товаров')} · ${packageCount} ${pluralize(packageCount, 'пакет', 'пакета', 'пакетов')} · ${ucTotal.toLocaleString('ru-RU')} UC` : 'Сначала добавьте пакет'}
                <strong>{cartItems.length > 0 ? rubles(priceTotal) : '—'}</strong>
              </div>
              <button className="primary-button" type="submit" disabled={!cartItems.length || !validId || !verified || !confirmed}>
                Проверить заказ <ArrowRight size={15} />
              </button>
            </div>
            {submitted && <div className="notice success" role="status" style={{ marginTop: 15 }}><Check size={17} /><span><strong>Проверка пройдена</strong>Демо-заказ на {ucTotal.toLocaleString('ru-RU')} UC за {rubles(priceTotal)} проверен. Он не сохранён и не отправлен менеджеру.</span></div>}
          </form>
        </section>
        <footer className="page-footer"><span>SIMBA UC · магазин UC для PUBG Mobile</span><span>03 / 03 · История заказов — в профиле</span></footer>
      </main>
    </div>
  );
}
