'use client';

import { useEffect, useState, useTransition } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useToast } from '@/hooks/use-toast';
import { Loader2 } from 'lucide-react';
import { duplicateProducts } from '@/app/superadmin/products/actions';
import type { Brand, Location, Product } from '@/types';

interface ProductDuplicationDialogProps {
  isOpen: boolean;
  setIsOpen: (isOpen: boolean) => void;
  productIds: string[];
  /** Products to look the selected ids up in, for their brand. */
  products: Pick<Product, 'id' | 'brandId'>[];
  brands: Brand[];
  locations: Location[];
  onSuccess: () => void;
}

/**
 * Copies products to other locations of their own brand. Combo menus, discounts and topping
 * groups belong to one brand, so a copy in another brand would lose them.
 */
export function ProductDuplicationDialog({ isOpen, setIsOpen, productIds, products, brands, locations, onSuccess }: ProductDuplicationDialogProps) {
  const { toast } = useToast();
  const [targetLocationIds, setTargetLocationIds] = useState<string[]>([]);
  const [isPending, startTransition] = useTransition();
  // Every copy starts without locations; the previous copy's choice is not carried over.
  useEffect(() => { if (isOpen) setTargetLocationIds([]); }, [isOpen]);
  const sourceBrandIds = [...new Set(products.filter(product => productIds.includes(product.id)).map(product => product.brandId))];
  const brandId = sourceBrandIds.length === 1 ? sourceBrandIds[0] : null;
  const brandName = brands.find(brand => brand.id === brandId)?.name ?? brandId;
  const availableLocations = locations.filter(location => location.brandId === brandId);

  const handleDuplicate = () => {
    if (!brandId) return;
    if (targetLocationIds.length === 0) {
      toast({ variant: 'destructive', title: 'Fejl', description: 'Vælg mindst én lokation.' });
      return;
    }
    startTransition(async () => {
      const result = await duplicateProducts({ productIds, targetBrandId: brandId, targetLocationIds });
      if (result.success) {
        toast({ title: 'Kopieret', description: result.message });
        setIsOpen(false);
        onSuccess();
      } else {
        toast({ variant: 'destructive', title: 'Fejl', description: result.message });
      }
    });
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Kopiér {productIds.length} produkt(er)</DialogTitle>
          <DialogDescription>
            Kopien oprettes i samme brand{brandName ? ` (${brandName})` : ''}, fordi menuer, rabatter og tilvalg hører til ét brand.
            Den starter som inaktiv med &quot;(kopi)&quot; i navnet, så du kan gennemse den før den vises.
          </DialogDescription>
        </DialogHeader>
        {brandId ? (
          <div className="space-y-2 py-4">
            <Label>Lokationer</Label>
            <ScrollArea className="h-40 rounded-md border">
              <div className="space-y-2 p-4">
                {availableLocations.map(location => (
                  <div key={location.id} className="flex items-center space-x-2">
                    <Checkbox
                      id={`loc-${location.id}`}
                      checked={targetLocationIds.includes(location.id)}
                      onCheckedChange={checked => setTargetLocationIds(previous =>
                        checked ? [...previous, location.id] : previous.filter(id => id !== location.id))}
                    />
                    <Label htmlFor={`loc-${location.id}`} className="font-normal">{location.name}</Label>
                  </div>
                ))}
                {availableLocations.length === 0 && (
                  <p className="py-4 text-center text-sm text-muted-foreground">Brandet har ingen lokationer.</p>
                )}
              </div>
            </ScrollArea>
          </div>
        ) : (
          <p role="alert" className="py-4 text-sm text-destructive">Vælg produkter fra ét brand ad gangen.</p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => setIsOpen(false)}>Annuller</Button>
          <Button onClick={handleDuplicate} disabled={isPending || !brandId}>
            {isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : 'Kopiér'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
