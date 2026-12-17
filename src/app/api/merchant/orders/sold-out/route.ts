import { soldOutRoutes } from '@/lib/orders/sold-out-route';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const routes = soldOutRoutes('merchant');
export const GET = routes.GET;
export const POST = routes.POST;
