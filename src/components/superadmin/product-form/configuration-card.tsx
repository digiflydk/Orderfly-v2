'use client';

import { useFormContext } from 'react-hook-form';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Switch } from '@/components/ui/switch';
import type { ProductFormValues } from '@/lib/superadmin/product-schema';

const SWITCHES = [
  { name: 'isActive', label: 'Active' },
  { name: 'isFeatured', label: 'Featured' },
  { name: 'isNew', label: 'New Product' },
  { name: 'isPopular', label: 'Popular Product' },
] as const;
const BADGES: readonly string[] = ['isFeatured', 'isNew', 'isPopular'];

/** Active state and the badges. Turning one badge on turns the others off (the schema enforces it too). */
export function ConfigurationCard() {
  const form = useFormContext<ProductFormValues>();
  function toggle(name: (typeof SWITCHES)[number]['name'], checked: boolean) {
    const options = { shouldDirty: true, shouldValidate: true };
    form.setValue(name, checked, options);
    if (checked && BADGES.includes(name)) {
      for (const badge of SWITCHES) if (badge.name !== name && BADGES.includes(badge.name)) form.setValue(badge.name, false, options);
    }
  }
  return (
    <Card>
      <CardHeader><CardTitle>Configuration</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        {SWITCHES.map(({ name, label }) => (
          <FormField
            key={name}
            control={form.control}
            name={name}
            render={({ field }) => (
              <FormItem className="rounded-lg border p-4">
                <div className="flex flex-row items-center justify-between">
                  <FormLabel>{label}</FormLabel>
                  <FormControl>
                    <Switch name={name} checked={field.value === true} onCheckedChange={checked => toggle(name, checked === true)} />
                  </FormControl>
                </div>
                <FormMessage />
              </FormItem>
            )}
          />
        ))}
      </CardContent>
    </Card>
  );
}
