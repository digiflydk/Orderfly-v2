import { notFound } from 'next/navigation';
import { getAdminDb } from '@/lib/firebase-admin';
import type { Allergen } from '@/types';
import { AllergenForm } from '../../allergen-form';
import { catalogIdentifier } from '@/lib/superadmin/topping-catalog-schema';

export default async function EditAllergenPage({ params }: { params: Promise<{ allergenId: string }> }) {
  const { allergenId } = await params;
  if (!catalogIdentifier.safeParse(allergenId).success) notFound();
  const doc = await getAdminDb().collection('allergens').doc(allergenId).get();
  if (!doc.exists) notFound();
  return <AllergenForm allergen={{ ...doc.data(), id: doc.id } as Allergen} />;
}
