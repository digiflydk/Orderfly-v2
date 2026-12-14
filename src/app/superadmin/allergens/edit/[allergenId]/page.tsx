import { notFound } from 'next/navigation';
import { getAdminDb } from '@/lib/firebase-admin';
import type { Allergen } from '@/types';
import { AllergenForm } from '../../allergen-form';

export default async function EditAllergenPage({ params }: { params: Promise<{ allergenId: string }> }) {
  const { allergenId } = await params;
  const doc = await getAdminDb().collection('allergens').doc(allergenId).get();
  if (!doc.exists) notFound();
  return <AllergenForm allergen={{ ...doc.data(), id: doc.id } as Allergen} />;
}
