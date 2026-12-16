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
    .min(1, 'At least one brand must be selected.'),
  locationIds: z
    .array(z.string())
    .min(1, { message: 'At least one location must be selected.' }),
  categoryName: z
    .string()
    .min(2, { message: 'Category name must be at least 2 characters.' }),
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
    ? 'Edit Category'
    : 'Create New Category';
  const description = category
    ? `Editing details for ${category.categoryName}.`
    : 'Fill in the details for the new category.';

  const onSubmit = (data: CategoryFormValues) => {
    const formData = new FormData();
    Object.entries(data).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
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

    // Schema på action kræver brandId – vi sender første valgt brand.
    if (data.brandIds.length > 0) {
      formData.set('brandId', data.brandIds[0]);
    }

    startTransition(async () => {
      const result = await createOrUpdateCategory(
        null,
        formData,
      );
      if (result?.error) {
        toast({
          variant: 'destructive',
          title: 'Error',
          description: result.message,
        });
      } else {
        toast({
          title: 'Success!',
          description: `Category ${
            category ? 'updated' : 'created'
          }.`,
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
                Cancel
              </Link>
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? (
                <Loader2 className="animate-spin" />
              ) : category ? (
                'Save Changes'
              ) : (
                'Create Category'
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
                  <FormLabel>Category Name</FormLabel>
                  <FormControl>
                    <Input
                      placeholder="e.g., Pizza, Salads, Drinks"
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
                  <FormLabel>Description (Optional)</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="A short description of the category."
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
                  <FormLabel>Icon (Optional)</FormLabel>
                  <Select
                    onValueChange={field.onChange}
                    value={field.value || ''}
                  >
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select an icon" />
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
                    Select an icon to display next to the
                    category name.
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
                  <FormLabel>Brands and locations</FormLabel>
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
                    <FormLabel>Active</FormLabel>
                    <FormDescription>
                      Is this category currently visible on the
                      menu?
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
