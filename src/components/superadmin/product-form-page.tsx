'use client';

import { z } from 'zod';
import { ProductToppingEditor, normalizeProductToppingOverrides } from './product-topping-editor';
import { toppingOverridesSchema, validateToppingOverrides } from '@/lib/superadmin/topping-catalog-schema';
import { ToppingConditionEditor } from './topping-condition-editor';
import { toppingConditionsSchema, validateToppingConditions } from '@/lib/topping-condition-validation';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import {
  useRef,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { PRODUCT_IMAGE_ACCEPT, productImageInputError } from '@/lib/product-image';
import Link from '@/components/superadmin/admin-link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';

import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { ScrollArea } from '@/components/ui/scroll-area';

import type {
  Allergen,
  Brand,
  Category,
  Location,
  Product,
  ToppingGroup,
  Topping,
} from '@/types';
import {
  createOrUpdateProduct,
  type FormState,
} from '@/app/superadmin/products/actions';
import { useToast } from '@/hooks/use-toast';
import { safeImage } from '@/lib/images';
import { MENU_CARD_LIMITS, productTranslationSchema } from '@/lib/menu-card/schema';
import { suggestProductTranslation } from '@/app/superadmin/products/translation-actions';

type ProductFlag =
  | 'isTestData'
  | 'isActive'
  | 'isFeatured'
  | 'isNew'
  | 'isPopular';

function asBool(value: unknown): boolean | undefined {
  if (value === true || value === false) {
    return value;
  }

  if (value === null || value === undefined) {
    return undefined;
  }

  const normalizedValue = String(value)
    .toLowerCase()
    .trim();

  return [
    '1',
    'true',
    'on',
    'yes',
    'checked',
  ].includes(normalizedValue);
}

const baseFields = {
  id: z.string().optional().nullable(),

  brandId: z
    .string()
    .min(1, 'A brand must be selected.'),

  locationIds: z
    .array(z.string())
    .optional()
    .default([]),

  categoryId: z
    .string()
    .min(1, 'A category must be selected.'),

  productName: z
    .string()
    .min(
      2,
      'Product name must be at least 2 characters.',
    ),

  description: z.string().optional(),

  price: z.coerce
    .number()
    .min(
      0,
      'Price must be a non-negative number.',
    ),

  priceDelivery: z.coerce
    .number()
    .min(
      0,
      'Delivery price must be a non-negative number.',
    )
    .optional(),

  priceMenuCard: z.coerce
    .number()
    .min(0, 'Menukort-prisen skal være 0 eller mere.')
    .optional(),

  enProductName: productTranslationSchema.shape.productName.default(''),
  enDescription: productTranslationSchema.shape.description.default(''),

  allergenIds: z
    .array(z.string())
    .optional()
    .default([]),

  toppingGroupIds: z
    .array(z.string())
    .optional()
    .default([]),

  toppingGroupConditions: toppingConditionsSchema,
  toppingOverrides: toppingOverridesSchema.default({}),
  isTestData: z.preprocess(asBool,z.boolean()).optional(),
  comboOnly: z.preprocess(asBool,z.boolean()).optional(),
  dineInOnly: z.preprocess(asBool,z.boolean()).optional(),
  imageUrl: z.any().optional(),
};

const createSchema = z.object({
  ...baseFields,

  isActive: z
    .preprocess(asBool, z.boolean())
    .optional()
    .default(false),

  isFeatured: z
    .preprocess(asBool, z.boolean())
    .optional()
    .default(false),

  isNew: z
    .preprocess(asBool, z.boolean())
    .optional()
    .default(false),

  isPopular: z
    .preprocess(asBool, z.boolean())
    .optional()
    .default(false),
});

const updateSchema = z.object({
  ...baseFields,

  isActive: z
    .preprocess(asBool, z.boolean())
    .optional(),

  isFeatured: z
    .preprocess(asBool, z.boolean())
    .optional(),

  isNew: z
    .preprocess(asBool, z.boolean())
    .optional(),

  isPopular: z
    .preprocess(asBool, z.boolean())
    .optional(),
});

type ProductFormValues = z.output<
  typeof createSchema
>;

interface ProductFormPageProps {
  product?: Product;
  brands: Brand[];
  locations: Location[];
  categories: Category[];
  toppingGroups: ToppingGroup[];
  toppings?: Topping[];
  allergens: Allergen[];
}

function SubmitButton({
  isEditing, pending,
}: {
  isEditing: boolean;
  pending: boolean;
}) {

  return (
    <Button type="submit" disabled={pending}>
      {pending ? (
        <Loader2 className="animate-spin" />
      ) : isEditing ? (
        'Save Changes'
      ) : (
        'Create Product'
      )}
    </Button>
  );
}

function uniq<T>(
  values: T[] | undefined | null,
): T[] {
  return Array.from(
    new Set(
      (values ?? []).filter(
        (value): value is T =>
          value !== null &&
          value !== undefined,
      ),
    ),
  );
}

export function ProductFormPage({
  product,
  brands,
  locations,
  categories,
  toppingGroups,
  toppings = [],
  allergens,
}: ProductFormPageProps) {
  const { toast } = useToast();
  const router = useRouter();

  const [state, setState] = useState<FormState>(null);
  const [pending, setPending] = useState(false);
  const submitting = useRef(false);
  const creationKey = useRef<string | null>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const imageReadVersion = useRef(0);
  const [selectedImageName, setSelectedImageName] = useState<string | null>(null);

  const [suggesting, setSuggesting] = useState(false);
  const [suggested, setSuggested] = useState(false);

  // Fills the English inputs from the current Danish text; saving the product approves it.
  async function suggestEnglish() {
    const { brandId, locationIds, productName, description } = form.getValues();
    if (!productName?.trim() && !description?.trim()) {
      toast({ variant: 'destructive', title: 'Udfyld dansk navn eller beskrivelse først.' });
      return;
    }
    setSuggesting(true);
    try {
      const result = await suggestProductTranslation({ brandId, locationIds, productName: productName ?? '', description: description ?? '' });
      if (!result.ok) {
        toast({ variant: 'destructive', title: result.error });
        return;
      }
      form.setValue('enProductName', result.suggestion.productName, { shouldDirty: true });
      form.setValue('enDescription', result.suggestion.description, { shouldDirty: true });
      setSuggested(true);
    } catch {
      toast({ variant: 'destructive', title: 'Oversættelsen kunne ikke laves. Prøv igen.' });
    } finally {
      setSuggesting(false);
    }
  }

  function clearSelectedImage() {
    imageReadVersion.current++;
    if (imageInput.current) imageInput.current.value = '';
    setSelectedImageName(null);
    setImagePreview(typeof product?.imageUrl === 'string' ? product.imageUrl : null);
    setState(null);
  }

  async function submitProduct(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    const values = form.getValues();
    values.toppingOverrides = normalizeProductToppingOverrides(values.toppingOverrides, toppings);
    form.setValue('toppingOverrides', values.toppingOverrides);
    const conditionError = validateToppingConditions(values.toppingGroupConditions, values.toppingGroupIds,
      brandToppingGroups, toppings, values.locationIds.length ? values.locationIds : brandLocations.map(l => l.id));
    if (conditionError) { setState({ ok: false, error: { message: conditionError } }); return; }
    const overrideError = validateToppingOverrides(values.toppingOverrides, values.toppingGroupIds,
      brandToppingGroups, toppings, values.locationIds.length ? values.locationIds : brandLocations.map(l => l.id));
    if (overrideError) { setState({ ok: false, error: { message: overrideError } }); return; }
    const data = new FormData(event.currentTarget);
    // Serialize controlled values, including the brand and unchecked flags.
    for (const [key, value] of Object.entries(values)) {
      if (key === 'imageUrl') continue; // Keep the actual file from the native input.
      data.delete(key);
      if (key === 'toppingGroupConditions' || key === 'toppingOverrides') data.set(key, JSON.stringify(value));
      else if (Array.isArray(value)) value.forEach(item => data.append(key, String(item)));
      else if ((key === 'priceDelivery' || key === 'priceMenuCard') && value === undefined) data.set(key, '');
      else if (value !== undefined && value !== null) data.set(key, String(value));
    }
    if (isEditing) data.set('originalBrandId', product!.brandId);
    if (!isEditing) {
      creationKey.current ??= crypto.randomUUID();
      data.set('creationKey', creationKey.current);
    }
    const image = data.get('imageUrl');
    const imageError = image instanceof File ? productImageInputError(image) : null;
    if (imageError) {
      setState({ ok: false, error: { message: imageError } });
      return;
    }
    submitting.current = true;
    setPending(true);
    setState(null);
    try {
      const result = await createOrUpdateProduct(null, data);
      setState(result);
      if (!result?.ok) submitting.current = false;
    } catch {
      submitting.current = false;
      setState({ ok: false, error: { message: 'Could not contact the server. Your entries are preserved. Please try again.' } });
    } finally {
      setPending(false);
    }
  }

  const [imagePreview, setImagePreview] =
    useState<string | null>(
      typeof product?.imageUrl === 'string'
        ? product.imageUrl
        : null,
    );

  const isEditing = Boolean(product);

  const form = useForm<ProductFormValues>({
    resolver: zodResolver(
      isEditing ? updateSchema : createSchema,
    ) as any,

    mode: 'onSubmit',

    defaultValues: product
      ? {
          id: product.id ?? '',
          brandId: product.brandId ?? '',
          categoryId: product.categoryId ?? '',
          productName:
            product.productName ?? '',
          description:
            product.description ?? '',
          price: product.price ?? 0,
          priceDelivery:
            product.priceDelivery,
          priceMenuCard: product.priceMenuCard,
          enProductName: product.translations?.en?.productName ?? '',
          enDescription: product.translations?.en?.description ?? '',
          isActive:
            product.isActive ?? false,
          isTestData: product.isTestData || false,
          comboOnly: product.comboOnly === true,
          dineInOnly: product.dineInOnly === true,
          isFeatured:
            product.isFeatured ?? false,
          isNew: product.isNew ?? false,
          isPopular:
            product.isPopular ?? false,
          locationIds: uniq(
            product.locationIds,
          ),
          allergenIds: uniq(
            product.allergenIds,
          ),
          toppingGroupIds: uniq(
            product.toppingGroupIds,
          ),
          toppingGroupConditions: product.toppingGroupConditions || {},
          toppingOverrides: (product as Product & { toppingOverrides?: z.infer<typeof toppingOverridesSchema> }).toppingOverrides || {},
          imageUrl: product.imageUrl,
        }
      : {
          id: '',
          brandId: '',
          categoryId: '',
          productName: '',
          description: '',
          price: 0,
          priceDelivery: undefined,
          priceMenuCard: undefined,
          enProductName: '',
          enDescription: '',
          isActive: true,
          isTestData: false,
          comboOnly: false,
          dineInOnly: false,
          isFeatured: false,
          isNew: false,
          isPopular: false,
          locationIds: [],
          allergenIds: [],
          toppingGroupIds: [],
          toppingGroupConditions: {},
          toppingOverrides: {},
          imageUrl: undefined,
        },
  });

  const selectedBrandId =
    form.watch('brandId');

  const {
    brandLocations,
    brandCategories,
    brandToppingGroups,
  } = useMemo(() => {
    if (!selectedBrandId) {
      return {
        brandLocations: [],
        brandCategories: [],
        brandToppingGroups: [],
      };
    }

    const locationsForBrand =
      locations.filter(
        location =>
          location.brandId ===
          selectedBrandId,
      );

    const brandLocationIds = new Set(
      locationsForBrand
        .map(location => location.id)
        .filter(
          (id): id is string =>
            typeof id === 'string' &&
            id.length > 0,
        ),
    );

    const categoriesForBrand =
      categories.filter(category => {
        const categoryLocationIds =
          Array.isArray(
            category.locationIds,
          )
            ? category.locationIds
            : [];

        return categoryLocationIds.some(
          locationId =>
            brandLocationIds.has(
              locationId,
            ),
        );
      });

    const toppingGroupsForBrand =
      toppingGroups.filter(
        toppingGroup => {
          const toppingLocationIds =
            Array.isArray(
              toppingGroup.locationIds,
            )
              ? toppingGroup.locationIds
              : [];

          return toppingLocationIds.some(
            locationId =>
              brandLocationIds.has(
                locationId,
              ),
          );
        },
      );

    return {
      brandLocations: locationsForBrand,
      brandCategories:
        categoriesForBrand,
      brandToppingGroups:
        toppingGroupsForBrand,
    };
  }, [
    selectedBrandId,
    locations,
    categories,
    toppingGroups,
  ]);

  useEffect(() => {
    const currentCategoryId =
      form.getValues('categoryId');

    if (
      currentCategoryId &&
      !brandCategories.some(
        category =>
          category.id ===
          currentCategoryId,
      )
    ) {
      form.setValue('categoryId', '', {
        shouldDirty: true,
        shouldValidate: true,
      });
    }

    const validLocationIds = new Set(
      brandLocations
        .map(location => location.id)
        .filter((id): id is string => Boolean(id)),
    );
    const currentLocationIds = uniq(
      form.getValues('locationIds'),
    );
    const nextLocationIds = currentLocationIds.filter(
      locationId => validLocationIds.has(locationId),
    );
    if (nextLocationIds.length !== currentLocationIds.length) {
      form.setValue('locationIds', nextLocationIds, {
        shouldDirty: true,
        shouldValidate: true,
      });
    }

    const validToppingGroupIds = new Set(
      brandToppingGroups
        .map(group => group.id)
        .filter((id): id is string => Boolean(id)),
    );
    const currentToppingGroupIds = uniq(
      form.getValues('toppingGroupIds'),
    );
    const nextToppingGroupIds = currentToppingGroupIds.filter(
      groupId => validToppingGroupIds.has(groupId),
    );
    if (nextToppingGroupIds.length !== currentToppingGroupIds.length) {
      form.setValue('toppingGroupIds', nextToppingGroupIds, {
        shouldDirty: true,
        shouldValidate: true,
      });
    }
  }, [
    selectedBrandId,
    brandCategories,
    brandLocations,
    brandToppingGroups,
    form,
  ]);

  useEffect(() => {
    if (!state) {
      return;
    }

    if (state.ok) {
      toast({
        title: 'Success!',
        description: `Product ${
          isEditing
            ? 'updated'
            : 'created'
        } successfully.`,
      });

      router.push(
        '/superadmin/products',
      );

      return;
    }

    if (state.error) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description:
          state.error.detail ||
          state.error.message,
      });
    }
  }, [
    state,
    toast,
    router,
    isEditing,
  ]);

  const title = isEditing
    ? 'Edit Product'
    : 'Create New Product';

  const description = isEditing
    ? `Editing details for ${
        product?.productName ??
        'product'
      }.`
    : 'Fill in the details for the new product.';

  const allergenIds = uniq(
    form.watch('allergenIds'),
  );

  function updateExclusiveFlag(
    activeFlag: ProductFlag,
    checked: boolean,
  ) {
    form.setValue(
      activeFlag,
      checked,
      {
        shouldDirty: true,
        shouldValidate: true,
      },
    );

    if (!checked) {
      return;
    }

    const mutuallyExclusiveFlags: ProductFlag[] =
      [
        'isFeatured',
        'isNew',
        'isPopular',
      ];

    mutuallyExclusiveFlags.forEach(
      flag => {
        if (flag !== activeFlag) {
          form.setValue(flag, false, {
            shouldDirty: true,
            shouldValidate: true,
          });
        }
      },
    );
  }

  return (
    <div className="space-y-6">
      <Form {...form}>
        <form
          onSubmit={submitProduct}
          className="space-y-6"
        >
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold tracking-tight">
                {title}
              </h1>

              <p className="text-muted-foreground">
                {description}
              </p>
            </div>

            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                asChild
              >
                <Link href="/superadmin/products">
                  Cancel
                </Link>
              </Button>

              <SubmitButton
                isEditing={isEditing}
                pending={pending || state?.ok === true}
              />
            </div>
          </div>

          {state && !state.ok && (
            <div role="alert" className="rounded-md border border-destructive p-4 text-destructive">
              {state.error.detail || state.error.message}
              {selectedImageName && (
                <div className="mt-3 space-y-2 text-foreground">
                  <p className="text-sm">Images are optional. You can save without uploading the selected file.</p>
                  <Button type="button" variant="outline" disabled={pending} onClick={event => {
                    const element = event.currentTarget.form;
                    clearSelectedImage();
                    element?.requestSubmit();
                  }}>
                    {isEditing ? 'Save without replacing image' : 'Create without image'}
                  </Button>
                </div>
              )}
            </div>
          )}
          <fieldset disabled={pending} className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="space-y-6 lg:col-span-2">
              <Card>
                <CardHeader>
                  <CardTitle>
                    Core Details
                  </CardTitle>

                  <CardDescription>
                    Public-facing product
                    information.
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-4">
                  {isEditing &&
                    product?.id && (
                      <input
                        type="hidden"
                        name="id"
                        value={product.id}
                      />
                    )}

                  <FormField
                    control={form.control}
                    name="brandId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>
                          Brand
                        </FormLabel>

                        <Select
                          onValueChange={value => {
                            field.onChange(
                              value,
                            );
                          }}
                          value={
                            field.value ?? ''
                          }
                          disabled={pending}
                        >
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Select a brand" />
                            </SelectTrigger>
                          </FormControl>

                          <SelectContent>
                            {brands.map(
                              brand => (
                                <SelectItem
                                  key={
                                    brand.id
                                  }
                                  value={
                                    brand.id
                                  }
                                >
                                  {
                                    brand.name
                                  }
                                </SelectItem>
                              ),
                            )}
                          </SelectContent>
                        </Select>

                        <input type="hidden" name="brandId" value={field.value ?? ''} />
                        {isEditing && (
                          <FormDescription>
                            Changing brand moves this product. Choose a category and locations
                            for the new brand. Incompatible selections are cleared; prices and
                            the existing image are kept.
                          </FormDescription>
                        )}

                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="productName"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>
                          Product Name
                        </FormLabel>

                        <FormControl>
                          <Input
                            placeholder="e.g., Margherita Pizza"
                            {...field}
                            value={
                              field.value ??
                              ''
                            }
                            name="productName"
                          />
                        </FormControl>

                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="description"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>
                          Description
                        </FormLabel>

                        <FormControl>
                          <Textarea
                            placeholder="A short, tasty description."
                            {...field}
                            value={
                              field.value ??
                              ''
                            }
                            name="description"
                          />
                        </FormControl>

                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <FormField
                      control={form.control}
                      name="categoryId"
                      render={({
                        field,
                      }) => (
                        <FormItem>
                          <FormLabel>
                            Category
                          </FormLabel>

                          <Select
                            onValueChange={
                              field.onChange
                            }
                            value={
                              field.value ??
                              ''
                            }
                            disabled={
                              !selectedBrandId
                            }
                          >
                            <FormControl>
                              <SelectTrigger>
                                <SelectValue placeholder="Select a category" />
                              </SelectTrigger>
                            </FormControl>

                            <SelectContent>
                              {brandCategories.map(
                                category => (
                                  <SelectItem
                                    key={
                                      category.id
                                    }
                                    value={
                                      category.id
                                    }
                                  >
                                    {
                                      category.categoryName
                                    }
                                  </SelectItem>
                                ),
                              )}
                            </SelectContent>
                          </Select>

                          <input
                            type="hidden"
                            name="categoryId"
                            value={
                              field.value ??
                              ''
                            }
                          />

                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="price"
                      render={({
                        field,
                      }) => (
                        <FormItem>
                          <FormLabel>
                            Price (Pickup)
                          </FormLabel>

                          <FormControl>
                            <Input
                              type="number"
                              inputMode="decimal"
                              step="0.01"
                              min="0"
                              placeholder="0.00"
                              name="price"
                              value={
                                field.value ??
                                ''
                              }
                              onBlur={
                                field.onBlur
                              }
                              ref={field.ref}
                              onChange={event => {
                                const value =
                                  event.target
                                    .value;

                                field.onChange(
                                  value === ''
                                    ? 0
                                    : Number(
                                        value,
                                      ),
                                );
                              }}
                            />
                          </FormControl>

                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <FormField
                      control={form.control}
                      name="priceDelivery"
                      render={({
                        field,
                      }) => (
                        <FormItem>
                          <FormLabel>
                            Price (Delivery)
                          </FormLabel>

                          <FormControl>
                            <Input
                              type="number"
                              inputMode="decimal"
                              step="0.01"
                              min="0"
                              name="priceDelivery"
                              value={
                                field.value ??
                                ''
                              }
                              onBlur={
                                field.onBlur
                              }
                              ref={field.ref}
                              onChange={event => {
                                const value =
                                  event.target
                                    .value;

                                field.onChange(
                                  value === ''
                                    ? undefined
                                    : Number(
                                        value,
                                      ),
                                );
                              }}
                            />
                          </FormControl>

                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="priceMenuCard"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Pris på menukort</FormLabel>
                          <FormControl>
                            <Input
                              type="number"
                              inputMode="decimal"
                              step="0.01"
                              min="0"
                              name="priceMenuCard"
                              value={field.value ?? ''}
                              onBlur={field.onBlur}
                              ref={field.ref}
                              onChange={event => field.onChange(event.target.value === '' ? undefined : Number(event.target.value))}
                            />
                          </FormControl>
                          <FormDescription>Tom = afhentningsprisen bruges. Vises kun på QR-menukortet.</FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <FormItem>
                    <FormLabel>
                      Product Image (optional)
                    </FormLabel>

                    <FormControl>
                      <Input
                        ref={imageInput}
                        name="imageUrl"
                        type="file"
                        accept={PRODUCT_IMAGE_ACCEPT}
                        disabled={pending || state?.ok === true}
                        onChange={event => {
                          const readVersion = ++imageReadVersion.current;
                          const file =
                            event.target
                              .files?.[0];
                          setSelectedImageName(file?.name || null);

                          if (file) {
                            const reader =
                              new FileReader();

                            reader.onloadend =
                              () => {
                                if (readVersion !== imageReadVersion.current) return;
                                setImagePreview(
                                  typeof reader.result ===
                                    'string'
                                    ? reader.result
                                    : null,
                                );
                              };

                            reader.readAsDataURL(
                              file,
                            );

                            return;
                          }

                          setImagePreview(
                            typeof product?.imageUrl ===
                              'string'
                              ? product.imageUrl
                              : null,
                          );
                        }}
                      />
                    </FormControl>

                    <FormDescription>
                      Optional. You can create the product now and add an image later. JPEG, PNG or AVIF. Maximum 5 MB.
                      {isEditing && product?.imageUrl && ' Without a new file, the existing image is kept.'}
                    </FormDescription>

                    {selectedImageName && (
                      <Button type="button" variant="outline" className="mt-2" disabled={pending || state?.ok === true} onClick={clearSelectedImage}>
                        Remove selected file
                      </Button>
                    )}

                    {imagePreview && (
                      <div className="relative mt-2 h-32 w-32">
                        <Image
                          src={safeImage(
                            imagePreview,
                          )}
                          alt="Image Preview"
                          fill
                          className="rounded-md border object-contain"
                          data-ai-hint="delicious food"
                        />
                      </div>
                    )}

                    <FormMessage />
                  </FormItem>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Engelsk (menukort)</CardTitle>
                  <CardDescription>Menukortet oversættes automatisk til engelsk. Skriv kun her, hvis du vil rette oversættelsen; teksten her bruges i stedet for den automatiske.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <FormField
                    control={form.control}
                    name="enProductName"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Navn på engelsk</FormLabel>
                        <FormControl><Input {...field} maxLength={MENU_CARD_LIMITS.productName} /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="enDescription"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Beskrivelse på engelsk</FormLabel>
                        <FormControl><Textarea {...field} maxLength={MENU_CARD_LIMITS.description} /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <div className="flex flex-wrap items-center gap-3">
                    <Button type="button" variant="outline" disabled={suggesting} onClick={suggestEnglish}>
                      {suggesting && <Loader2 className="animate-spin" />}
                      Foreslå oversættelse
                    </Button>
                    {suggested && <p className="text-sm text-muted-foreground" role="status">Forslag – gennemse og gem for at godkende.</p>}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>
                    Availability &amp;
                    Associations
                  </CardTitle>

                  <CardDescription>
                    Control where and how
                    this product appears.
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-4">
                  <FormField control={form.control} name="isTestData" render={({field})=><label className="flex gap-3 rounded-lg border p-4"><input type="hidden" name="isTestData" value={field.value === true ? 'true' : 'false'} /><Switch checked={field.value===true} onCheckedChange={field.onChange} /><span>Testdata: skjul i menuen og afvis i checkout</span></label>} />
                  <FormField control={form.control} name="comboOnly" render={({field})=><label className="flex gap-3 rounded-lg border p-4"><Switch checked={field.value===true} onCheckedChange={field.onChange} aria-label="Kun i menuer" /><span><span className="block font-medium">Kun i menuer</span><span className="block text-sm text-muted-foreground">Retten vises ikke i webshoppen eller på QR-menukortet og kan kun vælges i menuer (Combo Deals).</span></span></label>} />
                  <FormField control={form.control} name="dineInOnly" render={({field})=><label className="flex gap-3 rounded-lg border p-4"><Switch checked={field.value===true} onCheckedChange={field.onChange} aria-label="Kun i restauranten" /><span><span className="block font-medium">Kun i restauranten</span><span className="block text-sm text-muted-foreground">Retten vises kun på QR-menukortet og kan ikke bestilles i webshoppen.</span></span></label>} />
                  <FormField
                    control={form.control}
                    name="locationIds"
                    render={({ field }) => {
                      const selectedValues =
                        Array.isArray(
                          field.value,
                        )
                          ? field.value
                          : [];

                      return (
                        <FormItem>
                          <FormLabel>
                            Available at
                            Locations
                          </FormLabel>

                          <FormDescription>
                            If no locations
                            are selected, the
                            product will be
                            available at all
                            brand locations.
                          </FormDescription>

                          <ScrollArea className="h-40 rounded-md border">
                            <div className="p-4">
                              {brandLocations.map(
                                location => {
                                  const locationId =
                                    location.id;

                                  if (
                                    !locationId
                                  ) {
                                    return null;
                                  }

                                  const checkboxId = `loc-${locationId}`;

                                  return (
                                    <div
                                      key={
                                        locationId
                                      }
                                      className="mb-2 flex flex-row items-start space-x-3 space-y-0"
                                    >
                                      <Checkbox
                                        id={
                                          checkboxId
                                        }
                                        name="locationIds"
                                        value={
                                          locationId
                                        }
                                        checked={selectedValues.includes(
                                          locationId,
                                        )}
                                        onCheckedChange={checked => {
                                          const nextValues =
                                            checked ===
                                            true
                                              ? uniq(
                                                  [
                                                    ...selectedValues,
                                                    locationId,
                                                  ],
                                                )
                                              : selectedValues.filter(
                                                  (
                                                    value: string,
                                                  ) =>
                                                    value !==
                                                    locationId,
                                                );

                                          field.onChange(
                                            nextValues,
                                          );
                                        }}
                                      />

                                      <Label
                                        htmlFor={
                                          checkboxId
                                        }
                                        className="font-normal"
                                      >
                                        {
                                          location.name
                                        }
                                      </Label>
                                    </div>
                                  );
                                },
                              )}
                            </div>
                          </ScrollArea>

                          <FormMessage />
                        </FormItem>
                      );
                    }}
                  />

                  <FormField
                    control={form.control}
                    name="allergenIds"
                    render={() => (
                      <FormItem>
                        <FormLabel>
                          Allergens
                        </FormLabel>

                        <ScrollArea className="h-40 rounded-md border">
                          <div className="p-4">
                            {allergens.map(
                              allergen => {
                                const allergenId =
                                  allergen.id;

                                if (
                                  !allergenId
                                ) {
                                  return null;
                                }

                                const checkboxId = `alg-${allergenId}`;

                                return (
                                  <div
                                    key={
                                      allergenId
                                    }
                                    className="mb-2 flex flex-row items-start space-x-3 space-y-0"
                                  >
                                    <Checkbox
                                      id={
                                        checkboxId
                                      }
                                      name="allergenIds"
                                      value={
                                        allergenId
                                      }
                                      checked={allergenIds.includes(
                                        allergenId,
                                      )}
                                      onCheckedChange={checked => {
                                        const currentValues =
                                          form.getValues(
                                            'allergenIds',
                                          ) ??
                                          [];

                                        const nextValues =
                                          checked ===
                                          true
                                            ? uniq(
                                                [
                                                  ...currentValues,
                                                  allergenId,
                                                ],
                                              )
                                            : currentValues.filter(
                                                (
                                                  value: string,
                                                ) =>
                                                  value !==
                                                  allergenId,
                                              );

                                        form.setValue(
                                          'allergenIds',
                                          nextValues,
                                          {
                                            shouldDirty:
                                              true,
                                            shouldValidate:
                                              true,
                                          },
                                        );
                                      }}
                                    />

                                    <Label
                                      htmlFor={
                                        checkboxId
                                      }
                                      className="font-normal"
                                    >
                                      {
                                        allergen.allergenName
                                      }
                                    </Label>
                                  </div>
                                );
                              },
                            )}
                          </div>
                        </ScrollArea>

                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </CardContent>
              </Card>
            </div>

            <div className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle>
                    Configuration
                  </CardTitle>
                </CardHeader>

                <CardContent className="space-y-4">
                  <FormField
                    control={form.control}
                    name="isActive"
                    render={({ field }) => (
                      <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4">
                        <div className="space-y-0.5">
                          <FormLabel>
                            Active
                          </FormLabel>
                        </div>

                        <FormControl>
                          <Switch
                            name="isActive"
                            checked={
                              field.value ===
                              true
                            }
                            onCheckedChange={checked => {
                              field.onChange(
                                checked ===
                                  true,
                              );
                            }}
                          />
                        </FormControl>
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="isFeatured"
                    render={({ field }) => (
                      <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4">
                        <div className="space-y-0.5">
                          <FormLabel>
                            Featured
                          </FormLabel>
                        </div>

                        <FormControl>
                          <Switch
                            name="isFeatured"
                            checked={
                              field.value ===
                              true
                            }
                            onCheckedChange={checked => {
                              updateExclusiveFlag(
                                'isFeatured',
                                checked ===
                                  true,
                              );
                            }}
                          />
                        </FormControl>
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="isNew"
                    render={({ field }) => (
                      <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4">
                        <div className="space-y-0.5">
                          <FormLabel>
                            New Product
                          </FormLabel>
                        </div>

                        <FormControl>
                          <Switch
                            name="isNew"
                            checked={
                              field.value ===
                              true
                            }
                            onCheckedChange={checked => {
                              updateExclusiveFlag(
                                'isNew',
                                checked ===
                                  true,
                              );
                            }}
                          />
                        </FormControl>
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="isPopular"
                    render={({ field }) => (
                      <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4">
                        <div className="space-y-0.5">
                          <FormLabel>
                            Popular Product
                          </FormLabel>
                        </div>

                        <FormControl>
                          <Switch
                            name="isPopular"
                            checked={
                              field.value ===
                              true
                            }
                            onCheckedChange={checked => {
                              updateExclusiveFlag(
                                'isPopular',
                                checked ===
                                  true,
                              );
                            }}
                          />
                        </FormControl>
                      </FormItem>
                    )}
                  />
                </CardContent>
              </Card>
            </div>
            <Card className="min-w-0 lg:col-span-3">
              <CardHeader><CardTitle>Tilvalg på produktet</CardTitle><CardDescription>Grupper, rækkefølge, priser og standardvalg.</CardDescription></CardHeader>
              <CardContent className="space-y-6">
                  <ProductToppingEditor
                    groups={brandToppingGroups}
                    toppings={toppings.filter(topping => {
                      const ids = form.watch('locationIds');
                      return (ids.length ? ids : brandLocations.map(l => l.id)).every(id => topping.locationIds.includes(id));
                    })}
                    selectedGroupIds={form.watch('toppingGroupIds')}
                    overrides={form.watch('toppingOverrides')}
                    onGroupsChange={ids => {
                      form.setValue('toppingGroupIds', ids, { shouldDirty: true });
                      const attached = new Set(ids);
                      form.setValue('toppingGroupConditions', Object.fromEntries(Object.entries(form.getValues('toppingGroupConditions')).filter(([id]) => attached.has(id))), { shouldDirty: true });
                      const allowedOptions = new Set(toppings.filter(t => attached.has(t.groupId)).map(t => t.id));
                      form.setValue('toppingOverrides', Object.fromEntries(Object.entries(form.getValues('toppingOverrides')).filter(([id]) => allowedOptions.has(id))), { shouldDirty: true });
                    }}
                    onOverridesChange={value => form.setValue('toppingOverrides', value, { shouldDirty: true })}
                  />

                  <ToppingConditionEditor
                    groups={brandToppingGroups.filter(group => form.watch('toppingGroupIds').includes(group.id))}
                    toppings={toppings.filter(topping => {
                      const ids = form.watch('locationIds');
                      return (ids.length ? ids : brandLocations.map(l => l.id)).every(id => topping.locationIds.includes(id));
                    })}
                    value={form.watch('toppingGroupConditions')}
                    onChange={value => form.setValue('toppingGroupConditions', value, { shouldDirty: true })}
                  />

              </CardContent>
            </Card>
          </fieldset>
        </form>
      </Form>
    </div>
  );
}
