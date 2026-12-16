'use client';

import { useState, useEffect, useTransition } from 'react';
import Link from '@/components/superadmin/admin-link';
import { useRouter } from 'next/navigation';
import { DndContext, closestCenter } from '@dnd-kit/core';
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PlusCircle, MoreHorizontal, Edit, Trash2, GripVertical } from "lucide-react";
import type { Category, Location, Brand } from '@/types';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { deleteCategory, updateCategorySortOrder } from './actions';
import { useToast } from '@/hooks/use-toast';
import { Badge } from '@/components/ui/badge';
import { DynamicIcon } from '@/components/superadmin/dynamic-icon';
import { ConfirmDeleteDialog } from '@/components/superadmin/confirm-delete-dialog';
import { CatalogListToolbar, CatalogPagination, useCatalogList } from '@/components/superadmin/catalog-list/catalog-list';
import { useCatalogReorder } from '@/components/superadmin/catalog-list/use-catalog-reorder';

type CategoryWithDetails = Category & { locationNames: string, brandIds: string[], brandName: string };

interface CategoriesClientPageProps {
    initialCategories: CategoryWithDetails[];
    locations: Location[];
    brands: Brand[];
}

function SortableCategoryRow({ category, dragDisabled, onDelete }: { category: CategoryWithDetails, dragDisabled: boolean, onDelete: () => void }) {
    const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: category.id, disabled: dragDisabled });

    return (
        <TableRow ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }}>
            <TableCell className="w-12 pl-4">
                <button type="button" {...attributes} {...listeners} disabled={dragDisabled} aria-label={`Flyt ${category.categoryName}`} className={dragDisabled ? 'p-2 opacity-40' : 'p-2 cursor-grab active:cursor-grabbing'} title={dragDisabled ? 'Ryd søgningen for at ændre rækkefølgen' : undefined}>
                    <GripVertical className="h-5 w-5 text-muted-foreground" />
                </button>
            </TableCell>
            <TableCell>
                {category.icon && <DynamicIcon name={category.icon} className="h-5 w-5" />}
            </TableCell>
            <TableCell className="font-medium">{category.categoryName}</TableCell>
            <TableCell>{category.brandName}</TableCell>
            <TableCell>{category.locationNames}</TableCell>
            <TableCell>{category.sortOrder}</TableCell>
            <TableCell>
                <Badge variant={category.isActive ? 'default' : 'secondary'}>
                    {category.isActive ? 'Aktiv' : 'Inaktiv'}
                </Badge>
            </TableCell>
            <TableCell className="text-right">
                <DropdownMenu modal={false}>
                    <DropdownMenuTrigger asChild>
                    <Button variant="ghost" className="h-8 w-8 p-0">
                        <span className="sr-only">Åbn menu</span>
                        <MoreHorizontal className="h-4 w-4" />
                    </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                    <DropdownMenuItem asChild>
                        <Link href={`/superadmin/categories/edit/${category.id}`}>
                        <Edit className="mr-2 h-4 w-4" />
                        Redigér
                        </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={onDelete} className="text-destructive">
                        <Trash2 className="mr-2 h-4 w-4" />
                        Slet
                    </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </TableCell>
        </TableRow>
    );
}

export function CategoriesClientPage({ initialCategories, locations, brands }: CategoriesClientPageProps) {
  const [categoryToDelete, setCategoryToDelete] = useState<CategoryWithDetails | null>(null);
  const [deleting, startDelete] = useTransition();
  const { toast } = useToast();
  const router = useRouter();

  const [orderedCategories, setOrderedCategories] = useState(initialCategories);
  useEffect(() => setOrderedCategories(initialCategories), [initialCategories]);

  const list = useCatalogList(orderedCategories, category => ({
    name: category.categoryName, brandIds: category.brandIds, locationIds: category.locationIds, isActive: category.isActive,
  }), locations);
  const reorder = useCatalogReorder(orderedCategories, setOrderedCategories, updateCategorySortOrder);
  const dragDisabled = list.filters.query.trim() !== '' || reorder.pending;

  const handleDelete = () => {
    if (!categoryToDelete) return;
    startDelete(async () => {
      const result = await deleteCategory(categoryToDelete.id);
      setCategoryToDelete(null);
      if (result.error) {
        toast({ variant: 'destructive', title: 'Kategorien blev ikke slettet', description: result.message });
      } else {
        toast({ title: 'Slettet', description: result.message });
        router.refresh();
      }
    });
  };

  return (
    <>
      <div className="flex items-center justify-between space-y-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Kategorier</h1>
          <p className="text-muted-foreground">
            Administrér produktkategorier for alle lokationer.
          </p>
        </div>
        <Button asChild>
            <Link href="/superadmin/categories/new">
                <PlusCircle className="mr-2" />
                Opret kategori
            </Link>
        </Button>
      </div>

      <CatalogListToolbar
        filters={list.filters}
        onChange={list.setFilters}
        count={list.filtered.length}
        noun="kategorier"
        searchPlaceholder="Søg efter kategorinavn"
        brands={brands}
        locations={locations}
      />

      <Card>
        <CardContent className="pt-6">
          <DndContext id="superadmin-categories" sensors={reorder.sensors} collisionDetection={closestCenter} onDragEnd={event => reorder.onDragEnd(list.filtered, event)}>
            <Table>
                <TableHeader>
                <TableRow>
                    <TableHead className="w-[60px]"></TableHead>
                    <TableHead>Ikon</TableHead>
                    <TableHead>Kategorinavn</TableHead>
                    <TableHead>Brand</TableHead>
                    <TableHead>Lokationer</TableHead>
                    <TableHead>Rækkefølge</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Handlinger</TableHead>
                </TableRow>
                </TableHeader>
                <SortableContext items={list.pageRows.map(c => c.id)} strategy={verticalListSortingStrategy}>
                    <TableBody>
                        {list.pageRows.map((category) => (
                            <SortableCategoryRow key={category.id} category={category} dragDisabled={dragDisabled} onDelete={() => setCategoryToDelete(category)} />
                        ))}
                        {list.filtered.length === 0 && (
                            <TableRow>
                                <TableCell colSpan={8} className="h-24 text-center text-muted-foreground">
                                    Ingen kategorier. Prøv at ændre dine filtre.
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </SortableContext>
            </Table>
           </DndContext>
        </CardContent>
      </Card>
      <CatalogPagination page={list.page} pages={list.pages} pageSize={list.pageSize} onPage={list.setPage} onPageSize={list.setPageSize} />

      <ConfirmDeleteDialog
        name={categoryToDelete?.categoryName ?? null}
        pending={deleting}
        onConfirm={handleDelete}
        onCancel={() => setCategoryToDelete(null)}
      />
    </>
  );
}
