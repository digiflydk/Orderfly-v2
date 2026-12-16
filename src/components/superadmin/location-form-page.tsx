'use client';
import { WorldlineSettings } from './worldline-settings';

import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useMemo, useState, useTransition } from 'react';
import Link from '@/components/superadmin/admin-link';
import Image from 'next/image';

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
import type { Location, Brand } from '@/types';
import { createOrUpdateLocation } from '@/app/superadmin/locations/actions';
import { useToast } from '@/hooks/use-toast';
import { Loader2 } from 'lucide-react';
import { countries } from '@/lib/countries';
import { locationSlugError, slugifyBrandName } from '@/lib/brand-subdomain';
import { deliveryMethodLabel, deliveryMethodLabelSchema, DELIVERY_METHOD_LABEL_MAX_LENGTH } from '@/lib/delivery-method-labels';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../ui/select';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../ui/card';
import { Separator } from '../ui/separator';
import { Switch } from '../ui/switch';
import { useAdminFormRecovery } from './use-admin-form-recovery';
import { LocationTerminalLogin } from './location-terminal-login';

const openingHoursSchema = z.object({
  isOpen: z.boolean().default(false),
  open: z.string(),
  close: z.string(),
});

const locationSchema = z.object({
  id: z.string().optional(),
  brandId: z.string().min(1, {
    message: 'Brand is required.',
  }),
  name: z.string().min(2, {
    message: 'Location name must be at least 2 characters.',
  }),
  slug: z.string().trim().min(1, {
    message: 'Slug is required.',
  }),
  street: z.string().min(2, 'Street name is required.'),
  zipCode: z
    .string()
    .min(2, 'PO Box / ZIP Code is required.'),
  city: z.string().min(2, 'City is required.'),
  country: z.string().min(2, 'Country is required.'),
  isActive: z.boolean().default(false),
  deliveryFee: z.coerce
    .number()
    .min(0, {
      message: 'Delivery fee must be a positive number.',
    }),
  minOrder: z.coerce
    .number()
    .min(0, {
      message: 'Minimum order must be a positive number.',
    }),
  imageUrl: z
    .string()
    .url({
      message: 'Please enter a valid URL.',
    })
    .optional()
    .or(z.literal('')),
  smileyUrl: z
    .string()
    .url({
      message: 'Please enter a valid URL.',
    })
    .optional()
    .or(z.literal('')),
  deliveryTypes: z
    .array(z.enum(['delivery', 'pickup']))
    .min(1, {
      message: 'At least one delivery type is required.',
    }),
  openingHours: z.object({
    monday: openingHoursSchema,
    tuesday: openingHoursSchema,
    wednesday: openingHoursSchema,
    thursday: openingHoursSchema,
    friday: openingHoursSchema,
    saturday: openingHoursSchema,
    sunday: openingHoursSchema,
  }),
  allowPreOrder: z.boolean().default(false),
  prep_time: z.coerce.number().min(0),
  delivery_time: z.coerce.number().min(0),
  travlhed_factor: z.enum(['normal', 'medium', 'høj']),
  manual_override: z.coerce
    .number()
    .min(0)
    .optional()
    .default(0),
  contactPhone: z.string().trim().max(30, { message: 'Telefonnummeret må højst være 30 tegn.' }).regex(/^[+0-9 ()-]*$/, { message: 'Telefonnummeret må kun indeholde tal, mellemrum, +, - og parenteser.' }).optional().or(z.literal('')),
  contactEmail: z.string().trim().max(200).email({ message: 'Indtast en gyldig e-mailadresse.' }).optional().or(z.literal('')),
  pickupLabel: deliveryMethodLabelSchema,
  deliveryLabel: deliveryMethodLabelSchema,
});

type LocationFormValues = z.infer<typeof locationSchema>;

type DayOfWeek =
  | 'monday'
  | 'tuesday'
  | 'wednesday'
  | 'thursday'
  | 'friday'
  | 'saturday'
  | 'sunday';

type OpeningHoursValues = Record<
  DayOfWeek,
  {
    isOpen: boolean;
    open: string;
    close: string;
  }
>;

interface LocationFormPageProps {
  location?: Location;
  brands: Brand[];
}

const daysOfWeek: DayOfWeek[] = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
];

