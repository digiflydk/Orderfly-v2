'use client';

import { useState } from 'react';
import { useFormContext } from 'react-hook-form';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { MENU_CARD_LIMITS } from '@/lib/menu-card/schema';
import type { ProductFormValues } from '@/lib/superadmin/product-schema';
import { suggestProductTranslation } from '@/app/superadmin/products/translation-actions';

/** English menu card text. A suggestion only fills the inputs; saving the product approves it. */
export function TranslationCard() {
  const form = useFormContext<ProductFormValues>();
  const { toast } = useToast();
  const [suggesting, setSuggesting] = useState(false);
  const [suggested, setSuggested] = useState(false);

  async function suggestEnglish() {
    const { brandId, locationIds, productName, description } = form.getValues();
    if (!productName?.trim() && !description?.trim()) {
      toast({ variant: 'destructive', title: 'Udfyld dansk navn eller beskrivelse først.' });
      return;
    }
    setSuggesting(true);
    try {
      const result = await suggestProductTranslation({ brandId, locationIds, productName: productName ?? '', description: description ?? '' });
      if (!result.ok) {
        toast({ variant: 'destructive', title: result.error });
        return;
      }
      form.setValue('enProductName', result.suggestion.productName, { shouldDirty: true });
      form.setValue('enDescription', result.suggestion.description, { shouldDirty: true });
      setSuggested(true);
    } catch {
      toast({ variant: 'destructive', title: 'Oversættelsen kunne ikke laves. Prøv igen.' });
    } finally {
      setSuggesting(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Engelsk (menukort)</CardTitle>
        <CardDescription>
          Vises når gæsten vælger engelsk på QR-menukortet. Tomt felt = den engelske tekst, Orderfly har lagt på menukortet, ellers den danske tekst.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <FormField
          control={form.control}
          name="enProductName"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Navn på engelsk</FormLabel>
              <FormControl><Input {...field} value={field.value ?? ''} maxLength={MENU_CARD_LIMITS.productName} /></FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="enDescription"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Beskrivelse på engelsk</FormLabel>
              <FormControl><Textarea {...field} value={field.value ?? ''} maxLength={MENU_CARD_LIMITS.description} /></FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" variant="outline" disabled={suggesting} onClick={suggestEnglish}>
            {suggesting && <Loader2 className="animate-spin" />}
            Foreslå oversættelse
          </Button>
          {suggested && <p className="text-sm text-muted-foreground" role="status">Forslag – gennemse og gem for at godkende.</p>}
        </div>
      </CardContent>
    </Card>
  );
}
