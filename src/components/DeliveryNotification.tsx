import { CheckCircle2, PackageCheck, X } from 'lucide-react';
import type { DeliveryRecord } from '../game/types';

interface DeliveryNotificationProps {
  delivery: DeliveryRecord;
  onDismiss: () => void;
}

export function DeliveryNotification({ delivery, onDismiss }: DeliveryNotificationProps) {
  const itemSummary = delivery.items
    .map((item) => `${item.productName} ×${item.quantity}`)
    .join(', ');

  return (
    <div className="pointer-events-none fixed top-28 left-1/2 -translate-x-1/2 md:top-auto md:left-auto md:translate-x-0 md:bottom-4 md:right-4 z-30 w-[calc(100%-1.5rem)] max-w-sm">
      <div className="cartoon-card pointer-events-auto rounded-2xl overflow-hidden bg-[#fffdf7]">
        <div className="flex items-center justify-between bg-emerald-500 border-b-2 border-slate-800 px-3.5 py-2 text-white">
          <div className="flex items-center gap-2 min-w-0">
            <PackageCheck className="h-4 w-4 shrink-0" />
            <span className="font-display text-sm font-bold truncate">
              WAREHOUSE DELIVERY ARRIVED
            </span>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss delivery notification"
            className="flex h-7 w-7 items-center justify-center rounded-lg bg-white text-slate-900 border-2 border-slate-800 cursor-pointer shrink-0"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="p-3.5 text-slate-900 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-bold text-slate-800 truncate">{delivery.supplierName}</span>
            <span className="flex items-center gap-1 font-bold text-emerald-700 shrink-0">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Delivered</span>
            </span>
          </div>

          <div className="text-xs text-slate-600 font-medium line-clamp-2">{itemSummary}</div>

          <div className="pt-1.5 border-t border-slate-200 flex items-center justify-between text-xs font-bold">
            <span className="font-mono-num text-slate-500">
              {delivery.orderId} · +{delivery.receivedQuantity} units ({delivery.boxesPlaced} box
              {delivery.boxesPlaced === 1 ? '' : 'es'})
            </span>
            <span className="font-mono-num text-slate-900">
              -${delivery.totalCost.toFixed(2)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
