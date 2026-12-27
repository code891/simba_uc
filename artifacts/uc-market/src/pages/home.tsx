import { useEffect, useState } from 'react';
import { useForm, type SubmitHandler } from 'react-hook-form';
import { useQueryClient } from '@tanstack/react-query';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { ArrowLeft, ArrowRight, Check, CircleHelp, Copy, Gem, Minus, Plus, RefreshCw, ShieldCheck, ShoppingBag, X } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import {
  Dialog,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  getGetUcProfileQueryKey,
  getListUcOrdersQueryKey,
  useCreateUcOrder,
  useGetUcProfile,
  useLookupUcPlayer,
  useListUcProducts,
  type UcPlayerLookupResult,
  type UcProduct,
} from '@workspace/api-client-react';

const rubles = (value: number) =>
  new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(value) + ' ₽';

const pluralize = (count: number, one: string, few: string, many: string) => {
  const lastTwo = count % 100;
  const last = count % 10;
  if (lastTwo >= 11 && lastTwo <= 14) return many;
  if (last === 1) return one;
  if (last >= 2 && last <= 4) return few;
  return many;
};

type PurchaseFormValues = {
  playerId: string;
  idConfirmed: boolean;
};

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
  quantity,
  onAdd,
}: {
  product: UcProduct;
  quantity: number;
  onAdd: () => void;
}) {
  const imageUrl = product.imageUrl ?? defaultProductImages[product.ucAmount];

  return (
    <article className={`product-card${quantity > 0 ? ' selected' : ''}`} data-testid={`card-product-${product.id}`}>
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
        className={`select-product${quantity > 0 ? ' chosen' : ''}`}
        type="button"
        onClick={onAdd}
        disabled={product.priceRub === null || quantity >= 99}
        data-testid={`button-add-product-${product.id}`}
      >
        {product.priceRub === null ? 'Цена не указана' : <><Plus size={14} /> Добавить{quantity > 0 ? ` · ${quantity} в корзине` : ''}</>}
      </button>
    </article>
  );
}

