
import { ToppingsClientPage } from './toppings-client-page';
import { getToppingGroups, getToppings, getToppingUsage } from './actions';
import { getAllLocations } from '@/app/superadmin/locations/actions';
import { getBrands } from '@/app/superadmin/brands/actions';
import { isAdminReady } from '@/lib/runtime';
import EmptyState from '@/components/ui/empty-state';

async function ToppingsPageContent() {
    const groupsRead = getToppingGroups();
    const [toppingGroups, toppings, locations, brands, usage] = await Promise.all([
        groupsRead,
        getToppings(),
        getAllLocations(),
        getBrands(),
        groupsRead.then(getToppingUsage),
    ]);

    return (
        <ToppingsClientPage 
            initialToppingGroups={toppingGroups}
            initialToppings={toppings}
            initialLocations={locations}
            initialBrands={brands}
            initialUsage={usage}
        />
    );
}

export default function ToppingsPage() {
    if (!isAdminReady()) {
        return (
            <EmptyState
                title="Admin Environment Not Configured"
                hint="This page requires Firebase Admin credentials, which are not available in this environment."
                details="Set FIREBASE_SERVICE_ACCOUNT_JSON to enable this page."
            />
        );
    }
    return <ToppingsPageContent />;
}
