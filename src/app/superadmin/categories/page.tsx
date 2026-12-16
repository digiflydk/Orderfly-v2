

import { getAllLocations } from '@/app/superadmin/locations/actions';
import { getBrands } from '@/app/superadmin/brands/actions';
import { getCategories } from './actions';
import { CategoriesClientPage } from './client-page';
import { categoryBrandIds } from '@/components/superadmin/catalog-list/filter';
import { isAdminReady } from '@/lib/runtime';
import EmptyState from '@/components/ui/empty-state';


async function CategoriesPageContent() {
    const [categories, locations, brands] = await Promise.all([
        getCategories(),
        getAllLocations(),
        getBrands(),
    ]);

    const locationNames = new Map(locations.map(l => [l.id, l.name]));
    const brandNames = new Map(brands.map(b => [b.id, b.name]));

    // Categories without a sortOrder keep their name order after the ordered ones.
    const categoriesWithDetails = categories.map(category => {
        const brandIds = categoryBrandIds(category, locations);
        return {
            ...category,
            locationNames: category.locationIds?.map(id => locationNames.get(id) || 'Unknown Location').join(', ') || '',
            brandIds,
            brandName: brandIds.map(id => brandNames.get(id) || 'Unknown Brand').join(', ') || 'Unknown Brand',
        };
    }).sort((a, b) => (a.sortOrder ?? Number.MAX_SAFE_INTEGER) - (b.sortOrder ?? Number.MAX_SAFE_INTEGER));

    return (
        <CategoriesClientPage 
            initialCategories={categoriesWithDetails}
            locations={locations}
            brands={brands}
        />
    );
}

export default function CategoriesPage() {
    if (!isAdminReady()) {
        return (
            <EmptyState
                title="Admin Environment Not Configured"
                hint="This page requires Firebase Admin credentials, which are not available in this environment."
                details="Set FIREBASE_SERVICE_ACCOUNT_JSON to enable this page."
            />
        );
    }
    return <CategoriesPageContent />;
}
