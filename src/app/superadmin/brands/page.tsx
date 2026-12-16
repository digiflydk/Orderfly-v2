import { getBrandOverview } from './actions';
import { BrandsClientPage } from './client-page';
import { isAdminReady } from '@/lib/runtime';
import EmptyState from '@/components/ui/empty-state';
import { loadSuperadminPage } from '@/lib/access/superadmin-page';
import { AccessDeniedPage } from '@/components/superadmin/access-denied-page';
import { mpanelAdminEnabled } from '@/lib/mpanel-admin-cutover';

async function BrandsPageContent() {
    const overview = await loadSuperadminPage('orderfly.catalog:view', getBrandOverview);
    if (!overview) return <AccessDeniedPage />;
    // Brand creation outside the central admin is closed (assertLegacyAdminWrite), so only offer it where it works.
    return <BrandsClientPage initialBrands={overview.brands} canManage={overview.superuser} canCreate={overview.superuser && mpanelAdminEnabled()} />;
}


export default function BrandsPage() {
    if (!isAdminReady()) {
        return (
            <EmptyState
                title="Admin Environment Not Configured"
                hint="This page requires Firebase Admin credentials, which are not available in this environment."
                details="Set FIREBASE_SERVICE_ACCOUNT_JSON to enable this page."
            />
        );
    }
  return <BrandsPageContent />;
}
