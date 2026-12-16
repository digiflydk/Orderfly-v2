'use client';

import { useFormContext } from 'react-hook-form';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import type { Topping, ToppingGroup } from '@/types';
import type { ProductFormValues } from '@/lib/superadmin/product-schema';
import { ProductToppingEditor } from '../product-topping-editor';
import { ToppingConditionEditor } from '../topping-condition-editor';

type Props = { groups: ToppingGroup[]; toppings: Topping[]; brandLocationIds: string[] };

/** Attached topping groups, per-product option settings and conditional groups. */
export function ToppingsCard({ groups, toppings, brandLocationIds }: Props) {
  const form = useFormContext<ProductFormValues>();
  const options = { shouldDirty: true };
  const locationIds = form.watch('locationIds');
  const selectedGroupIds = form.watch('toppingGroupIds');
  const required = locationIds.length ? locationIds : brandLocationIds;
  const available = toppings.filter(topping => required.every(id => topping.locationIds.includes(id)));

  // Detaching a group drops its conditions and the overrides of its options.
  function changeGroups(ids: string[]) {
    const attached = new Set(ids);
    const allowedOptions = new Set(toppings.filter(topping => attached.has(topping.groupId)).map(topping => topping.id));
    form.setValue('toppingGroupIds', ids, options);
    form.setValue('toppingGroupConditions', Object.fromEntries(Object.entries(form.getValues('toppingGroupConditions') ?? {}).filter(([id]) => attached.has(id))), options);
    form.setValue('toppingOverrides', Object.fromEntries(Object.entries(form.getValues('toppingOverrides') ?? {}).filter(([id]) => allowedOptions.has(id))), options);
  }

  return (
    <Card className="min-w-0 lg:col-span-3">
      <CardHeader>
        <CardTitle>Tilvalg på produktet</CardTitle>
        <CardDescription>Grupper, rækkefølge, priser og standardvalg.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <ProductToppingEditor
          groups={groups}
          toppings={available}
          selectedGroupIds={selectedGroupIds}
          overrides={form.watch('toppingOverrides') ?? {}}
          onGroupsChange={changeGroups}
          onOverridesChange={value => form.setValue('toppingOverrides', value, options)}
        />
        <ToppingConditionEditor
          groups={groups.filter(group => selectedGroupIds.includes(group.id))}
          toppings={available}
          value={form.watch('toppingGroupConditions') ?? {}}
          onChange={value => form.setValue('toppingGroupConditions', value, options)}
        />
      </CardContent>
    </Card>
  );
}
