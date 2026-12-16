'use client';

import type { RefObject } from 'react';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { FormControl, FormDescription, FormItem, FormLabel } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { PRODUCT_IMAGE_ACCEPT } from '@/lib/product-image';
import { safeImage } from '@/lib/images';

type Props = {
  inputRef: RefObject<HTMLInputElement>;
  disabled: boolean;
  preview: string | null;
  selectedName: string | null;
  keepsExisting: boolean;
  onSelect: (file: File | undefined) => void;
  onClear: () => void;
};

/** Native file input: the selected file is submitted as-is with the form data. */
export function ImageField({ inputRef, disabled, preview, selectedName, keepsExisting, onSelect, onClear }: Props) {
  return (
    <FormItem>
      <FormLabel>Produktbillede (valgfrit)</FormLabel>
      <FormControl>
        <Input
          ref={inputRef}
          name="imageUrl"
          type="file"
          accept={PRODUCT_IMAGE_ACCEPT}
          disabled={disabled}
          onChange={event => onSelect(event.target.files?.[0])}
        />
      </FormControl>
      <FormDescription>
        Valgfrit. Du kan oprette produktet nu og tilføje et billede senere. JPEG, PNG eller AVIF. Højst 5 MB.
        {keepsExisting && ' Uden en ny fil beholdes det nuværende billede.'}
      </FormDescription>
      {selectedName && (
        <Button type="button" variant="outline" className="mt-2" disabled={disabled} onClick={onClear}>
          Fjern valgt fil
        </Button>
      )}
      {preview && (
        <div className="relative mt-2 h-32 w-32">
          <Image src={safeImage(preview)} alt="Forhåndsvisning af billede" fill className="rounded-md border object-contain" data-ai-hint="delicious food" />
        </div>
      )}
    </FormItem>
  );
}
