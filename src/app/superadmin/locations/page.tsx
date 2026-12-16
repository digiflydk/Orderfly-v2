import { loadSuperadminPage } from '@/lib/access/superadmin-page';
import { AccessDeniedPage } from '@/components/superadmin/access-denied-page';
import { orderflySession } from '@/lib/access/orderfly-session';

import { getAllLocations } from './actions';
import { getBrands } from '../brands/actions';
import { LocationsClientPage } from './client-page';
import { isAdminReady } from '@/lib/runtime';
import EmptyState from '@/components/ui/empty-state';

async function LocationsPageContent() {
    const result = await loadSuperadminPage('orderfly.catalog:view', () => Promise.all([
        getAllLocations(),
        getBrands(),
        orderflySession(),
    ]));
    if (!result) return <AccessDeniedPage />;
    const [locations, brands, session] = result;

    const brandsMap = new Map(brands.map(b => [b.id, b.name]));

    const locationsWithBrandNames = locations.map(location => ({
        ...location,
        brandName: brandsMap.get(location.brandId) || 'Brand mangler',
    }));

    return (
       <LocationsClientPage
            initialLocations={locationsWithBrandNames}
            brands={brands}
            // Location writes are platform administration (superuser only).
            canManage={session.superuser}
       />
    );
}

export default function LocationsOverviewPage() {
    if (!isAdminReady()) {
        return (
            <EmptyState
                title="Admin Environment Not Configured"
                hint="This page requires Firebase Admin credentials, which are not available in this environment."
                details="Set FIREBASE_SERVICE_ACCOUNT_JSON to enable this page."
            />
        );
    }
    return <LocationsPageContent />;
}
