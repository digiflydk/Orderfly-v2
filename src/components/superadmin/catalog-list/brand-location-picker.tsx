'use client';

import type { Brand, Location } from '@/types';

const selectClass = 'h-10 w-full rounded-md border bg-background px-3 text-sm';
const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'da');

/** The brand of the first selected location; used to preselect the brand of a saved record. */
export const brandOfLocations = (locations: Location[], locationIds: string[]) => locations.find(l => locationIds.includes(l.id))?.brandId || '';

/**
 * Brand → location picker for catalog forms. Choosing brands shows their locations and
 * drops selected locations of a brand that is no longer chosen. A selected location of
 * another brand (legacy data) stays visible so it can be removed.
 */
export function BrandLocationPicker({ brands, locations, brandIds, locationIds, onChange, multiple = false, name }: {
  brands: Brand[];
  locations: Location[];
  brandIds: string[];
  locationIds: string[];
  onChange: (value: { brandIds: string[]; locationIds: string[] }) => void;
  /** Several brands as checkboxes instead of one brand select. */
  multiple?: boolean;
  /** Input name of the location checkboxes when the form is submitted natively. */
  name?: string;
}) {
  const setBrands = (next: string[]) => onChange({
    brandIds: next,
    locationIds: locationIds.filter(id => next.includes(locations.find(l => l.id === id)?.brandId ?? '')),
  });
  const toggle = (ids: string[], id: string, checked: boolean) => checked ? [...ids, id] : ids.filter(value => value !== id);
  const shown = locations.filter(l => brandIds.includes(l.brandId) || locationIds.includes(l.id)).sort(byName);
  const groups = [...new Set(shown.map(l => l.brandId))].map(brandId => ({
    brandId, name: brands.find(b => b.id === brandId)?.name || 'Ukendt brand', locations: shown.filter(l => l.brandId === brandId),
  })).sort(byName);
  const sortedBrands = [...brands].sort(byName);

  return <div className="space-y-4">
    {multiple
      ? <fieldset><legend className="mb-2 text-sm font-medium">Brands</legend><div className="grid max-h-40 gap-2 overflow-y-auto md:grid-cols-3">{sortedBrands.map(b => <label key={b.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={brandIds.includes(b.id)} onChange={e => setBrands(toggle(brandIds, b.id, e.target.checked))} />{b.name}</label>)}</div></fieldset>
      : <label className="block max-w-sm space-y-1 text-sm">Brand<select aria-label="Brand" className={selectClass} required value={brandIds[0] ?? ''} onChange={e => setBrands(e.target.value ? [e.target.value] : [])}><option value="">Vælg brand</option>{sortedBrands.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>}
    <fieldset>
      <legend className="mb-2 text-sm font-medium">Lokationer</legend>
      <div className="max-h-60 space-y-3 overflow-y-auto">{groups.map(group => <div key={group.brandId}>
        {groups.length > 1 && <p className="mb-1 text-xs font-semibold text-muted-foreground">{group.name}</p>}
        <div className="grid gap-3 md:grid-cols-3">{group.locations.map(l => <label key={l.id} className="flex items-center gap-2 text-sm"><input type="checkbox" name={name} value={l.id} checked={locationIds.includes(l.id)} onChange={e => onChange({ brandIds, locationIds: toggle(locationIds, l.id, e.target.checked) })} />{l.name}</label>)}</div>
      </div>)}</div>
      {!brandIds.length && <p className="text-sm text-muted-foreground">Vælg et brand for at se lokationerne.</p>}
    </fieldset>
  </div>;
}
