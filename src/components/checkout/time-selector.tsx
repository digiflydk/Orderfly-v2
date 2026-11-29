
'use client';

import { displayFulfillmentTime } from '@/lib/fulfillment-time';
import { resolveManagedFulfillmentTime } from '@/lib/delivery/public-schedule';
import { useManagedDeliverySchedule, useServerNow } from '@/context/delivery-price-context';
import { useCart } from "@/context/cart-context";
import { Button } from "../ui/button";
import { Truck, Clock, Store } from "lucide-react";
import {localizeTime} from '@/lib/storefront-format';
import { cn } from "@/lib/utils";
import { useEffect, useState, useMemo } from "react";
import type { TimeSlotResponse } from "@/types";
import { Skeleton } from "../ui/skeleton";
import dynamic from 'next/dynamic';
const TimeSlotDialog = dynamic(() => import('./timeslot-dialog').then(module => module.TimeSlotDialog));
import { calculateTimeSlots } from '@/app/superadmin/locations/client-actions';


function TimeSlotSkeleton() {
    return (
        <div className="flex items-center justify-between rounded-lg border bg-card p-2 px-3">
            <div className="flex items-center gap-3">
                <Clock className="h-4 w-4 text-muted-foreground" />
                <Skeleton className="h-5 w-24" />
            </div>
             <Skeleton className="h-8 w-16" />
        </div>
    )
}

interface TimeSelectorProps {
    timeSlots: TimeSlotResponse | null;
    compact?: boolean;
    /** Only the pickup/delivery choice; the time is chosen in checkout (Esmeralda V2 menu). */
    modeOnly?: boolean;
}


export function TimeSelector({ timeSlots: timeSlotsProp, compact = false, modeOnly = false }: TimeSelectorProps) {
    const { deliveryType, setDeliveryType, location, selectedTime } = useCart();
    const schedule = useManagedDeliverySchedule();
    const serverNow = useServerNow();
    const [isTimeDialogOpen, setIsTimeDialogOpen] = useState(false);
    
    // OF-522-126 - Use the prop directly, no internal fetching.
    const timeSlots = timeSlotsProp;

    const asapText = useMemo(() => {
        if (!timeSlots) return "Indlæser…";
        if (schedule && location && deliveryType === 'delivery') {
            try { return displayFulfillmentTime(resolveManagedFulfillmentTime(location, 'delivery', 'asap', serverNow(), schedule)); }
            catch { return 'Ingen ledige leveringstider'; }
        }
        const text = deliveryType === 'delivery' ? timeSlots.asap_delivery : timeSlots.asap_pickup;
        return text || "Currently unavailable";
    }, [timeSlots, deliveryType, schedule, location, serverNow]);

    // Keep hooks unconditional. The cart context receives the location after
    // the first render, so returning before useMemo changes the hook order.
    if (!location) return null;
    
    const displayTime = selectedTime === 'asap' ? asapText : displayFulfillmentTime(selectedTime);

    return (
        <div data-time-selector data-compact={compact || undefined} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
             <div className="grid grid-cols-2 gap-1 rounded-lg border p-1 bg-background">
                 <Button
                    aria-pressed={deliveryType === 'pickup'}
                    variant={deliveryType === 'pickup' ? 'secondary' : 'ghost'}
                    size="sm"
                    onClick={() => setDeliveryType('pickup')}
                    disabled={!location.deliveryTypes.includes('pickup')}
                    className={cn(
                        "min-h-11 h-auto flex flex-1 items-center justify-center gap-2 rounded-md border-0 px-2 py-2 text-sm font-semibold transition-all duration-200",
                        deliveryType !== 'pickup' && "bg-transparent text-muted-foreground hover:bg-muted"
                    )}
                >
                    <Store className="h-4 w-4" />
                    <span>Afhentning</span>
                </Button>
                <Button
                    aria-pressed={deliveryType === 'delivery'}
                    variant={deliveryType === 'delivery' ? 'secondary' : 'ghost'}
                    size="sm"
                    onClick={() => setDeliveryType('delivery')}
                    disabled={!location.deliveryTypes.includes('delivery')}
                    className={cn(
                        "min-h-11 h-auto flex flex-1 items-center justify-center gap-2 rounded-md border-0 px-2 py-2 text-sm font-semibold transition-all duration-200",
                         deliveryType !== 'delivery' && "bg-transparent text-muted-foreground hover:bg-muted"
                    )}
                >
                    <Truck className="h-4 w-4" />
                    <span>Levering</span>
                </Button>
            </div>
            {!modeOnly && <div className="storefront-time-control flex min-w-0 items-center justify-between border rounded-lg bg-card p-2 px-3 flex-1">
                 {!timeSlots ? (
                    <div className="flex items-center gap-2"><Clock className="h-4 w-4 text-muted-foreground" /><Skeleton className="h-5 w-24" /></div>
                 ) : (
                    <>
                        <div className="flex items-center gap-2">
                            <Clock className="h-4 w-4 text-muted-foreground" />
                            <span className="text-sm font-semibold">{localizeTime(displayTime)}</span>
                        </div>
                        <Button variant="link" size="sm" className="min-h-11 h-auto px-2 ml-2 text-xs shrink-0" onClick={() => setIsTimeDialogOpen(true)}>
                            Ændre tidspunkt
                        </Button>
                    </>
                 )}
            </div>}

             {isTimeDialogOpen && <TimeSlotDialog
                isOpen={isTimeDialogOpen}
                setIsOpen={setIsTimeDialogOpen}
                locationId={location.id}
             />}
        </div>
    )
}
