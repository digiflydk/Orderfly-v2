'use client';

import { useActionState } from 'react';
import Link from '@/components/superadmin/admin-link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { MENU_CARD_LIMITS } from '@/lib/menu-card/schema';
import type { Allergen } from '@/types';
import { createOrUpdateAllergen } from './actions';

/** Allergen sheet for new and existing allergens; a successful save returns to the list. */
export function AllergenForm({ allergen }: { allergen?: Allergen }) {
  const [state, action, pending] = useActionState(createOrUpdateAllergen, null);
  return (
    <form action={action}>
      <Card className="max-w-xl">
        <CardHeader><CardTitle>{allergen ? 'Rediger allergen' : 'Nyt allergen'}</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          {allergen && <input type="hidden" name="id" value={allergen.id} />}
          <div className="space-y-2">
            <Label htmlFor="allergenName">Navn</Label>
            <Input id="allergenName" name="allergenName" required minLength={2} defaultValue={allergen?.allergenName} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="enAllergenName">Engelsk navn</Label>
            <Input id="enAllergenName" name="enAllergenName" maxLength={MENU_CARD_LIMITS.allergenName} defaultValue={allergen?.translations?.en?.allergenName} />
            <p className="text-sm text-muted-foreground">Vises på det engelske QR-menukort. Tom = det danske navn vises.</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="icon">Ikon (valgfrit)</Label>
            <Input id="icon" name="icon" defaultValue={allergen?.icon} />
          </div>
          <div className="flex items-center gap-2">
            <input id="isActive" name="isActive" type="checkbox" defaultChecked={allergen?.isActive ?? true} className="h-4 w-4" />
            <Label htmlFor="isActive">Aktiv</Label>
          </div>
          {state?.error && <p className="text-sm text-destructive" role="alert">{state.message}</p>}
          <div className="flex gap-2">
            <Button type="submit" disabled={pending}>Gem</Button>
            <Button type="button" variant="outline" asChild><Link href="/superadmin/allergens">Annuller</Link></Button>
          </div>
        </CardContent>
      </Card>
    </form>
  );
}
