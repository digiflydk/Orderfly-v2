
import { LocationFormPage } from '@/components/superadmin/location-form-page';
import { getBrands } from '@/app/superadmin/brands/actions';
import { loadSuperadminPage } from '@/lib/access/superadmin-page';
import { requirePlatformSuperuser } from '@/lib/access/orderfly-session';
import { AccessDeniedPage } from '@/components/superadmin/access-denied-page';

export default async function NewLocationPage() {
    // Location writes are platform administration (superuser only).
    const brands = await loadSuperadminPage('orderfly.catalog:view', async () => {
        await requirePlatformSuperuser();
        return getBrands();
    });
    return brands ? <LocationFormPage brands={brands} /> : <AccessDeniedPage />;
}