function getDefaultOpeningHours(): OpeningHoursValues {
  return {
    monday: {
      isOpen: false,
      open: '09:00',
      close: '22:00',
    },
    tuesday: {
      isOpen: false,
      open: '09:00',
      close: '22:00',
    },
    wednesday: {
      isOpen: false,
      open: '09:00',
      close: '22:00',
    },
    thursday: {
      isOpen: false,
      open: '09:00',
      close: '22:00',
    },
    friday: {
      isOpen: false,
      open: '09:00',
      close: '22:00',
    },
    saturday: {
      isOpen: false,
      open: '09:00',
      close: '22:00',
    },
    sunday: {
      isOpen: false,
      open: '09:00',
      close: '22:00',
    },
  };
}

function timeOptions(
  start: number,
  end: number,
  step: number,
): Array<{ value: string; label: string }> {
  const options: Array<{
    value: string;
    label: string;
  }> = [];

  for (let i = start; i <= end; i += step) {
    options.push({
      value: String(i),
      label: `${i} min`,
    });
  }

  return options;
}

export function LocationFormPage({
  location,
  brands,
}: LocationFormPageProps) {
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();

  const storedSlug = location?.slug || '';
  // A stored address stays valid as it is; a new or changed one must follow the slug rules.
  const schema = useMemo(() => locationSchema.superRefine(({ slug }, ctx) => {
    const error = slug !== storedSlug ? locationSlugError(slug) : null;
    if (error) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['slug'], message: error });
  }), [storedSlug]);
  const [confirmSlugChange, setConfirmSlugChange] = useState(false);
  // The brand is fixed once set; only a location whose brand is missing can be assigned one.
  const brandLocked = !!location && brands.some(brand => brand.id === location.brandId);

  const form = useForm<LocationFormValues>({
    resolver: zodResolver(schema) as any,
    defaultValues: (location
      ? {
          ...location,
          isActive: location.isActive ?? false,
          allowPreOrder: location.allowPreOrder ?? false,
          deliveryTypes: location.deliveryTypes ?? [],
          openingHours:
            (location.openingHours as OpeningHoursValues) ??
            getDefaultOpeningHours(),
          imageUrl: location.imageUrl ?? '',
          smileyUrl: location.smileyUrl ?? '',
          deliveryFee: location.deliveryFee ?? 0,
          minOrder: location.minOrder ?? 0,
          prep_time: location.prep_time ?? 15,
          delivery_time: location.delivery_time ?? 20,
          travlhed_factor:
            location.travlhed_factor ?? 'normal',
          manual_override: location.manual_override ?? 0,
          contactPhone: location.contactPhone ?? '',
          contactEmail: location.contactEmail ?? '',
          pickupLabel: deliveryMethodLabel(location, 'pickup'),
          deliveryLabel: deliveryMethodLabel(location, 'delivery'),
        }
      : {
          brandId: '',
          name: '',
          slug: '',
          street: '',
          zipCode: '',
          city: '',
          country: '',
          isActive: true,
          allowPreOrder: false,
          deliveryFee: 0,
          minOrder: 0,
          deliveryTypes: ['delivery', 'pickup'],
          openingHours: getDefaultOpeningHours(),
          imageUrl: '',
          smileyUrl: '',
          prep_time: 15,
          delivery_time: 20,
          travlhed_factor: 'normal',
          manual_override: 0,
          contactPhone: '',
          contactEmail: '',
          pickupLabel: '',
          deliveryLabel: '',
        }) as any,
  });

  const control = form.control as any;
  const { handleSaveError, clearSaveError, recoveryNotice } = useAdminFormRecovery(form);
  const openingHours =
    (form.watch('openingHours') as OpeningHoursValues) ??
    getDefaultOpeningHours();
  const imageUrl = form.watch('imageUrl');
  const selectedBrandId = form.watch('brandId');

  const selectedBrand = useMemo(() => {
    return brands.find(
      brand => brand.id === selectedBrandId,
    );
  }, [selectedBrandId, brands]);

  const currencyLabel = selectedBrand
    ? `(${selectedBrand.currency})`
    : '';

  const handleApplyToAll = () => {
    const mondayHours = openingHours.monday;

    daysOfWeek.forEach(day => {
      if (day === 'monday') {
        return;
      }

      form.setValue(
        `openingHours.${day}.isOpen`,
        mondayHours.isOpen,
      );
      form.setValue(
        `openingHours.${day}.open`,
        mondayHours.open,
      );
      form.setValue(
        `openingHours.${day}.close`,
        mondayHours.close,
      );
    });
  };

  const onSubmit = (data: LocationFormValues) => {
    const formData = new FormData();

    Object.entries(data).forEach(([key, value]) => {
      if (key === 'openingHours') {
        const hoursByDay =
          value as OpeningHoursValues;

        Object.entries(hoursByDay).forEach(
          ([day, hours]) => {
            Object.entries(hours).forEach(
              ([hourKey, hourValue]) => {
                formData.append(
                  `openingHours.${day}.${hourKey}`,
                  String(hourValue),
                );
              },
            );
          },
        );

        return;
      }

      if (
        key === 'deliveryTypes' &&
        Array.isArray(value)
      ) {
        value.forEach(type => {
          formData.append(
            'deliveryTypes',
            String(type),
          );
        });

        return;
      }

      if (value !== null && value !== undefined) {
        formData.append(key, String(value));
      }
    });

    if (storedSlug && data.slug !== storedSlug && confirmSlugChange) formData.append('confirmSlugChange', 'on');

    startTransition(async () => {
      clearSaveError();
      try {
        const result = await (
          createOrUpdateLocation as any
        )(null, formData);

        if (result?.error) {
          toast({
            variant: 'destructive',
            title: 'Error',
            description:
              result.message ??
              'Failed to save location.',
          });
        } else {
          toast({
            title: 'Success!',
            description: `Location ${
              location ? 'updated' : 'created'
            }.`,
          });
        }
      } catch (error) {
        handleSaveError(error);
      }
    });
  };

  const title = location
    ? 'Edit Location'
    : 'Create New Location';

  const description = location
    ? `Editing details for ${location.name}.`
    : 'Fill in the details for the new location.';

  return (
    <>
    <Form {...(form as any)}>
      <form
        onSubmit={form.handleSubmit(onSubmit as any)}
        className="space-y-6"
      >
        {recoveryNotice}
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
              <Link href="/superadmin/locations">
                Cancel
              </Link>
            </Button>

            <Button
              type="submit"
              disabled={isPending}
            >
              {isPending ? (
                <Loader2 className="animate-spin" />
              ) : location ? (
                'Save Changes'
              ) : (
                'Create Location'
              )}
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <Card>
              <CardHeader>
                <CardTitle>
                  Location Details
                </CardTitle>
              </CardHeader>

              <CardContent className="space-y-4">
                <FormField
                  control={control}
                  name="brandId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Brand</FormLabel>

                      <Select
                        onValueChange={field.onChange}
                        value={field.value ?? ''}
                        disabled={isPending || brands.length === 0 || brandLocked}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select a brand" />
                          </SelectTrigger>
                        </FormControl>

                        <SelectContent>
                          {field.value && !brands.some(brand => brand.id === field.value) && (
                            <SelectItem value={field.value} disabled>Brand mangler. Vælg et brand.</SelectItem>
                          )}
                          {brands.map(brand => (
                            <SelectItem
                              key={brand.id}
                              value={brand.id}
                            >
                              {brand.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>

                      <FormDescription>
                        {brandLocked
                          ? 'Brandet kan ikke ændres. Opret en ny lokation under et andet brand i stedet.'
                          : brands.length === 0
                          ? 'Der er ingen brands at vælge. Opret et brand først.'
                          : 'Vælg det brand, som lokationen skal tilhøre.'}
                      </FormDescription>

                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        Location Name
                      </FormLabel>

                      <FormControl>
                        <Input
                          placeholder="Downtown"
                          {...field}
                          value={field.value ?? ''}
                          onChange={event => {
                            field.onChange(event);
                            // Only a new location gets its address from the name; renaming keeps the address.
                            if (!location) form.setValue('slug', slugifyBrandName(event.target.value));
                          }}
                        />
                      </FormControl>

                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={control}
                  name="slug"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>URL Slug</FormLabel>

                      <FormControl>
                        <Input
                          placeholder="downtown"
                          {...field}
                          value={field.value ?? ''}
                        />
                      </FormControl>

                      {storedSlug && field.value !== storedSlug && (
                        <label className="flex items-start gap-2 text-sm">
                          <input type="checkbox" checked={confirmSlugChange} onChange={event => setConfirmSlugChange(event.target.checked)} data-testid="confirm-location-slug-change" />
                          <span>Jeg forstår, at menuadressen /{storedSlug} holder op med at virke.</span>
                        </label>
                      )}

                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={control}
                  name="imageUrl"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        Location Image URL
                        (Optional)
                      </FormLabel>

                      <FormControl>
                        <Input
                          placeholder="https://example.com/image.webp"
                          {...field}
                          value={field.value ?? ''}
                        />
                      </FormControl>

                      {imageUrl && (
                        <div className="relative mt-2 h-32 w-48">
                          <Image
                            src={imageUrl}
                            alt="Location Preview"
                            fill
                            className="rounded-md border object-cover"
                            data-ai-hint="restaurant storefront"
                          />
                        </div>
                      )}

                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={control}
                  name="smileyUrl"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        Smiley URL (Optional)
                      </FormLabel>

                      <FormControl>
                        <Input
                          placeholder="https://www.findsmiley.dk/..."
                          {...field}
                          value={field.value ?? ''}
                        />
                      </FormControl>

                      <FormMessage />
                    </FormItem>
                  )}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Address</CardTitle>
              </CardHeader>

              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <FormField
                    control={control}
                    name="street"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>
                          Street &amp; No.
                        </FormLabel>

                        <FormControl>
                          <Input
                            placeholder="Main St 123"
                            {...field}
                            value={field.value ?? ''}
                          />
                        </FormControl>

                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={control}
                    name="zipCode"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>
                          PO Box / ZIP
                        </FormLabel>

                        <FormControl>
                          <Input
                            placeholder="12345"
                            {...field}
                            value={field.value ?? ''}
                          />
                        </FormControl>

                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <FormField
                    control={control}
                    name="city"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>City</FormLabel>

                        <FormControl>
                          <Input
                            placeholder="Anytown"
                            {...field}
                            value={field.value ?? ''}
                          />
                        </FormControl>

                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={control}
                    name="country"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>
                          Country
                        </FormLabel>

                        <Select
                          onValueChange={
                            field.onChange
                          }
                          value={
                            field.value ?? ''
                          }
                        >
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Select a country" />
                            </SelectTrigger>
                          </FormControl>

                          <SelectContent>
                            {countries.map(
                              country => (
                                <SelectItem
                                  key={
                                    country.code
                                  }
                                  value={
                                    country.code
                                  }
                                >
                                  {
                                    country.name
                                  }
                                </SelectItem>
                              ),
                            )}
                          </SelectContent>
                        </Select>

                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>
                  Opening Hours
                </CardTitle>
              </CardHeader>

              <CardContent className="space-y-4">
                {daysOfWeek.map(day => (
                  <div
                    key={day}
                    className="grid grid-cols-[1fr_auto_auto_auto] items-center gap-4"
                  >
                    <FormField
                      control={control}
                      name={
                        `openingHours.${day}.isOpen` as any
                      }
                      render={({ field }) => (
                        <FormItem className="flex flex-row items-center space-x-3 space-y-0">
                          <FormControl>
                            <Checkbox
                              checked={
                                field.value ===
                                true
                              }
                              onCheckedChange={checked =>
                                field.onChange(
                                  checked ===
                                    true,
                                )
                              }
                            />
                          </FormControl>

                          <FormLabel className="font-normal capitalize">
                            {day}
                          </FormLabel>
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={control}
                      name={
                        `openingHours.${day}.open` as any
                      }
                      render={({ field }) => (
                        <FormItem>
                          <FormControl>
                            <Input
                              type="time"
                              {...field}
                              value={
                                field.value ??
                                ''
                              }
                              disabled={
                                !openingHours[
                                  day
                                ]?.isOpen
                              }
                            />
                          </FormControl>
                        </FormItem>
                      )}
                    />

                    <span>-</span>

                    <FormField
                      control={control}
                      name={
                        `openingHours.${day}.close` as any
                      }
                      render={({ field }) => (
                        <FormItem>
                          <FormControl>
                            <Input
                              type="time"
                              {...field}
                              value={
                                field.value ??
                                ''
                              }
                              disabled={
                                !openingHours[
                                  day
                                ]?.isOpen
                              }
                            />
                          </FormControl>
                        </FormItem>
                      )}
                    />
                  </div>
                ))}

                <Separator />

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleApplyToAll}
                >
                  Apply Monday&apos;s Hours to All
                </Button>
              </CardContent>
            </Card>
          </div>

          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>
                  Time Settings
                </CardTitle>

                <CardDescription>
                  Configuration for calculating
                  pickup and delivery times.
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-4">
                <FormField
                  control={control}
                  name="prep_time"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        Preparation Time
                      </FormLabel>

                      <Select
                        value={String(
                          field.value ?? 15,
                        )}
                        onValueChange={value =>
                          field.onChange(
                            Number(value),
                          )
                        }
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>

                        <SelectContent>
                          {timeOptions(
                            5,
                            60,
                            5,
                          ).map(option => (
                            <SelectItem
                              key={
                                option.value
                              }
                              value={
                                option.value
                              }
                            >
                              {
                                option.label
                              }
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>

                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={control}
                  name="delivery_time"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        Delivery Time
                      </FormLabel>

                      <Select
                        value={String(
                          field.value ?? 20,
                        )}
                        onValueChange={value =>
                          field.onChange(
                            Number(value),
                          )
                        }
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>

                        <SelectContent>
                          {timeOptions(
                            5,
                            60,
                            5,
                          ).map(option => (
                            <SelectItem
                              key={
                                option.value
                              }
                              value={
                                option.value
                              }
                            >
                              {
                                option.label
                              }
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>

                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={control}
                  name="travlhed_factor"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        Busyness Factor
                      </FormLabel>

                      <Select
                        onValueChange={
                          field.onChange
                        }
                        value={
                          field.value ??
                          'normal'
                        }
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select factor" />
                          </SelectTrigger>
                        </FormControl>

                        <SelectContent>
                          <SelectItem value="normal">
                            Normal (+0 min)
                          </SelectItem>
                          <SelectItem value="medium">
                            Medium (+10 min)
                          </SelectItem>
                          <SelectItem value="høj">
                            High (+20 min)
                          </SelectItem>
                        </SelectContent>
                      </Select>

                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={control}
                  name="manual_override"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        Manual Time Override
                      </FormLabel>

                      <Select
                        value={String(
                          field.value ?? 0,
                        )}
                        onValueChange={value =>
                          field.onChange(
                            Number(value),
                          )
                        }
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>

                        <SelectContent>
                          <SelectItem value="0">
                            None
                          </SelectItem>

                          {timeOptions(
                            15,
                            120,
                            15,
                          ).map(option => (
                            <SelectItem
                              key={
                                option.value
                              }
                              value={
                                option.value
                              }
                            >
                              {
                                option.label
                              }
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>

                      <FormDescription>
                        If set, this value overrides
                        all other time calculations.
                      </FormDescription>

                      <FormMessage />
                    </FormItem>
                  )}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>
                  Configuration
                </CardTitle>
              </CardHeader>

              <CardContent className="space-y-4">
                <FormField
                  control={control}
                  name="isActive"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4">
                      <div className="space-y-0.5">
                        <FormLabel className="text-base">
                          Active
                        </FormLabel>

                        <FormDescription>
                          Is this location currently
                          accepting orders?
                        </FormDescription>
                      </div>

                      <FormControl>
                        <Switch
                          checked={
                            field.value === true
                          }
                          onCheckedChange={
                            field.onChange
                          }
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />

                <FormField
                  control={control}
                  name="allowPreOrder"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4">
                      <div className="space-y-0.5">
                        <FormLabel className="text-base">
                          Allow Pre-order
                        </FormLabel>

                        <FormDescription>
                          Can customers place orders
                          when closed?
                        </FormDescription>
                      </div>

                      <FormControl>
                        <Switch
                          name="allowPreOrder"
                          checked={
                            field.value === true
                          }
                          onCheckedChange={
                            field.onChange
                          }
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />

                <FormField
                  control={control}
                  name="deliveryTypes"
                  render={({ field }) => {
                    const currentValue:
                      | 'delivery'
                      | 'pickup'[] = field.value;

                    const selectedValues: Array<
                      'delivery' | 'pickup'
                    > = Array.isArray(
                      field.value,
                    )
                      ? field.value
                      : [];

                    return (
                      <FormItem>
                        <div className="mb-4">
                          <FormLabel className="text-base">
                            Delivery Types
                          </FormLabel>

                          <FormDescription>
                            Select the available
                            fulfillment methods.
                          </FormDescription>
                        </div>

                        <div className="flex flex-col space-y-2">
                          {(
                            [
                              'delivery',
                              'pickup',
                            ] as const
                          ).map(item => (
                            <FormItem
                              key={item}
                              className="flex flex-row items-start space-x-3 space-y-0"
                            >
                              <FormControl>
                                <Checkbox
                                  checked={selectedValues.includes(
                                    item,
                                  )}
                                  onCheckedChange={checked => {
                                    const nextValues =
                                      checked ===
                                      true
                                        ? Array.from(
                                            new Set([
                                              ...selectedValues,
                                              item,
                                            ]),
                                          )
                                        : selectedValues.filter(
                                            (
                                              value: 'delivery' | 'pickup',
                                            ) =>
                                              value !==
                                              item,
                                          );

                                    field.onChange(
                                      nextValues,
                                    );
                                  }}
                                />
                              </FormControl>

                              <FormLabel className="font-normal capitalize">
                                {item}
                              </FormLabel>
                            </FormItem>
                          ))}
                        </div>

                        <FormMessage />
                      </FormItem>
                    );
                  }}
                />

                <FormField
                  control={control}
                  name="deliveryFee"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        Delivery Fee{' '}
                        {currencyLabel}
                      </FormLabel>

                      <FormControl>
                        <Input
                          type="number"
                          step="0.5"
                          placeholder="0.00"
                          value={
                            field.value ?? ''
                          }
                          onChange={event =>
                            field.onChange(
                              event.target
                                .value === ''
                                ? 0
                                : Number(
                                    event.target
                                      .value,
                                  ),
                            )
                          }
                        />
                      </FormControl>

                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={control}
                  name="minOrder"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        Min. Order{' '}
                        {currencyLabel}
                      </FormLabel>

                      <FormControl>
                        <Input
                          type="number"
                          step="1"
                          placeholder="0"
                          value={
                            field.value ?? ''
                          }
                          onChange={event =>
                            field.onChange(
                              event.target
                                .value === ''
                                ? 0
                                : Number(
                                    event.target
                                      .value,
                                  ),
                            )
                          }
                        />
                      </FormControl>

                      <FormMessage />
                    </FormItem>
                  )}
                />

                <Separator />

                <div className="space-y-4" aria-label="Kontaktoplysninger">
                  <div>
                    <h3 className="font-semibold">Kontaktoplysninger</h3>
                    <p className="text-sm text-muted-foreground">Vises for kunderne under "i" på bestillingssiden. Lad et felt være tomt for at skjule det.</p>
                  </div>
                  {([
                    ['contactPhone', 'Telefon', '+45 12 34 56 78', 'tel'],
                    ['contactEmail', 'E-mail', 'kontakt@restaurant.dk', 'email'],
                  ] as const).map(([name, label, placeholder, type]) => (
                    <FormField key={name} control={control} name={name} render={({ field }) => (
                      <FormItem>
                        <FormLabel>{label}</FormLabel>
                        <FormControl><Input {...field} type={type} value={field.value ?? ''} placeholder={placeholder} /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                  ))}
                </div>

                <Separator />

                <div className="space-y-4" aria-label="Labels ved valg af leveringsmetode">
                  <div>
                    <h3 className="font-semibold">Labels ved valg af leveringsmetode</h3>
                    <p className="text-sm text-muted-foreground">Valgfri tekst på valget af afhentning eller levering. Teksten ændrer ikke priser eller rabatter. Lad feltet være tomt for at skjule labelen.</p>
                  </div>
                  {([
                    ['pickupLabel', 'Label til afhentning', 'Spar 25%'],
                    ['deliveryLabel', 'Label til levering', 'Gratis levering'],
                  ] as const).map(([name, label, placeholder]) => (
                    <FormField key={name} control={control} name={name} render={({ field }) => (
                      <FormItem>
                        <FormLabel>{label}</FormLabel>
                        <FormControl><Input {...field} value={field.value ?? ''} placeholder={placeholder} maxLength={DELIVERY_METHOD_LABEL_MAX_LENGTH} /></FormControl>
                        <FormDescription>Højst {DELIVERY_METHOD_LABEL_MAX_LENGTH} tegn. Vises kun, når leveringsmetoden er aktiv.</FormDescription>
                        <FormMessage />
                      </FormItem>
                    )} />
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </form>
    </Form>
    {location?.id && <LocationTerminalLogin key={location.id} locationId={location.id} locationName={location.name} brandSlug={brands.find(brand => brand.id === location.brandId)?.slug} />}
    {location?.id && <WorldlineSettings key={location.id} brandId={location.brandId} locationId={location.id} />}
    </>
  );
}
