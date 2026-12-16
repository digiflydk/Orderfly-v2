import { commandRoute } from '@/lib/orders/location-command';
import { saveKdsSettings, kdsSettingsErrors } from '@/lib/orders/kds-settings-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const POST = commandRoute(input => saveKdsSettings(input, 'terminal'), kdsSettingsErrors);
