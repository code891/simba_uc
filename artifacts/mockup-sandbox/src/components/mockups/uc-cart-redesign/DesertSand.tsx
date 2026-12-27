import { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Check, LockKeyhole, Minus, Plus, ShieldCheck, ShoppingBag, X } from "lucide-react";

const catalog = [
  { amount: 60, price: 85 },
  { amount: 325, price: 300 },
  { amount: 660, price: 450 },
  { amount: 1800, price: 850 },
  { amount: 3850, price: 2100 },
  { amount: 8100, price: 4350 },
  { amount: 16200, price: 8500 },
];

const rubles = (value: number) => `${value.toLocaleString("ru-RU")} ₽`;

export function CartFlow() {
  const [quantities, setQuantities] = useState<Record<number, number>>({});
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [step, setStep] = useState<"player" | "confirm" | "done">("player");
  const [playerId, setPlayerId] = useState("");
  const [verified, setVerified] = useState(false);
  const [ownsAccount, setOwnsAccount] = useState(false);
  const [idError, setIdError] = useState("");

  const lines = useMemo(
    () => catalog.filter((item) => quantities[item.amount] > 0).map((item) => ({ ...item, quantity: quantities[item.amount] })),
    [quantities],
  );
  const count = lines.reduce((sum, item) => sum + item.quantity, 0);
  const total = lines.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const ucTotal = lines.reduce((sum, item) => sum + item.amount * item.quantity, 0);

  const changeQuantity = (amount: number, delta: number) => {
    setQuantities((current) => {
      const nextValue = Math.max(0, Math.min(99, (current[amount] ?? 0) + delta));
      const next = { ...current };
      if (nextValue === 0) delete next[amount];
      else next[amount] = nextValue;
      return next;
    });
  };

  const startCheckout = () => {
    setCartOpen(false);
    setCheckoutOpen(true);
    setStep("player");
  };

  const verifyPlayer = () => {
    if (!/^\d{6,15}$/.test(playerId.trim())) {
      setIdError("Введите ID из 6–15 цифр");
      setVerified(false);
      return;
    }
    setIdError("");
    setVerified(true);
  };

  return (
    <main className="uc-app">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&family=Manrope:wght@500;600;700;800&display=swap');
        * { box-sizing:border-box }
        .uc-app { --ink:#493622; --muted:#8f795e; --clay:#a65332; --clay-dark:#81432d; --dune:#f1dfbf; --paper:#fff9ec; --line:#e7d5b8; min-height:100dvh; color:var(--ink); background:radial-gradient(ellipse at 95% 0%,#ead3a9 0,transparent 36%),radial-gradient(ellipse at 4% 44%,#f4e8d1 0,transparent 40%),#f8f0df; font-family:'DM Sans',sans-serif; padding:0 0 24px; position:relative; overflow-x:hidden; }
        .uc-app button { font:inherit; cursor:pointer; color:inherit; }
        .uc-app button:focus-visible,.uc-app input:focus-visible { outline:3px solid #9f5a35; outline-offset:2px; }
        .uc-top { height:66px; padding:0 15px; display:flex; align-items:center; justify-content:space-between; position:sticky;top:0;z-index:6;border-bottom:1px solid rgba(142,89,50,.16); background:rgba(255,249,236,.93); backdrop-filter:blur(15px); }
        .uc-brand { display:flex; align-items:center; gap:10px; }
        .uc-logo { width:38px;height:38px;object-fit:cover;border-radius:13px;box-shadow:0 4px 11px #80512c2a; }
        .uc-brand-title { font:800 15px/1.05 Manrope,sans-serif; letter-spacing:-.04em; }
        .uc-brand-sub { display:block;margin-top:4px;color:var(--muted);font-size:9px;font-weight:700;letter-spacing:.11em;text-transform:uppercase; }
        .uc-safe { display:flex;align-items:center;gap:5px;color:#796346;font-size:10px;font-weight:700; }
        .uc-safe svg { color:#58724b; }
        .uc-header-cart { min-height:39px;display:flex;align-items:center;gap:7px;padding:0 10px;border:1px solid #dfc39a;border-radius:12px;background:#f7ead0;color:#85482d!important;font-size:10px!important;font-weight:800!important;white-space:nowrap; }
        .uc-header-cart strong { color:#583a26;font-size:10px; }
        .uc-header-cart:disabled { color:#796346!important;cursor:default; }
        .uc-main { max-width:560px;margin:0 auto;padding:17px 16px 25px; }
        .uc-welcome { position:relative;overflow:hidden;padding:19px 18px 18px;border-radius:22px;background:linear-gradient(116deg,#ead2a6,#f1dfbd 62%,#e8cba1 100%); }
        .uc-welcome:after { content:"";position:absolute;width:174px;height:174px;border:1px solid #a8673d44;border-radius:50%;right:-93px;top:-85px;box-shadow:0 0 0 18px #9b633010,0 0 0 38px #9b63300c; }
        .uc-overline { color:#8e4b2e;font-size:9px;font-weight:800;letter-spacing:.16em;text-transform:uppercase; }
        .uc-welcome h1 { margin:8px 0 6px;font:800 24px/1.12 Manrope,sans-serif;letter-spacing:-.055em; }
        .uc-welcome p { max-width:255px;margin:0;color:#644c34;font-size:11px;line-height:1.5; }
        .uc-trust-row { display:flex;gap:7px;margin-top:13px; }
        .uc-trust-chip { display:flex;align-items:center;gap:5px;padding:6px 8px;border:1px solid #fff9e68c;border-radius:999px;background:#fff9e6a8;color:#65482f;font-size:9px;font-weight:700; }
        .uc-heading { display:flex;align-items:end;justify-content:space-between;margin:22px 2px 12px; }
        .uc-heading h2 { margin:0;font:800 17px/1.15 Manrope,sans-serif;letter-spacing:-.04em; }
        .uc-heading p { margin:4px 0 0;color:var(--muted);font-size:10px; }
        .uc-mini-count { color:#8f7657;font-size:9px;font-weight:800;letter-spacing:.12em; }
        .uc-grid { display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px; }
        .uc-card { min-width:0;position:relative;overflow:hidden;padding:9px;border:1px solid #e7d7bd;border-radius:18px;background:rgba(255,250,238,.91);box-shadow:0 5px 16px #76552d0d;transition:transform .18s ease,border-color .18s ease,box-shadow .18s ease;animation:uc-in .32s ease both; }
        .uc-card:nth-child(2){animation-delay:.03s}.uc-card:nth-child(3){animation-delay:.06s}.uc-card:nth-child(4){animation-delay:.09s}.uc-card:nth-child(5){animation-delay:.12s}.uc-card:nth-child(6){animation-delay:.15s}.uc-card:nth-child(7){animation-delay:.18s}
        .uc-card.has-qty { border-color:#b97750;box-shadow:0 5px 17px #9d5e311b; }
        .uc-product-art { display:grid;place-items:center;position:relative;overflow:hidden;aspect-ratio:1.58;border-radius:12px;background:linear-gradient(145deg,#f0dfbd,#e9d0a7); }
        .uc-product-art img { width:100%;height:100%;object-fit:contain;mix-blend-mode:multiply; }
        .uc-art-label { position:absolute;left:8px;top:7px;padding:4px 6px;border-radius:7px;background:#fff8e8e0;color:#85492e;font-size:8px;font-weight:800;letter-spacing:.06em; }
        .uc-card-copy { display:flex;justify-content:space-between;align-items:center;gap:5px;padding:9px 2px 8px; }
        .uc-amount { font:800 15px/1 Manrope,sans-serif;letter-spacing:-.05em;white-space:nowrap; }
        .uc-price { color:#87462c;font-size:11px;font-weight:800;white-space:nowrap; }
        .uc-add { width:100%;height:34px;display:flex;align-items:center;justify-content:center;gap:6px;border:1px solid #dec39e;border-radius:11px;background:#f8ecd5;color:#85482d!important;font-size:10px!important;font-weight:800!important;transition:background .16s ease,transform .16s ease; }
        .uc-add:active,.uc-stepper:active,.uc-basket:active { transform:scale(.97); }
        .uc-add.is-added { border-color:#9c5031;background:#9c5031;color:#fff9ec!important; }
        .uc-added-inline { display:flex;align-items:center;justify-content:space-between;gap:6px; }
        .uc-stepper { width:32px;height:30px;display:grid;place-items:center;border:1px solid #e2ceb0;border-radius:10px;background:#fff8e9;color:#795034!important; }
        .uc-qty { min-width:20px;text-align:center;font-size:11px;font-weight:800;font-variant-numeric:tabular-nums; }
        .uc-footnote { display:flex;align-items:center;gap:7px;margin:14px 3px 0;color:#827055;font-size:9px;line-height:1.4; }
        .uc-footnote svg { flex:0 0 auto;color:#58724b; }
        .uc-scrim { position:fixed;z-index:10;inset:0;background:#34271978;backdrop-filter:blur(3px);animation:uc-fade .18s ease; }
        .uc-sheet { position:fixed;z-index:11;left:0;right:0;bottom:0;max-height:min(88dvh,740px);overflow:auto;padding:9px 17px calc(19px + env(safe-area-inset-bottom));border-radius:24px 24px 0 0;background:var(--paper);box-shadow:0 -12px 40px #49351f2b;animation:uc-rise .24s cubic-bezier(.2,.75,.25,1); }
        .uc-sheet-inner { max-width:530px;margin:0 auto; }
        .uc-grabber { width:34px;height:4px;margin:0 auto 14px;border-radius:99px;background:#dfccb0; }
        .uc-sheet-head { display:flex;justify-content:space-between;align-items:flex-start;gap:15px;margin-bottom:15px; }
        .uc-sheet-head h2 { margin:3px 0 0;font:800 21px/1.1 Manrope,sans-serif;letter-spacing:-.05em; }
        .uc-sheet-head p { margin:5px 0 0;color:var(--muted);font-size:10px; }
        .uc-close { width:34px;height:34px;display:grid;place-items:center;border:1px solid var(--line);border-radius:11px;background:#fff8e9; }
        .uc-cart-list { border-top:1px solid var(--line); }
        .uc-cart-item { display:grid;grid-template-columns:44px minmax(0,1fr) auto;align-items:center;gap:10px;padding:11px 0;border-bottom:1px solid var(--line); }
        .uc-cart-thumb { width:44px;height:44px;border-radius:12px;object-fit:cover;background:#eddbb8;mix-blend-mode:multiply; }
        .uc-cart-info strong { display:block;font-size:12px; }
        .uc-cart-info span { display:block;margin-top:3px;color:var(--muted);font-size:9px; }
        .uc-cart-right { display:grid;justify-items:end;gap:7px; }
        .uc-cart-right strong { color:#87462c;font-size:11px; }
        .uc-cart-qty { display:flex;align-items:center;gap:8px; }
        .uc-cart-qty .uc-stepper { width:27px;height:27px;border-radius:9px; }
        .uc-summary { display:flex;justify-content:space-between;align-items:center;margin:12px 0 13px;padding:11px 12px;border-radius:13px;background:#f1e2c8; }
        .uc-summary span { color:#705538;font-size:10px; }
        .uc-summary strong { font:800 15px Manrope,sans-serif; }
        .uc-primary { width:100%;min-height:48px;display:flex;align-items:center;justify-content:center;gap:9px;border:0;border-radius:14px;background:#965032;color:#fff9ec!important;font-size:12px!important;font-weight:800!important;box-shadow:0 6px 16px #75442930;transition:transform .16s ease,opacity .16s ease; }
        .uc-primary:disabled { opacity:.46;box-shadow:none;cursor:not-allowed; }
        .uc-empty { padding:23px 12px;text-align:center;border:1px dashed #d9c29f;border-radius:16px;background:#fff8e9; }
        .uc-empty-mark { width:45px;height:45px;margin:0 auto 9px;display:grid;place-items:center;border-radius:15px;background:#efe0c2;color:#875034; }
        .uc-empty strong { display:block;font-size:13px; }
        .uc-empty p { margin:5px auto 13px;color:var(--muted);font-size:10px;line-height:1.5; }
        .uc-text-button { min-height:38px;padding:0 13px;border:1px solid #dfc39a;border-radius:11px;background:#f8ecd5;color:#85482d!important;font-size:10px!important;font-weight:800!important; }
        .uc-progress { display:grid;grid-template-columns:1fr 1fr;gap:5px;margin:1px 0 16px; }
        .uc-progress span { height:4px;border-radius:99px;background:#e9d9be; }
        .uc-progress span.active { background:#9c5031; }
        .uc-field-label { display:block;margin:0 0 7px;color:#70513a;font-size:10px;font-weight:800; }
        .uc-player-input { width:100%;height:49px;padding:0 14px;border:1px solid #ddc6a3;border-radius:13px;background:#fffdf7;color:var(--ink);font-size:15px;font-weight:700;letter-spacing:.04em; }
        .uc-input-wrap { display:flex;gap:8px; }
        .uc-verify { min-width:103px;padding:0 11px;border:1px solid #dec39f;border-radius:13px;background:#f2e2c8;color:#82472e!important;font-size:10px!important;font-weight:800!important; }
        .uc-help { margin:7px 1px 13px;color:#826f54;font-size:9px; }
        .uc-error { margin:7px 0 0;color:#a1322c;font-size:10px;font-weight:700; }
        .uc-verified { display:flex;align-items:center;gap:10px;margin:13px 0 2px;padding:12px;border:1px solid #bdcbb0;border-radius:14px;background:#eef2e6;animation:uc-in .22s ease; }
        .uc-verified-mark { width:34px;height:34px;flex:0 0 auto;display:grid;place-items:center;border-radius:11px;background:#dce7d1;color:#42643c; }
        .uc-verified small { display:block;color:#58734f;font-size:8px;font-weight:800;letter-spacing:.1em;text-transform:uppercase; }
        .uc-verified strong { display:block;margin-top:3px;color:#365536;font:800 14px Manrope,sans-serif; }
        .uc-confirm-card { display:grid;grid-template-columns:20px 1fr;gap:10px;align-items:start;margin:14px 0;padding:12px;border:1px solid #e5d3b6;border-radius:14px;background:#fff8e9;cursor:pointer; }
        .uc-check { width:19px;height:19px;display:grid;place-items:center;margin-top:1px;border:1.5px solid #bca484;border-radius:6px;background:#fffdf7; }
        .uc-check.checked { border-color:#965032;background:#965032;color:#fff9ec; }
        .uc-confirm-card strong { display:block;font-size:10px;line-height:1.35; }
        .uc-confirm-card small { display:block;margin-top:4px;color:#806e55;font-size:9px;line-height:1.4; }
        .uc-order-preview { display:flex;align-items:center;justify-content:space-between;gap:10px;margin:0 0 12px;padding:11px 12px;border-radius:13px;background:#f1e2c8; }
        .uc-order-preview span { color:#705538;font-size:9px; }
        .uc-order-preview strong { font-size:11px; }
        .uc-step-title { display:flex;align-items:center;gap:8px; }
        .uc-back { display:grid;place-items:center;width:32px;height:32px;border:1px solid var(--line);border-radius:10px;background:#fff8e9; }
        .uc-note { margin:9px 2px 0;text-align:center;color:#826f54;font-size:8px;line-height:1.45; }
        .uc-success { padding:18px 5px 5px;text-align:center;animation:uc-in .24s ease; }
        .uc-success-icon { width:57px;height:57px;margin:0 auto 12px;display:grid;place-items:center;border-radius:20px;background:#dce7d1;color:#42643c; }
        .uc-success h3 { margin:0;font:800 20px Manrope,sans-serif;letter-spacing:-.04em; }
        .uc-success p { max-width:280px;margin:7px auto 17px;color:#806e55;font-size:10px;line-height:1.5; }
        @keyframes uc-rise { from{transform:translateY(26px);opacity:.7}to{transform:translateY(0);opacity:1} }
        @keyframes uc-fade { from{opacity:0}to{opacity:1} }
        @keyframes uc-in { from{opacity:0;transform:translateY(5px)}to{opacity:1;transform:translateY(0)} }
        @media (min-width:520px) { .uc-main{padding-top:22px}.uc-grid{gap:12px}.uc-card{padding:11px}.uc-product-art{aspect-ratio:1.72}.uc-welcome{padding:23px 22px}.uc-welcome h1{font-size:27px} }
        @media (prefers-reduced-motion:reduce) { *,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;scroll-behavior:auto!important;transition-duration:.01ms!important} }
      `}</style>

      <header className="uc-top">
        <div className="uc-brand">
          <img className="uc-logo" src="/__mockup/images/uc-products/simba-logo.webp" alt="SIMBA UC" />
          <div><div className="uc-brand-title">SIMBA UC</div><span className="uc-brand-sub">PUBG Mobile</span></div>
        </div>
        <button className="uc-header-cart" type="button" onClick={() => setCartOpen(true)} disabled={count === 0} aria-label={count ? `Открыть корзину, ${rubles(total)}` : "Корзина пока пуста"}>
          <ShoppingBag size={15} /> {count ? <><span>{count} пак.</span><strong>{rubles(total)}</strong></> : <span>Корзина · 0</span>}
        </button>
      </header>

      <section className="uc-main">
        <div className="uc-welcome">
          <div className="uc-overline">Пополнение PUBG Mobile</div>
          <h1>Выберите UC</h1>
          <p>Соберите корзину из нескольких пакетов. Игровой ID понадобится только при оформлении.</p>
          <div className="uc-trust-row">
            <span className="uc-trust-chip"><LockKeyhole size={11} /> Безопасная проверка ID</span>
            <span className="uc-trust-chip">Быстро и просто</span>
          </div>
        </div>

        <div className="uc-heading">
          <div><h2>Пакеты UC</h2><p>Выберите один или несколько</p></div>
          <span className="uc-mini-count">7 ПАКЕТОВ</span>
        </div>

        <div className="uc-grid">
          {catalog.map((item) => {
            const quantity = quantities[item.amount] ?? 0;
            return (
              <article className={`uc-card${quantity ? " has-qty" : ""}`} key={item.amount}>
                <div className="uc-product-art">
                  <img src={`/__mockup/images/uc-products/${item.amount}.webp`} alt={`${item.amount.toLocaleString("ru-RU")} UC`} />
                  <span className="uc-art-label">PUBG MOBILE</span>
                </div>
                <div className="uc-card-copy">
                  <span className="uc-amount">{item.amount.toLocaleString("ru-RU")} UC</span>
                  <span className="uc-price">{rubles(item.price)}</span>
                </div>
                {quantity === 0 ? (
                  <button className="uc-add" type="button" onClick={() => changeQuantity(item.amount, 1)} aria-label={`Добавить пакет ${item.amount} UC`}>
                    <Plus size={14} /> Добавить
                  </button>
                ) : (
                  <div className="uc-added-inline">
                    <button className="uc-stepper" type="button" onClick={() => changeQuantity(item.amount, -1)} aria-label={`Уменьшить ${item.amount} UC`}><Minus size={13} /></button>
                    <span className="uc-qty">{quantity}</span>
                    <button className="uc-stepper" type="button" onClick={() => changeQuantity(item.amount, 1)} aria-label={`Увеличить ${item.amount} UC`}><Plus size={13} /></button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
        <p className="uc-footnote"><ShieldCheck size={13} /> Никнейм и ID можно проверить перед подтверждением. Это демо-покупка.</p>
      </section>

      {cartOpen && (
        <>
          <button className="uc-scrim" aria-label="Закрыть корзину" onClick={() => setCartOpen(false)} />
          <section className="uc-sheet" role="dialog" aria-modal="true" aria-label="Корзина">
            <div className="uc-sheet-inner">
              <div className="uc-grabber" />
              <div className="uc-sheet-head">
                <div><div className="uc-overline">Ваш выбор</div><h2>Корзина</h2><p>Количество каждого пакета можно изменить</p></div>
                <button className="uc-close" type="button" onClick={() => setCartOpen(false)} aria-label="Закрыть"><X size={17} /></button>
              </div>
              {lines.length === 0 ? (
                <div className="uc-empty"><div className="uc-empty-mark"><ShoppingBag size={20} /></div><strong>Корзина пуста</strong><p>Вернитесь в каталог, чтобы добавить пакеты UC.</p><button className="uc-text-button" type="button" onClick={() => setCartOpen(false)}>К пакетам UC</button></div>
              ) : (
                <>
                  <div className="uc-cart-list">
                    {lines.map((line) => (
                      <div className="uc-cart-item" key={line.amount}>
                        <img className="uc-cart-thumb" src={`/__mockup/images/uc-products/${line.amount}.webp`} alt="" />
                        <div className="uc-cart-info"><strong>{line.amount.toLocaleString("ru-RU")} UC</strong><span>{rubles(line.price)} за пакет</span></div>
                        <div className="uc-cart-right"><strong>{rubles(line.price * line.quantity)}</strong><div className="uc-cart-qty">
                          <button className="uc-stepper" type="button" onClick={() => changeQuantity(line.amount, -1)} aria-label="Уменьшить количество"><Minus size={12} /></button><span className="uc-qty">{line.quantity}</span><button className="uc-stepper" type="button" onClick={() => changeQuantity(line.amount, 1)} aria-label="Увеличить количество"><Plus size={12} /></button>
                        </div></div>
                      </div>
                    ))}
                  </div>
                  <div className="uc-summary"><span>{ucTotal.toLocaleString("ru-RU")} UC · {count} {count === 1 ? "пакет" : "пакета"}</span><strong>{rubles(total)}</strong></div>
                  <button className="uc-primary" type="button" onClick={startCheckout}>Продолжить к проверке ID <ArrowRight size={15} /></button>
                  <p className="uc-note">ID вводится один раз. Сейчас заказ не создаётся и оплата не выполняется.</p>
                </>
              )}
            </div>
          </section>
        </>
      )}

      {checkoutOpen && (
        <>
          <button className="uc-scrim" aria-label="Закрыть оформление" onClick={() => setCheckoutOpen(false)} />
          <section className="uc-sheet" role="dialog" aria-modal="true" aria-label="Оформление покупки">
            <div className="uc-sheet-inner">
              <div className="uc-grabber" />
              {step === "done" ? (
                <div className="uc-success">
                  <div className="uc-success-icon"><Check size={26} /></div>
                  <div className="uc-overline">Демо завершено</div>
                  <h3>Всё проверено</h3>
                  <p>Покупка не отправлена и не оплачена. Это только визуальный прототип SIMBA UC.</p>
                  <button className="uc-primary" type="button" onClick={() => setCheckoutOpen(false)}>Вернуться в каталог <Check size={15} /></button>
                </div>
              ) : (
                <>
                  <div className="uc-sheet-head">
                    {step === "confirm" && <button className="uc-back" type="button" onClick={() => setStep("player")} aria-label="Назад"><ArrowLeft size={16} /></button>}
                    <div style={{ flex: 1 }}><div className="uc-overline">Заказ · демо режим</div><h2>{step === "player" ? "Проверка игрока" : "Подтвердите аккаунт"}</h2><p>{step === "player" ? "Один раз укажите ID PUBG Mobile" : "Сверьте никнейм перед продолжением"}</p></div>
                    <button className="uc-close" type="button" onClick={() => setCheckoutOpen(false)} aria-label="Закрыть"><X size={17} /></button>
                  </div>
                  <div className="uc-progress"><span className="active" /><span className={step === "confirm" ? "active" : ""} /></div>
                  {step === "player" ? (
                    <>
                      <label className="uc-field-label" htmlFor="uc-player-id">Игровой ID</label>
                      <div className="uc-input-wrap">
                        <input id="uc-player-id" className="uc-player-input" inputMode="numeric" autoComplete="off" maxLength={15} placeholder="Например, 5128047391" value={playerId} onChange={(event) => { setPlayerId(event.target.value.replace(/\D/g, "")); setVerified(false); setIdError(""); }} />
                        <button className="uc-verify" type="button" onClick={verifyPlayer} disabled={!playerId.trim()}>Проверить</button>
                      </div>
                      <p className="uc-help">Найдите ID в профиле PUBG Mobile. Только цифры, 6–15 знаков.</p>
                      {idError && <p className="uc-error" role="alert">{idError}</p>}
                      {verified && <div className="uc-verified" role="status"><span className="uc-verified-mark"><Check size={16} /></span><span><small>Никнейм найден · демо</small><strong>Rantey_77</strong></span></div>}
                      <button className="uc-primary" type="button" disabled={!verified} onClick={() => { setStep("confirm"); setOwnsAccount(false); }}>Проверить заказ <ArrowRight size={15} /></button>
                      <p className="uc-note">Проверка демонстрационная: никакой запрос не отправляется.</p>
                    </>
                  ) : (
                    <>
                      <div className="uc-verified"><span className="uc-verified-mark"><Check size={16} /></span><span><small>Подтверждённый никнейм</small><strong>Rantey_77</strong></span></div>
                      <label className="uc-confirm-card">
                        <span className={`uc-check${ownsAccount ? " checked" : ""}`}>{ownsAccount && <Check size={13} />}</span>
                        <span><strong>Да, это мой никнейм и мой аккаунт</strong><small>Проверьте профиль: UC будет зачислено на указанный игровой ID.</small></span>
                        <input type="checkbox" checked={ownsAccount} onChange={(event) => setOwnsAccount(event.target.checked)} style={{ position: "absolute", opacity: 0, pointerEvents: "none" }} />
                      </label>
                      <div className="uc-order-preview"><span>{ucTotal.toLocaleString("ru-RU")} UC · {count} пакета</span><strong>{rubles(total)}</strong></div>
                      <button className="uc-primary" type="button" disabled={!ownsAccount} onClick={() => setStep("done")}>Подтвердить демо-покупку <ArrowRight size={15} /></button>
                      <p className="uc-note">Финальная кнопка ничего не покупает: заказ не создаётся, деньги не списываются.</p>
                    </>
                  )}
                </>
              )}
            </div>
          </section>
        </>
      )}
    </main>
  );
}
