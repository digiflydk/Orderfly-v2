'use client';

import { useFormContext } from 'react-hook-form';
import { FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import type { ProductFormValues } from '@/lib/superadmin/product-schema';

type Props = {
  name: 'price' | 'priceDelivery' | 'priceMenuCard';
  label: string;
  description?: string;
  placeholder?: string;
};

/** A number input; an empty optional price is undefined, an empty pickup price is 0. */
export function PriceField({ name, label, description, placeholder }: Props) {
  const { control } = useFormContext<ProductFormValues>();
  const empty = name === 'price' ? 0 : undefined;
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Input
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              placeholder={placeholder}
              name={name}
              value={field.value ?? ''}
              onBlur={field.onBlur}
              ref={field.ref}
              onChange={event => field.onChange(event.target.value === '' ? empty : Number(event.target.value))}
            />
          </FormControl>
          {description && <FormDescription>{description}</FormDescription>}
          <FormMessage />
        </FormItem>
      )}
    />
  );
}
