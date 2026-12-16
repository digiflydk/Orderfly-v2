
import type { AsyncPageProps } from "@/types/next-async-props";
import { resolveParams } from "@/lib/next/resolve-props";
import { orderflySession, requireOrderflyAccess } from '@/lib/access/orderfly-session';
import { loadSuperadminPage } from '@/lib/access/superadmin-page';
import { AccessDeniedPage } from '@/components/superadmin/access-denied-page';
import { BrandFormPage } from '@/components/superadmin/brand-form-page';
import { BrandAppearancesForm } from '@/components/superadmin/brand-appearances-form';
import { getBrandById, getBrandForAdministration } from '@/app/superadmin/brands/actions';
import { getSubscriptionPlans } from '@/app/superadmin/subscriptions/actions';
import { getUsers } from '@/app/superadmin/users/actions';
import { notFound } from 'next/navigation';
import { getFoodCategories } from '@/app/superadmin/food-categories/actions';

// Brand settings are platform administration. A merchant who may edit the brand's
// website reaches only its appearance form ("Brandindstillinger" on the webshop overview).
async function loadBrandEditor(brandId: string) {
    const access = await orderflySession();
    if (!access.superuser) {
        await requireOrderflyAccess(brandId, null, 'orderfly.website:edit');
        return { superuser: false as const, brand: await getBrandById(brandId) };
    }
    const [brand, foodCategories, plans, users] = await Promise.all([
        getBrandForAdministration(brandId),
        getFoodCategories(),
        getSubscriptionPlans(),
        getUsers(),
    ]);
    return { superuser: true as const, brand, foodCategories, plans, users };
}

export default async function Page({ params }: AsyncPageProps) {
    const { brandId } = await resolveParams(params);
    const editor = await loadSuperadminPage('orderfly.website:view', () => loadBrandEditor(brandId));
    if (!editor) return <AccessDeniedPage />;
    if (!editor.brand) notFound();

    if (!editor.superuser) {
        return (
            <div className="space-y-6">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight">Brandindstillinger · {editor.brand.name}</h1>
                    <p className="text-muted-foreground">Farver og skrifttype på brandets webshop.</p>
                </div>
                <BrandAppearancesForm brand={editor.brand} />
            </div>
        );
    }

    // Use a key to force re-mounting of the client component when the brandId changes
    // This helps reset state correctly, especially for react-hook-form
    return (
        <BrandFormPage
            key={brandId}
            brand={editor.brand}
            canManageAutomaticPrint
            foodCategories={editor.foodCategories}
            plans={editor.plans}
            users={editor.users}
        />
    );
}
