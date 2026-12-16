// Old links to a brand's locations open the global overview filtered on that brand.
import { redirect } from 'next/navigation';
import type { AsyncPageProps } from '@/types/next-async-props';
import { resolveParams } from '@/lib/next/resolve-props';

export default async function BrandSpecificLocationsPage({ params }: AsyncPageProps<{ brandId: string }>) {
    const { brandId } = await resolveParams(params);
    redirect(`/superadmin/locations?brand=${encodeURIComponent(brandId)}`);
}
