'use client';

import type { ReactNode } from 'react';
import { useFormContext } from 'react-hook-form';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import type { Brand, Category } from '@/types';
import type { ProductFormValues } from '@/lib/superadmin/product-schema';
import { PriceField } from './price-field';

type Props = {
  productId?: string;
  brands: Brand[];
  brandCategories: Category[];
  pending: boolean;
  children: ReactNode;
};

/** Brand, name, description, category and prices; `children` is the image field. */
export function CoreDetailsCard({ productId, brands, brandCategories, pending, children }: Props) {
  const { control, watch } = useFormContext<ProductFormValues>();
  const selectedBrandId = watch('brandId');
  return (
    <Card>
      <CardHeader>
        <CardTitle>Grundoplysninger</CardTitle>
        <CardDescription>Produktoplysninger, som kunderne ser.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {productId && <input type="hidden" name="id" value={productId} />}
        <FormField
          control={control}
          name="brandId"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Brand</FormLabel>
              <Select onValueChange={field.onChange} value={field.value ?? ''} disabled={pending}>
                <FormControl>
                  <SelectTrigger><SelectValue placeholder="Vælg et brand" /></SelectTrigger>
                </FormControl>
                <SelectContent>
                  {brands.map(brand => <SelectItem key={brand.id} value={brand.id}>{brand.name}</SelectItem>)}
                </SelectContent>
              </Select>
              <input type="hidden" name="brandId" value={field.value ?? ''} />
              {productId && (
                <FormDescription>
                  Et nyt brand flytter produktet. Vælg kategori og lokationer for det nye brand. Valg, der ikke passer, ryddes;
                  priser og det nuværende billede beholdes.
                </FormDescription>
              )}
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={control}
          name="productName"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Produktnavn</FormLabel>
              <FormControl><Input placeholder="fx Margherita" {...field} value={field.value ?? ''} /></FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={control}
          name="description"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Beskrivelse</FormLabel>
              <FormControl><Textarea placeholder="En kort, appetitlig beskrivelse." {...field} value={field.value ?? ''} /></FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <FormField
            control={control}
            name="categoryId"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Kategori</FormLabel>
                <Select onValueChange={field.onChange} value={field.value ?? ''} disabled={!selectedBrandId}>
                  <FormControl>
                    <SelectTrigger><SelectValue placeholder="Vælg en kategori" /></SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {brandCategories.map(category => <SelectItem key={category.id} value={category.id}>{category.categoryName}</SelectItem>)}
                  </SelectContent>
                </Select>
                <input type="hidden" name="categoryId" value={field.value ?? ''} />
                <FormMessage />
              </FormItem>
            )}
          />
          <PriceField name="price" label="Pris (afhentning)" placeholder="0.00" />
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <PriceField name="priceDelivery" label="Pris (levering)" />
          <PriceField name="priceMenuCard" label="Pris på menukort" description="Tom = afhentningsprisen bruges. Vises kun på QR-menukortet." />
        </div>
        {children}
      </CardContent>
    </Card>
  );
}
