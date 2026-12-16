'use client';

import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useEffect, useTransition } from 'react';
import Link from '@/components/superadmin/admin-link';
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
import type { Category, Brand, Location } from '@/types';
import { createOrUpdateCategory } from '@/app/superadmin/categories/actions';
import { useToast } from '@/hooks/use-toast';
import { Loader2 } from 'lucide-react';
import { BrandLocationPicker } from '@/components/superadmin/catalog-list/brand-location-picker';
import { categoryBrandIds } from '@/components/superadmin/catalog-list/filter';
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
import { Switch } from '../ui/switch';
import { Textarea } from '../ui/textarea';
import { icons } from 'lucide-react';
import { Separator } from '../ui/separator';

const categorySchema = z.object({
  id: z.string().optional(),
  brandIds: z
    .array(z.string())
    .min(1, 'Vælg mindst ét brand.'),
  locationIds: z
    .array(z.string())
    .min(1, { message: 'Vælg mindst én lokation.' }),
  categoryName: z
    .string()
    .min(2, { message: 'Kategorinavnet skal være mindst 2 tegn.' }),
  description: z.string().optional(),
  isActive: z.boolean().default(true),
  sortOrder: z.coerce.number().optional(),
  icon: z.string().optional(),
});

type CategoryFormValues = z.infer<typeof categorySchema>;

interface CategoryFormPageProps {
  category?: Category;
  brands: Brand[];
  locations: Location[];
}

export function CategoryFormPage({
  category,
  brands,
  locations,
}: CategoryFormPageProps) {
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();

  const form = useForm<CategoryFormValues>({
    resolver: zodResolver(categorySchema) as any,
    defaultValues: (category
      ? {
          ...category,
          brandIds: categoryBrandIds(category, locations),
          isActive:
            typeof (category as any).isActive === 'boolean'
              ? (category as any).isActive
              : true,
        }
      : {
          brandIds: [],
          locationIds: [],
          categoryName: '',
          description: '',
          isActive: true,
          icon: '',
        }) as any,
  });

  const { control, watch, setValue, reset, formState: { isSubmitted } } = form;
  const watchedBrandIds = watch('brandIds');
  const watchedLocationIds = watch('locationIds');

  useEffect(() => {
    if (category) {
      reset({
        ...(category as any),
        brandIds: categoryBrandIds(category, locations),
        isActive:
          typeof (category as any).isActive === 'boolean'
            ? (category as any).isActive
            : true,
      } as any);
    }
  }, [category, reset, locations]);

  const title = category
    ? 'Redigér kategori'
    : 'Opret kategori';
  const description = category
    ? `Du redigerer ${category.categoryName}.`
    : 'Udfyld oplysningerne om den nye kategori.';

  const onSubmit = (data: CategoryFormValues) => {
    const formData = new FormData();
    // The brand follows from the chosen locations on the server; brandIds only drive the picker.
    Object.entries(data).forEach(([key, value]) => {
      if (key !== 'brandIds' && value !== undefined && value !== null) {
        if (key === 'isActive') {
          if (value) formData.append(key, 'on');
        } else if (Array.isArray(value)) {
          value.forEach(item =>
            formData.append(key, String(item)),
          );
        } else {
          formData.append(key, String(value));
        }
      }
    });

    startTransition(async () => {
      const result = await createOrUpdateCategory(
        null,
        formData,
      );
      if (result?.error) {
        toast({
          variant: 'destructive',
          title: 'Fejl',
          description: result.message,
        });
      } else {
        toast({
          title: 'Gemt',
          description: `Kategorien er ${category ? 'opdateret' : 'oprettet'}.`,
        });
      }
    });
  };

  const iconList = Object.keys(icons);

  return (
    <Form {...(form as any)}>
      <form
        onSubmit={form.handleSubmit(onSubmit as any)}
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
            <Button variant="outline" asChild>
              <Link href="/superadmin/categories">
                Annuller
              </Link>
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? (
                <Loader2 className="animate-spin" />
              ) : category ? (
                'Gem ændringer'
              ) : (
                'Opret kategori'
              )}
            </Button>
          </div>
        </div>

        <Card>
          <CardContent className="space-y-4 pt-6">
            <FormField
              control={control}
              name="categoryName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Kategorinavn</FormLabel>
                  <FormControl>
                    <Input
                      placeholder="fx Pizza, Salater, Drikkevarer"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Beskrivelse (valgfri)</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="En kort beskrivelse af kategorien."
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
              name="icon"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Ikon (valgfrit)</FormLabel>
                  <Select
                    onValueChange={field.onChange}
                    value={field.value || ''}
                  >
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Vælg et ikon" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {iconList.map(iconName => (
                        <SelectItem
                          key={iconName}
                          value={iconName}
                        >
                          {iconName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormDescription>
                    Ikonet vises ved siden af kategorinavnet.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <Separator />

            <FormField
              control={control}
              name="brandIds"
              render={() => (
                <FormItem>
                  <FormLabel>Brands og lokationer</FormLabel>
                  <BrandLocationPicker
                    multiple
                    brands={brands}
                    locations={locations}
                    brandIds={watchedBrandIds ?? []}
                    locationIds={watchedLocationIds ?? []}
                    onChange={value => {
                      setValue('brandIds', value.brandIds, { shouldValidate: isSubmitted });
                      setValue('locationIds', value.locationIds, { shouldValidate: isSubmitted });
                    }}
                  />
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={control}
              name="locationIds"
              render={() => <FormItem><FormMessage /></FormItem>}
            />

            <FormField
              control={control}
              name="isActive"
              render={({ field }) => (
                <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4">
                  <div className="space-y-0.5">
                    <FormLabel>Aktiv</FormLabel>
                    <FormDescription>
                      Vises kategorien i menuen?
                    </FormDescription>
                  </div>
                  <FormControl>
                    <Switch
                      name="isActive"
                      checked={!!field.value}
                      onCheckedChange={field.onChange}
                    />
                  </FormControl>
                </FormItem>
              )}
            />
          </CardContent>
        </Card>
      </form>
    </Form>
  );
}
