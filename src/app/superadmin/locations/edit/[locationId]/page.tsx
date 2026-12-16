
import { notFound } from 'next/navigation';
import { LocationFormPage } from '@/components/superadmin/location-form-page';
import { getLocationById } from '@/app/superadmin/locations/actions';
import { getBrands } from '@/app/superadmin/brands/actions';
import type { AsyncPageProps } from "@/types/next-async-props";
import { resolveParams } from "@/lib/next/resolve-props";
import { loadSuperadminPage } from '@/lib/access/superadmin-page';
import { requirePlatformSuperuser } from '@/lib/access/orderfly-session';
import { AccessDeniedPage } from '@/components/superadmin/access-denied-page';

type SuperadminLocationEditParams = {
    locationId: string;
};

export default async function EditLocationPage({ params }: AsyncPageProps<SuperadminLocationEditParams>) {
    const { locationId } = await resolveParams(params);
    // Location writes are platform administration (superuser only).
    const result = await loadSuperadminPage('orderfly.catalog:view', async () => {
        await requirePlatformSuperuser();
        return Promise.all([getLocationById(locationId), getBrands()]);
    });
    if (!result) return <AccessDeniedPage />;
    const [location, brands] = result;

    if (!location) {
        notFound();
    }

    return (
        <LocationFormPage
            location={location}
            brands={brands}
        />
    );
}
