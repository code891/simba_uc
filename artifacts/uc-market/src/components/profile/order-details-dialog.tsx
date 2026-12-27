import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { formatPaymentCountdown } from '@/lib/order-payment';
import type { UcOrder } from '@workspace/api-client-react';

const rubles = (value: number) =>
  new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(value) + ' ₽';

const dateLabel = (iso: string) =>
  new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));

function orderStatus(order: UcOrder): string {
  if (order.status === 'paid') return 'Оплачен';
  if (order.status === 'cancelled') return 'Отменён';
  return 'Ожидает оплаты';
}

export function OrderDetailsDialog({
  order,
  now,
  onClose,
}: {
  order: UcOrder | null;
  now: number;
  onClose: () => void;
}) {
  return (
    <Dialog open={Boolean(order)} onOpenChange={(open) => { if (!open) onClose(); }}>
      {order && (
        <DialogContent className="order-detail-dialog" data-testid="dialog-order-details">
          <DialogHeader className="order-detail-dialog-header">
            <span className="eyebrow">Подробности покупки</span>
            <DialogTitle>Заказ · {order.id.slice(0, 8)}</DialogTitle>
            <DialogDescription>Полная информация о покупке и её текущем статусе.</DialogDescription>
          </DialogHeader>
          <dl className="order-detail-grid">
            <div className="order-detail-items">
              <dt>Состав заказа</dt>
              <dd>
                {order.items.map((item) => (
                  <span key={item.productId}>
                    {item.ucAmount.toLocaleString('ru-RU')} UC × {item.quantity} · {rubles(item.priceRub * item.quantity)}
                  </span>
                ))}
              </dd>
            </div>
            <div><dt>Сумма</dt><dd>{rubles(order.priceRub)}</dd></div>
            <div><dt>Игровой ID</dt><dd>{order.playerId}</dd></div>
            <div><dt>Статус</dt><dd>{orderStatus(order)}</dd></div>
            <div><dt>Создан</dt><dd>{dateLabel(order.createdAt)}</dd></div>
            {order.status === 'pending' && (
              <div>
                <dt>Оплатить до</dt>
                <dd>
                  {dateLabel(order.expiresAt)}
                  <span className="order-dialog-countdown">
                    {formatPaymentCountdown(order.expiresAt, now) === '00:00'
                      ? 'Проверяем отмену заказа'
                      : `Осталось ${formatPaymentCountdown(order.expiresAt, now)}`}
                  </span>
                </dd>
              </div>
            )}
            {order.status === 'paid' && order.paidAt && (
              <div><dt>Оплачен</dt><dd>{dateLabel(order.paidAt)}</dd></div>
            )}
            <div className="order-detail-id"><dt>Номер заказа</dt><dd>{order.id}</dd></div>
          </dl>
          <DialogFooter>
            <DialogClose asChild>
              <button type="button" className="small-button" onClick={onClose} data-testid="button-close-order-details">
                Закрыть
              </button>
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
  );
}
