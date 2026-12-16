'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import Link from '@/components/superadmin/admin-link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Form, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { productImageInputError } from '@/lib/product-image';
import { validateToppingOverrides } from '@/lib/superadmin/topping-catalog-schema';
import { validateToppingConditions } from '@/lib/topping-condition-validation';
import { productCreateSchema, productUpdateSchema, type ProductFormValues } from '@/lib/superadmin/product-schema';
import { createOrUpdateProduct, type FormState } from '@/app/superadmin/products/actions';
import type { Allergen, Brand, Category, Location, Product, Topping, ToppingGroup } from '@/types';
import { normalizeProductToppingOverrides } from './product-topping-editor';
import { ConfigurationCard } from './product-form/configuration-card';
import { CoreDetailsCard } from './product-form/core-details-card';
import { IdCheckboxList } from './product-form/id-checkbox-list';
import { ImageField } from './product-form/image-field';
import { ToppingsCard } from './product-form/toppings-card';
import { TranslationCard } from './product-form/translation-card';

interface ProductFormPageProps {
  product?: Product;
  brands: Brand[];
  locations: Location[];
  categories: Category[];
  toppingGroups: ToppingGroup[];
  toppings?: Topping[];
  allergens: Allergen[];
}

const uniq = <T,>(values: T[] | undefined | null): T[] => [...new Set((values ?? []).filter(value => value != null))];
const atBrandLocation = (locationIds: unknown, brandLocationIds: Set<string>) =>
  Array.isArray(locationIds) && locationIds.some(id => brandLocationIds.has(id));

function defaultValues(product: Product | undefined, allergenIds: string[]): ProductFormValues {
  return {
    id: product?.id ?? '',
    brandId: product?.brandId ?? '',
    categoryId: product?.categoryId ?? '',
    productName: product?.productName ?? '',
    description: product?.description ?? '',
    price: product?.price ?? 0,
    priceDelivery: product?.priceDelivery,
    priceMenuCard: product?.priceMenuCard,
    enProductName: product?.translations?.en?.productName ?? '',
    enDescription: product?.translations?.en?.description ?? '',
    isActive: product ? product.isActive ?? false : true,
    isTestData: product?.isTestData === true,
    comboOnly: product?.comboOnly === true,
    dineInOnly: product?.dineInOnly === true,
    isFeatured: product?.isFeatured ?? false,
    isNew: product?.isNew ?? false,
    isPopular: product?.isPopular ?? false,
    locationIds: uniq(product?.locationIds),
    allergenIds,
    toppingGroupIds: uniq(product?.toppingGroupIds),
    toppingGroupConditions: product?.toppingGroupConditions || {},
    toppingOverrides: product?.toppingOverrides || {},
    imageUrl: product?.imageUrl,
  };
}

