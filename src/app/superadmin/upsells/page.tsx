import { getUpsells } from './actions';
import { getBrands } from '@/app/superadmin/brands/actions';
import { UpsellsClientPage } from './client-page';
import { isAdminReady } from '@/lib/runtime';
import EmptyState from '@/components/ui/empty-state';
import { loadSuperadminPage } from '@/lib/access/superadmin-page';
import { AccessDeniedPage } from '@/components/superadmin/access-denied-page';
import { upsellClientData } from '@/lib/upsell-serialization';

async function UpsellsPageContent() {
  const result = await loadSuperadminPage('orderfly.catalog:view', () => Promise.all([
      getUpsells(),
      getBrands(),
    ]));
  if (!result) return <AccessDeniedPage />;
  const [rawUpsells, rawBrands] = result;

  const serializedBrands = upsellClientData(rawBrands);
  const serializedUpsells = upsellClientData(rawUpsells);

  const brandMap = new Map(
    serializedBrands.map(brand => [
      brand.id,
      brand.name,
    ]),
  );

  const upsellsWithDetails =
    serializedUpsells.map(upsell => ({
      ...upsell,
      brandName:
        brandMap.get(upsell.brandId) ??
        'Unknown Brand',
    }));

  return (
    <UpsellsClientPage
      initialUpsells={upsellsWithDetails}
      brands={serializedBrands}
    />
  );
}

export default function UpsellsPage() {
  if (!isAdminReady()) {
    return (
      <EmptyState
        title="Admin Environment Not Configured"
        hint="This page requires Firebase Admin credentials, which are not available in this environment."
        details="Set FIREBASE_SERVICE_ACCOUNT_JSON to enable this page."
      />
    );
  }

  return <UpsellsPageContent />;
}
