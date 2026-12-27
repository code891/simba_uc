import { useEffect, useState } from 'react';
import { useForm, type SubmitHandler } from 'react-hook-form';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Check, CircleHelp, Copy, Gem, RefreshCw } from 'lucide-react';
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
  const profileQuery = useGetUcProfile({
    query: { enabled: !previewMode, queryKey: getGetUcProfileQueryKey() },
  });
  const createOrder = useCreateUcOrder();
  const playerLookup = useLookupUcPlayer();
  const products = [...(productsQuery.data ?? [])]
    .filter((product) => product.active)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const [selectedId, setSelectedId] = useState('');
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
  const selected = products.find((product) => product.id === selectedId);
  const validPlayerId = /^\d{6,15}$/.test(playerId.trim());
  const lookupMatchesCurrentId = lookupResult?.playerId === playerId.trim();
  const readyToOrder = Boolean(
    selected &&
    selected.priceRub !== null &&
    validPlayerId &&
    lookupMatchesCurrentId &&
    idConfirmed &&
    !playerLookup.isPending &&
    !createOrder.isPending,
  );

  const verifyPlayerId = () => {
    if (!validPlayerId) return;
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

  const submitOrder: SubmitHandler<PurchaseFormValues> = ({ playerId: submittedPlayerId, idConfirmed: confirmed }) => {
    if (!selected || selected.priceRub === null || !validPlayerId || !confirmed || !lookupMatchesCurrentId || !lookupResult) return;
    setFeedback(null);
    if (previewMode) {
      setFeedback({
        kind: 'success',
        text: `Демо-заказ на ${selected.ucAmount.toLocaleString('ru-RU')} UC за ${rubles(selected.priceRub)} проверен. Он не сохранён и не отправлен менеджеру.`,
      });
      return;
    }
    createOrder.mutate(
      {
        data: {
          productId: selected.id,
          playerId: submittedPlayerId.trim(),
          verificationToken: lookupResult.verificationToken,
        },
      },
      {
        onSuccess: (result) => {
          setFeedback({
            kind: 'success',
            text: `Заказ ${result.order.id} создан. Оплатите его в течение 15 минут и перейдите в чат с менеджером, чтобы договориться о получении UC.`,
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
          <h1 id="catalog-title">Пополните UC</h1>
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
          <p>Введите ID из профиля PUBG Mobile, проверьте найденный ник и подтвердите, что это ваш аккаунт.</p>
          <div className="step-row"><span className="step-dot">1</span> Выберите пакет UC</div>
          <div className="step-row"><span className="step-dot">2</span> Укажите игровой ID</div>
          <div className="step-row"><span className="step-dot">3</span> Проверьте ник и подтвердите, что он ваш</div>
          <div className="step-row"><span className="step-dot">4</span> Перейдите к менеджеру</div>
        </div>
        <Form {...form}>
        <form className="purchase-form" onSubmit={form.handleSubmit(submitOrder)}>
          <FormField
            control={form.control}
            name="playerId"
            rules={{ validate: (value) => /^\d{6,15}$/.test(value.trim()) || 'Введите игровой ID цифрами: от 6 до 15 цифр.' }}
            render={({ field }) => (
              <FormItem className="purchase-player-field space-y-0">
                <FormLabel className="field-label">Игровой ID PUBG Mobile</FormLabel>
                <FormControl>
                  <input
                    {...field}
                    className="text-input"
                    onChange={(event) => {
                      field.onChange(event);
                      form.setValue('idConfirmed', false, { shouldDirty: true });
                      form.clearErrors('idConfirmed');
                      setLookupResult(null);
                      setCopied(false);
                      setFeedback(null);
                    }}
                    placeholder="Введите игровой ID"
                    minLength={6}
                    maxLength={15}
                    autoComplete="off"
                    inputMode="numeric"
                    data-testid="input-player-id"
                  />
                </FormControl>
                <FormDescription className="field-help">Укажите от 6 до 15 цифр из профиля игры.</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
          <div className="player-lookup-actions">
            <button
              type="button"
              className="small-button"
              onClick={verifyPlayerId}
              disabled={!validPlayerId || playerLookup.isPending || lookupMatchesCurrentId}
              data-testid="button-verify-player-id"
            >
              {playerLookup.isPending ? 'Проверяем…' : lookupMatchesCurrentId ? 'Ник проверен' : 'Проверить ник'}
            </button>
            <p>
                {previewMode
                  ? 'В Preview показан пример; реальная проверка Rantey работает при запуске из Telegram.'
                : 'При проверке игровой ID передаётся сервису Rantey.'}
            </p>
          </div>
          {lookupMatchesCurrentId && lookupResult && (
            <>
              <div className="player-lookup-result" role="status" data-testid="status-player-lookup">
                <span>{previewMode ? 'Пример ника · Preview' : 'Найденный ник в PUBG Mobile'}</span>
                <strong>{lookupResult.nickname}</strong>
                <p>Если это не ваш ник, измените ID и проверьте ещё раз.</p>
              </div>
              <FormField
                control={form.control}
                name="idConfirmed"
                rules={{ validate: (value) => value || 'Подтвердите, что это ваш игровой аккаунт.' }}
                render={({ field }) => (
                  <FormItem className="id-confirmation space-y-0">
                    <FormControl>
                      <Checkbox
                        checked={field.value}
                        onCheckedChange={(checked) => field.onChange(checked === true)}
                        data-testid="checkbox-confirm-player-id"
                      />
                    </FormControl>
                    <div className="id-confirmation-copy">
                      <FormLabel>Да, это мой ник и мой аккаунт</FormLabel>
                      <FormDescription>Заказ можно оформить после подтверждения найденного ника.</FormDescription>
                      <FormMessage />
                    </div>
                  </FormItem>
                )}
              />
            </>
          )}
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
        </Form>
      </section>

      <footer className="page-footer">
        <span>SIMBA UC · магазин UC для PUBG Mobile</span>
        <span>03 / 03 · История заказов — в профиле</span>
      </footer>
    </main>
  );
}
