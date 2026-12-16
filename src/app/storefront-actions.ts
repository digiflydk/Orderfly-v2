'use server';
import { storefrontRows } from '@/lib/storefront-cache';
import { activeStandardDiscounts } from '@/lib/discount-activity';

export async function getStorefrontDiscounts(params: {brandId:string;locationId:string;deliveryType:'pickup'|'delivery'}) {
  return activeStandardDiscounts(await storefrontRows('standard_discounts', params.brandId, params.locationId), params.deliveryType);
}

export async function getStorefrontCombos(brandId: string, locationId: string) {
  return await storefrontRows('comboMenus', brandId, locationId) as import('@/types').ComboMenu[];
}
