'use client';

import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import type { ManagedDeliverySchedule } from '@/lib/delivery/public-schedule';

const DeliveryPriceContext = createContext(false);
const ManagedDeliveryScheduleContext = createContext<ManagedDeliverySchedule | null>(null);
const ServerNowContext = createContext(() => new Date());

/** Server-resolved route setting. Never substitutes for checkout price authority.
 * `serverNow` is the server's clock when the page was rendered. A device clock behind it is corrected, so offered
 * times are ones the server accepts; a clock ahead is left alone, because a cached or restored page carries an older
 * `serverNow` and correcting backwards would offer times that are already too early. */
export function DeliveryPriceProvider({ managed, schedule = null, serverNow, children }: { managed: boolean; schedule?: ManagedDeliverySchedule | null; serverNow?: number; children: ReactNode }) {
  const [offsetMs] = useState(() => serverNow === undefined ? 0 : Math.max(0, serverNow - Date.now()));
  const now = useCallback(() => new Date(Date.now() + offsetMs), [offsetMs]);
  return <DeliveryPriceContext.Provider value={managed}><ManagedDeliveryScheduleContext.Provider value={managed ? schedule : null}><ServerNowContext.Provider value={now}>{children}</ServerNowContext.Provider></ManagedDeliveryScheduleContext.Provider></DeliveryPriceContext.Provider>;
}

export const useManagedDeliveryPrice = () => useContext(DeliveryPriceContext);

/** Public availability only; the server revalidates settings and the selected time. */
export const useManagedDeliverySchedule = () => useContext(ManagedDeliveryScheduleContext);

/** "Now" for computing offered times, corrected for a device clock that runs behind the server. */
export const useServerNow = () => useContext(ServerNowContext);