export default function HomePage({ previewMode = false }: { previewMode?: boolean }) {
  const queryClient = useQueryClient();
  const productsQuery = useListUcProducts();
  const profileQuery = useGetUcProfile({
    query: { enabled: !previewMode, queryKey: getGetUcProfileQueryKey() },
  });
  const createOrder = useCreateUcOrder();
  const playerLookup = useLookupUcPlayer();
  const products = [...(productsQuery.data ?? [])]
    .filter((product) => product.active)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [checkoutStep, setCheckoutStep] = useState<'player' | 'confirm' | 'success'>('player');
  const form = useForm<PurchaseFormValues>({
    mode: 'onSubmit',
    defaultValues: { playerId: '', idConfirmed: false },
  });
  const playerId = form.watch('playerId');
  const idConfirmed = form.watch('idConfirmed');
  const [lookupResult, setLookupResult] = useState<UcPlayerLookupResult | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string; managerLink?: string } | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    const savedPlayerId = profileQuery.data?.savedPlayerId;
    if (savedPlayerId && !form.getValues('playerId')) {
      form.setValue('playerId', savedPlayerId);
    }
  }, [form, profileQuery.data?.savedPlayerId]);
  const cartItems = products
    .filter((product) => (cart[product.id] ?? 0) > 0)
    .map((product) => ({ product, quantity: cart[product.id] ?? 0 }));
  const cartPackageCount = cartItems.reduce((sum, item) => sum + item.quantity, 0);
  const cartUcTotal = cartItems.reduce((sum, item) => sum + item.product.ucAmount * item.quantity, 0);
  const cartPriceTotal = cartItems.reduce((sum, item) => sum + (item.product.priceRub ?? 0) * item.quantity, 0);
  const changeCartQuantity = (productId: string, amount: number) => {
    setCart((current) => {
      const nextQuantity = Math.min(99, (current[productId] ?? 0) + amount);
      const next = { ...current };
      if (nextQuantity <= 0) delete next[productId];
      else next[productId] = nextQuantity;
      return next;
    });
    setFeedback(null);
  };
  const validPlayerId = /^\d{6,15}$/.test(playerId.trim());
  const lookupMatchesCurrentId = lookupResult?.playerId === playerId.trim();
  const readyToOrder = Boolean(
    cartItems.length > 0 &&
    cartItems.every((item) => item.product.priceRub !== null) &&
    validPlayerId &&
    lookupMatchesCurrentId &&
    idConfirmed &&
    !playerLookup.isPending &&
    !createOrder.isPending,
  );

  const verifyPlayerId = () => {
    if (!validPlayerId) {
      void form.trigger('playerId');
      return;
    }
    setLookupResult(null);
    form.setValue('idConfirmed', false);
    setFeedback(null);
    if (previewMode) {
      setLookupResult({
        playerId: playerId.trim(),
        nickname: 'Демо-ник',
        verificationToken: 'preview-only',
      });
      return;
    }
    playerLookup.mutate(
      { data: { playerId: playerId.trim() } },
      {
        onSuccess: (result) => {
          setLookupResult(result);
          setFeedback(null);
        },
        onError: (error) => {
          const status = (error as { status?: number }).status;
          const text =
            status === 404
              ? 'Игрок с таким ID не найден. Проверьте цифры в профиле PUBG Mobile.'
              : status === 429
                ? 'Лимит проверок исчерпан. Попробуйте позже.'
                : 'Сервис проверки временно недоступен. Попробуйте позже.';
          setFeedback({ kind: 'error', text });
        },
      },
    );
  };

  const startCheckout = () => {
    setCartOpen(false);
    setCheckoutStep('player');
    setCheckoutOpen(true);
    setFeedback(null);
  };

  const closeCheckout = () => {
    setCheckoutOpen(false);
    if (checkoutStep === 'success') {
      setCheckoutStep('player');
      setFeedback(null);
    }
  };

  const submitOrder: SubmitHandler<PurchaseFormValues> = ({ playerId: submittedPlayerId, idConfirmed: confirmed }) => {
    if (cartItems.length === 0 || !readyToOrder || !confirmed || !lookupMatchesCurrentId || !lookupResult) return;
    setFeedback(null);
    if (previewMode) {
      setFeedback({
        kind: 'success',
        text: `Демо-заказ на ${cartUcTotal.toLocaleString('ru-RU')} UC · ${cartPackageCount} ${pluralize(cartPackageCount, 'пакет', 'пакета', 'пакетов')} за ${rubles(cartPriceTotal)} проверен. Он не сохранён и не отправлен менеджеру.`,
      });
      setCheckoutStep('success');
      return;
    }
    createOrder.mutate(
      {
        data: {
          items: cartItems.map(({ product, quantity }) => ({ productId: product.id, quantity })),
          playerId: submittedPlayerId.trim(),
          verificationToken: lookupResult.verificationToken,
        },
      },
      {
        onSuccess: (result) => {
          setFeedback({
            kind: 'success',
            text: `Заказ ${result.order.id.slice(0, 8)} на ${result.order.ucAmount.toLocaleString('ru-RU')} UC за ${rubles(result.order.priceRub)} создан. Оплатите его в течение 15 минут и перейдите в чат с менеджером.`,
            managerLink: result.managerLink,
          });
          setCart({});
          setLookupResult(null);
          form.setValue('idConfirmed', false);
          setCheckoutStep('success');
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
    <main className="content catalog-content" data-testid="page-catalog">
      <section className="hero" aria-labelledby="catalog-title">
        <div className="hero-copy">
          <span className="eyebrow">PUBG MOBILE · UC</span>
          <h1 id="catalog-title">Выберите UC</h1>
          <p>Соберите заказ из нескольких пакетов. Игровой ID понадобится только при оформлении.</p>
        </div>
      </section>

      <div className="catalog-cart-access">
        <button
          className="catalog-cart-button"
          type="button"
          onClick={() => setCartOpen(true)}
          disabled={cartItems.length === 0}
          aria-label={cartItems.length > 0
            ? `Открыть корзину: ${cartPackageCount} ${pluralize(cartPackageCount, 'пакет', 'пакета', 'пакетов')} на ${rubles(cartPriceTotal)}`
            : 'Корзина пока пуста'}
          data-testid="button-open-cart"
        >
          <span className="catalog-cart-icon"><ShoppingBag size={17} aria-hidden="true" /></span>
          <span className="catalog-cart-copy">
            <span>Корзина</span>
            <strong>{cartItems.length > 0 ? `${cartPackageCount} ${pluralize(cartPackageCount, 'пакет', 'пакета', 'пакетов')}` : 'Пока пуста'}</strong>
          </span>
          {cartItems.length > 0 && <strong className="catalog-cart-total">{rubles(cartPriceTotal)}</strong>}
          <ArrowRight size={16} aria-hidden="true" />
        </button>
      </div>

      <div className="section-heading">
        <div>
          <span className="eyebrow">Каталог</span>
          <h2>Пакеты UC</h2>
          <p>Добавляйте одинаковые или разные пакеты — количество можно изменить в корзине.</p>
        </div>
        <span className="section-kicker">{products.length} пакетов</span>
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
              quantity={cart[product.id] ?? 0}
              onAdd={() => changeCartQuantity(product.id, 1)}
            />
          ))}
        </div>
      )}

      <p className="catalog-trust-note">
        <ShieldCheck size={14} aria-hidden="true" />
        Никнейм и игровой ID проверяются перед созданием заказа.
      </p>

      <footer className="page-footer">
        <span>SIMBA UC · магазин UC для PUBG Mobile</span>
        <span>История заказов — в профиле</span>
      </footer>

      <Form {...form}>
        <Dialog open={cartOpen} onOpenChange={setCartOpen}>
          <DialogPortal>
            <DialogOverlay className="order-flow-overlay" />
            <DialogPrimitive.Content className="order-flow-sheet" data-testid="dialog-cart">
              <div className="order-flow-inner">
                <div className="order-flow-grabber" aria-hidden="true" />
                <header className="order-flow-heading">
                  <div>
                    <span className="eyebrow">Ваш выбор</span>
                    <DialogTitle className="order-flow-title">Корзина</DialogTitle>
                    <DialogDescription className="order-flow-description">Измените количество или вернитесь за другими пакетами.</DialogDescription>
                  </div>
                  <DialogPrimitive.Close className="order-flow-close" aria-label="Закрыть корзину" data-testid="button-close-cart">
                    <X size={17} aria-hidden="true" />
                  </DialogPrimitive.Close>
                </header>

                {cartItems.length === 0 ? (
                  <div className="order-flow-empty" data-testid="state-empty-cart">
                    <span className="order-flow-empty-icon"><ShoppingBag size={20} aria-hidden="true" /></span>
                    <strong>Корзина пуста</strong>
                    <p>Вернитесь в каталог и добавьте нужные пакеты UC.</p>
                    <button type="button" className="small-button" onClick={() => setCartOpen(false)} data-testid="button-back-to-catalog">
                      К пакетам UC
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="order-flow-cart-list">
                      {cartItems.map(({ product, quantity }) => {
                        const imageUrl = product.imageUrl ?? defaultProductImages[product.ucAmount];
                        return (
                          <div className="order-flow-cart-row" key={product.id} data-testid={`cart-line-${product.id}`}>
                            {imageUrl && (
                              <img
                                className="order-flow-cart-image"
                                src={imageUrl}
                                alt=""
                                onError={(event) => { event.currentTarget.style.display = 'none'; }}
                              />
                            )}
                            <div className="order-flow-cart-product">
                              <strong>{product.ucAmount.toLocaleString('ru-RU')} UC</strong>
                              <span>{rubles(product.priceRub ?? 0)} за пакет</span>
                            </div>
                            <div className="order-flow-cart-controls">
                              <strong>{rubles((product.priceRub ?? 0) * quantity)}</strong>
                              <div className="order-flow-stepper" aria-label={`Количество пакетов ${product.ucAmount} UC`}>
                                <button
                                  type="button"
                                  className="order-flow-step-button"
                                  onClick={() => changeCartQuantity(product.id, -1)}
                                  aria-label={`Уменьшить количество ${product.ucAmount} UC`}
                                  data-testid={`button-decrease-cart-${product.id}`}
                                >
                                  <Minus size={13} aria-hidden="true" />
                                </button>
                                <span data-testid={`text-cart-quantity-${product.id}`}>{quantity}</span>
                                <button
                                  type="button"
                                  className="order-flow-step-button"
                                  onClick={() => changeCartQuantity(product.id, 1)}
                                  disabled={quantity >= 99}
                                  aria-label={`Увеличить количество ${product.ucAmount} UC`}
                                  data-testid={`button-increase-cart-${product.id}`}
                                >
                                  <Plus size={13} aria-hidden="true" />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="order-flow-total">
                      <span>{cartUcTotal.toLocaleString('ru-RU')} UC · {cartPackageCount} {pluralize(cartPackageCount, 'пакет', 'пакета', 'пакетов')}</span>
                      <strong>{rubles(cartPriceTotal)}</strong>
                    </div>
                    <div className="order-flow-actions">
                      <button type="button" className="order-flow-secondary" onClick={() => setCartOpen(false)} data-testid="button-add-more-products">
                        Добавить ещё
                      </button>
                      <button type="button" className="primary-button" onClick={startCheckout} data-testid="button-cart-continue">
                        К проверке ID <ArrowRight size={15} aria-hidden="true" />
                      </button>
                    </div>
                    <p className="order-flow-note">Игровой ID укажете один раз на следующем шаге.</p>
                  </>
                )}
              </div>
            </DialogPrimitive.Content>
          </DialogPortal>
        </Dialog>

        <Dialog
          open={checkoutOpen}
          onOpenChange={(open) => {
            if (open) setCheckoutOpen(true);
            else if (!createOrder.isPending) closeCheckout();
          }}
        >
          <DialogPortal>
            <DialogOverlay className="order-flow-overlay" />
            <DialogPrimitive.Content className="order-flow-sheet checkout-flow-sheet" data-testid="dialog-order-checkout">
              <div className="order-flow-inner">
                <div className="order-flow-grabber" aria-hidden="true" />

                {checkoutStep === 'success' ? (
                  <div className="order-flow-success" data-testid="status-order-success">
                    <span className="order-flow-success-icon"><Check size={24} aria-hidden="true" /></span>
                    <span className="eyebrow">{previewMode ? 'Проверка · Preview' : 'Заказ готов'}</span>
                    <DialogTitle className="order-flow-title">{previewMode ? 'Проверка завершена' : 'Заказ создан'}</DialogTitle>
                    <DialogDescription className="order-flow-description">{feedback?.text}</DialogDescription>
                    {feedback?.managerLink && (
                      <a className="primary-button order-flow-manager-link" href={feedback.managerLink} target="_blank" rel="noreferrer" data-testid="link-manager-chat">
                        Написать менеджеру <ArrowRight size={15} aria-hidden="true" />
                      </a>
                    )}
                    <p className="order-flow-note">
                      {previewMode
                        ? 'Предпросмотр не создаёт заказ и не отправляет данные менеджеру.'
                        : 'Заказ ожидает оплаты 15 минут. Перейдите к менеджеру, чтобы завершить покупку.'}
                    </p>
                    <button type="button" className="order-flow-secondary" onClick={closeCheckout} data-testid="button-close-order-success">
                      Вернуться в каталог
                    </button>
                  </div>
                ) : (
                  <>
                    <header className="order-flow-heading">
                      {checkoutStep === 'confirm' && (
                        <button type="button" className="order-flow-back" onClick={() => setCheckoutStep('player')} aria-label="Вернуться к игровому ID" data-testid="button-edit-player-id">
                          <ArrowLeft size={16} aria-hidden="true" />
                        </button>
                      )}
                      <div className="order-flow-heading-copy">
                        <span className="eyebrow">Оформление · шаг {checkoutStep === 'player' ? '1' : '2'} из 2</span>
                        <DialogTitle className="order-flow-title">{checkoutStep === 'player' ? 'Проверка игрока' : 'Подтвердите аккаунт'}</DialogTitle>
                        <DialogDescription className="order-flow-description">
                          {checkoutStep === 'player' ? 'Укажите игровой ID и проверьте найденный ник.' : 'Сверьте никнейм и состав заказа перед созданием.'}
                        </DialogDescription>
                      </div>
                      <DialogPrimitive.Close className="order-flow-close" aria-label="Закрыть оформление" disabled={createOrder.isPending} data-testid="button-close-checkout">
                        <X size={17} aria-hidden="true" />
                      </DialogPrimitive.Close>
                    </header>

                    <div className="order-flow-progress" aria-label={`Шаг ${checkoutStep === 'player' ? '1' : '2'} из 2`}>
                      <span className="active" />
                      <span className={checkoutStep === 'confirm' ? 'active' : ''} />
                    </div>

                    <form className="order-flow-form" onSubmit={form.handleSubmit(submitOrder)}>
                      {checkoutStep === 'player' ? (
                        <>
                          <FormField
                            control={form.control}
                            name="playerId"
                            rules={{ validate: (value) => /^\d{6,15}$/.test(value.trim()) || 'Введите игровой ID: от 6 до 15 цифр.' }}
                            render={({ field }) => (
                              <FormItem className="order-flow-player-field space-y-0">
                                <FormLabel className="order-flow-field-label">Игровой ID PUBG Mobile</FormLabel>
                                <FormControl>
                                  <input
                                    {...field}
                                    className="order-flow-player-input"
                                    onChange={(event) => {
                                      field.onChange(event);
                                      form.setValue('idConfirmed', false, { shouldDirty: true });
                                      form.clearErrors('idConfirmed');
                                      setLookupResult(null);
                                      setCopied(false);
                                      setFeedback(null);
                                    }}
                                    onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); verifyPlayerId(); } }}
                                    placeholder="Введите игровой ID"
                                    minLength={6}
                                    maxLength={15}
                                    autoComplete="off"
                                    inputMode="numeric"
                                    data-testid="input-player-id"
                                  />
                                </FormControl>
                                <FormDescription className="order-flow-help">Укажите от 6 до 15 цифр из профиля игры.</FormDescription>
                                <FormMessage />
                              </FormItem>
                            )}
                          />

                          <div className="order-flow-verify-row">
                            <button
                              type="button"
                              className="small-button"
                              onClick={verifyPlayerId}
                              disabled={!validPlayerId || playerLookup.isPending || lookupMatchesCurrentId}
                              data-testid="button-verify-player-id"
                            >
                              {playerLookup.isPending ? 'Проверяем…' : lookupMatchesCurrentId ? 'Ник проверен' : 'Проверить ник'}
                            </button>
                            <p>{previewMode ? 'В Preview показан пример; реальная проверка работает из Telegram.' : 'ID проверяется через сервис Rantey.'}</p>
                          </div>

                          {lookupMatchesCurrentId && lookupResult && (
                            <div className="order-flow-verified" role="status" data-testid="status-player-lookup">
                              <span className="order-flow-verified-icon"><Check size={16} aria-hidden="true" /></span>
                              <span>
                                <small>{previewMode ? 'Пример ника · Preview' : 'Найденный ник в PUBG Mobile'}</small>
                                <strong>{lookupResult.nickname}</strong>
                              </span>
                            </div>
                          )}

                          {feedback?.kind === 'error' && (
                            <div className="notice error order-flow-feedback" role="alert" data-testid="status-order-error">
                              <CircleHelp size={17} aria-hidden="true" />
                              <span><strong>Не удалось выполнить проверку</strong>{feedback.text}</span>
                            </div>
                          )}

                          <div className="order-flow-actions">
                            <button type="button" className="order-flow-secondary" onClick={() => void copyPlayerId()} disabled={!validPlayerId} data-testid="button-copy-player-id">
                              {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                              {copied ? 'Скопировано' : 'Копировать ID'}
                            </button>
                            <button
                              type="button"
                              className="primary-button"
                              onClick={() => setCheckoutStep('confirm')}
                              disabled={!lookupMatchesCurrentId || playerLookup.isPending}
                              data-testid="button-player-continue"
                            >
                              Проверить заказ <ArrowRight size={15} aria-hidden="true" />
                            </button>
                          </div>
                        </>
                      ) : (
                        <>
                          {lookupResult && (
                            <div className="order-flow-verified" role="status" data-testid="status-confirmed-player">
                              <span className="order-flow-verified-icon"><Check size={16} aria-hidden="true" /></span>
                              <span>
                                <small>Игровой ID · {lookupResult.playerId}</small>
                                <strong>{lookupResult.nickname}</strong>
                              </span>
                            </div>
                          )}

                          <FormField
                            control={form.control}
                            name="idConfirmed"
                            rules={{ validate: (value) => value || 'Подтвердите, что это ваш игровой аккаунт.' }}
                            render={({ field }) => (
                              <FormItem className="order-flow-confirm space-y-0">
                                <FormControl>
                                  <Checkbox
                                    checked={field.value}
                                    onCheckedChange={(checked) => field.onChange(checked === true)}
                                    data-testid="checkbox-confirm-player-id"
                                  />
                                </FormControl>
                                <div className="order-flow-confirm-copy">
                                  <FormLabel>Да, это мой ник и мой аккаунт</FormLabel>
                                  <FormDescription>UC будет зачислено на указанный игровой ID.</FormDescription>
                                  <FormMessage />
                                </div>
                              </FormItem>
                            )}
                          />

                          <div className="order-flow-total order-flow-confirm-total">
                            <span>{cartUcTotal.toLocaleString('ru-RU')} UC · {cartPackageCount} {pluralize(cartPackageCount, 'пакет', 'пакета', 'пакетов')}</span>
                            <strong>{rubles(cartPriceTotal)}</strong>
                          </div>

                          {feedback?.kind === 'error' && (
                            <div className="notice error order-flow-feedback" role="alert" data-testid="status-order-error">
                              <CircleHelp size={17} aria-hidden="true" />
                              <span><strong>Не удалось создать заказ</strong>{feedback.text}</span>
                            </div>
                          )}

                          <div className="order-flow-actions">
                            <button type="button" className="order-flow-secondary" onClick={() => setCheckoutStep('player')} data-testid="button-edit-id">
                              Изменить ID
                            </button>
                            <button className="primary-button" type="submit" disabled={!readyToOrder} data-testid="button-place-order">
                              {createOrder.isPending ? 'Создаём заказ…' : <>Создать заказ <ArrowRight size={15} aria-hidden="true" /></>}
                            </button>
                          </div>
                        </>
                      )}
                    </form>
                  </>
                )}
              </div>
            </DialogPrimitive.Content>
          </DialogPortal>
        </Dialog>
      </Form>
    </main>
  );
}