export function ProductFormPage({ product, brands, locations, categories, toppingGroups, toppings = [], allergens }: ProductFormPageProps) {
  const { toast } = useToast();
  const router = useRouter();
  const isEditing = Boolean(product);
  const [state, setState] = useState<FormState>(null);
  const [pending, setPending] = useState(false);
  const submitting = useRef(false);
  const creationKey = useRef<string | null>(null);
  const formElement = useRef<HTMLFormElement>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const imageReadVersion = useRef(0);
  const storedImage = typeof product?.imageUrl === 'string' ? product.imageUrl : null;
  const [imagePreview, setImagePreview] = useState<string | null>(storedImage);
  const [selectedImageName, setSelectedImageName] = useState<string | null>(null);

  // Allergens deleted since the product was saved would block every save; they are dropped here.
  const [knownAllergenIds, removedAllergens] = useMemo(() => {
    const ids = uniq(product?.allergenIds), known = new Set(allergens.map(allergen => allergen.id));
    return [ids.filter(id => known.has(id)), ids.filter(id => !known.has(id)).length] as const;
  }, [product, allergens]);

  const form = useForm<ProductFormValues>({
    resolver: zodResolver(isEditing ? productUpdateSchema : productCreateSchema) as Resolver<ProductFormValues>,
    mode: 'onSubmit',
    defaultValues: defaultValues(product, knownAllergenIds),
  });

  const selectedBrandId = form.watch('brandId');
  const { brandLocations, brandCategories, brandToppingGroups } = useMemo(() => {
    const brandLocations = selectedBrandId ? locations.filter(location => location.brandId === selectedBrandId && location.id) : [];
    const ids = new Set(brandLocations.map(location => location.id));
    return {
      brandLocations,
      brandCategories: categories.filter(category => atBrandLocation(category.locationIds, ids)),
      brandToppingGroups: toppingGroups.filter(group => atBrandLocation(group.locationIds, ids)),
    };
  }, [selectedBrandId, locations, categories, toppingGroups]);
  const brandLocationIds = brandLocations.map(location => location.id);

  // A brand change clears the category, locations and topping groups of the previous brand.
  useEffect(() => {
    const options = { shouldDirty: true, shouldValidate: true };
    const categoryId = form.getValues('categoryId');
    if (categoryId && !brandCategories.some(category => category.id === categoryId)) form.setValue('categoryId', '', options);
    for (const [key, valid] of [['locationIds', brandLocations], ['toppingGroupIds', brandToppingGroups]] as const) {
      const validIds = new Set<string>(valid.map(item => item.id)), current = uniq(form.getValues(key));
      const next = current.filter(id => validIds.has(id));
      if (next.length !== current.length) form.setValue(key, next, options);
    }
  }, [brandCategories, brandLocations, brandToppingGroups, form]);

  useEffect(() => {
    if (!state) return;
    if (state.ok) {
      toast({ title: 'Gemt', description: `Produktet er ${isEditing ? 'opdateret' : 'oprettet'}.` });
      router.push('/superadmin/products');
    } else {
      toast({ variant: 'destructive', title: 'Fejl', description: state.error.detail || state.error.message });
    }
  }, [state, toast, router, isEditing]);

  function selectImage(file: File | undefined) {
    const readVersion = ++imageReadVersion.current;
    setSelectedImageName(file?.name || null);
    if (!file) return setImagePreview(storedImage);
    const reader = new FileReader();
    reader.onloadend = () => {
      if (readVersion === imageReadVersion.current) setImagePreview(typeof reader.result === 'string' ? reader.result : null);
    };
    reader.readAsDataURL(file);
  }

  function clearSelectedImage() {
    imageReadVersion.current++;
    if (imageInput.current) imageInput.current.value = '';
    setSelectedImageName(null);
    setImagePreview(storedImage);
    setState(null);
  }

  function fail(message: string) {
    submitting.current = false;
    setState({ ok: false, error: { message } });
  }

  // Runs only after the shared schema accepted the values; otherwise the errors are shown at the fields.
  async function saveProduct() {
    const values = form.getValues();
    const required = values.locationIds.length ? values.locationIds : brandLocationIds;
    const toppingError = validateToppingConditions(values.toppingGroupConditions ?? {}, values.toppingGroupIds, brandToppingGroups, toppings, required)
      || validateToppingOverrides(values.toppingOverrides ?? {}, values.toppingGroupIds, brandToppingGroups, toppings, required);
    if (toppingError) return fail(toppingError);
    const data = new FormData(formElement.current!);
    // Serialize controlled values, including the brand and unchecked flags.
    for (const [key, value] of Object.entries(values)) {
      if (key === 'imageUrl') continue; // Keep the actual file from the native input.
      data.delete(key);
      if (key === 'toppingGroupConditions' || key === 'toppingOverrides') data.set(key, JSON.stringify(value ?? {}));
      else if (Array.isArray(value)) value.forEach(item => data.append(key, String(item)));
      else if ((key === 'priceDelivery' || key === 'priceMenuCard') && value === undefined) data.set(key, '');
      else if (value !== undefined && value !== null) data.set(key, String(value));
    }
    if (isEditing) data.set('originalBrandId', product!.brandId);
    else data.set('creationKey', creationKey.current ??= crypto.randomUUID());
    const image = data.get('imageUrl');
    const imageError = image instanceof File ? productImageInputError(image) : null;
    if (imageError) return fail(imageError);
    setPending(true);
    setState(null);
    try {
      const result = await createOrUpdateProduct(null, data);
      setState(result);
      if (!result?.ok) submitting.current = false;
    } catch {
      fail('Could not contact the server. Your entries are preserved. Please try again.');
    } finally {
      setPending(false);
    }
  }

  function submitProduct(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    form.setValue('toppingOverrides', normalizeProductToppingOverrides(form.getValues('toppingOverrides') ?? {}, toppings));
    void form.handleSubmit(saveProduct, () => { submitting.current = false; })(event);
  }

  const fieldErrors = Object.entries(form.formState.errors)
    .map(([field, error]) => (typeof error?.message === 'string' && error.message) || `${field}: ugyldig værdi.`);
  const allergenIds = form.watch('allergenIds');
  // A deactivated allergen can no longer be chosen, but stays on the products that already have it.
  const selectableAllergens = allergens.filter(allergen => allergen.isActive || knownAllergenIds.includes(allergen.id))
    .map(allergen => ({ id: allergen.id, label: allergen.isActive ? allergen.allergenName : `${allergen.allergenName} (deaktiveret)` }));

  return (
    <div className="space-y-6">
      <Form {...form}>
        <form ref={formElement} onSubmit={submitProduct} className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold tracking-tight">{isEditing ? 'Redigér produkt' : 'Opret produkt'}</h1>
              <p className="text-muted-foreground">
                {isEditing ? `Du redigerer ${product?.productName ?? 'produktet'}.` : 'Udfyld oplysningerne om det nye produkt.'}
              </p>
            </div>
            <div className="flex gap-2">
              <Button type="button" variant="outline" asChild>
                <Link href="/superadmin/products">Annuller</Link>
              </Button>
              <Button type="submit" disabled={pending || state?.ok === true}>
                {pending || state?.ok === true ? <Loader2 className="animate-spin" /> : isEditing ? 'Gem ændringer' : 'Opret produkt'}
              </Button>
            </div>
          </div>

          {fieldErrors.length > 0 && (
            <div role="alert" className="rounded-md border border-destructive p-4 text-destructive">
              Ret de markerede felter: {fieldErrors.join(' ')}
            </div>
          )}
          {state && !state.ok && (
            <div role="alert" className="rounded-md border border-destructive p-4 text-destructive">
              {state.error.detail || state.error.message}
              {selectedImageName && (
                <div className="mt-3 space-y-2 text-foreground">
                  <p className="text-sm">Billedet er valgfrit. Du kan gemme uden at uploade den valgte fil.</p>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={pending}
                    onClick={event => {
                      const element = event.currentTarget.form;
                      clearSelectedImage();
                      element?.requestSubmit();
                    }}
                  >
                    {isEditing ? 'Gem uden at skifte billede' : 'Opret uden billede'}
                  </Button>
                </div>
              )}
            </div>
          )}

          <fieldset disabled={pending} className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="space-y-6 lg:col-span-2">
              <CoreDetailsCard productId={product?.id} brands={brands} brandCategories={brandCategories} pending={pending}>
                <ImageField
                  inputRef={imageInput}
                  disabled={pending || state?.ok === true}
                  preview={imagePreview}
                  selectedName={selectedImageName}
                  keepsExisting={Boolean(isEditing && product?.imageUrl)}
                  onSelect={selectImage}
                  onClear={clearSelectedImage}
                />
              </CoreDetailsCard>
              <TranslationCard />
              <Card>
                <CardHeader>
                  <CardTitle>Tilgængelighed og tilknytninger</CardTitle>
                  <CardDescription>Hvor og hvordan produktet vises.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <FormField
                    control={form.control}
                    name="isTestData"
                    render={({ field }) => (
                      <label className="flex gap-3 rounded-lg border p-4">
                        <input type="hidden" name="isTestData" value={field.value === true ? 'true' : 'false'} />
                        <Switch checked={field.value === true} onCheckedChange={field.onChange} />
                        <span>Testdata: skjul i menuen og afvis i checkout</span>
                      </label>
                    )}
                  />
                  {([
                    ['comboOnly', 'Kun i menuer', 'Retten vises ikke i webshoppen eller på QR-menukortet og kan kun vælges i menuer (Combo Deals).'],
                    ['dineInOnly', 'Kun i restauranten', 'Retten vises kun på QR-menukortet og kan ikke bestilles i webshoppen.'],
                  ] as const).map(([name, label, hint]) => (
                    <FormField
                      key={name}
                      control={form.control}
                      name={name}
                      render={({ field }) => (
                        <label className="flex gap-3 rounded-lg border p-4">
                          <Switch checked={field.value === true} onCheckedChange={field.onChange} aria-label={label} />
                          <span>
                            <span className="block font-medium">{label}</span>
                            <span className="block text-sm text-muted-foreground">{hint}</span>
                          </span>
                        </label>
                      )}
                    />
                  ))}
                  <FormField
                    control={form.control}
                    name="locationIds"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Sælges på lokationer</FormLabel>
                        <FormDescription>Vælges ingen lokation, sælges produktet på alle brandets aktive lokationer.</FormDescription>
                        <IdCheckboxList
                          name="locationIds"
                          idPrefix="loc"
                          items={brandLocations.map(location => ({ id: location.id, label: location.name }))}
                          value={field.value}
                          onChange={field.onChange}
                        />
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="allergenIds"
                    render={() => (
                      <FormItem>
                        <FormLabel>Allergener</FormLabel>
                        {removedAllergens > 0 && (
                          <FormDescription role="status">
                            {removedAllergens} allergen(er) findes ikke længere og er fjernet fra produktet. Gem for at rydde op.
                          </FormDescription>
                        )}
                        <IdCheckboxList
                          name="allergenIds"
                          idPrefix="alg"
                          items={selectableAllergens}
                          value={allergenIds}
                          onChange={value => form.setValue('allergenIds', value, { shouldDirty: true, shouldValidate: true })}
                        />
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </CardContent>
              </Card>
            </div>
            <div className="space-y-6">
              <ConfigurationCard />
            </div>
            <ToppingsCard groups={brandToppingGroups} toppings={toppings} brandLocationIds={brandLocationIds} />
          </fieldset>
        </form>
      </Form>
    </div>
  );
}
