
'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PlusCircle, MoreHorizontal, Edit, Trash2 } from "lucide-react";
import type { Allergen } from '@/types';
import Link from '@/components/superadmin/admin-link';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { deleteAllergen } from './actions';
import { useToast } from '@/hooks/use-toast';
import { Badge } from '@/components/ui/badge';
import { DynamicIcon } from '@/components/superadmin/dynamic-icon';
import { ConfirmDeleteDialog } from '@/components/superadmin/confirm-delete-dialog';
import { CatalogListToolbar, CatalogPagination, useCatalogList } from '@/components/superadmin/catalog-list/catalog-list';

interface AllergensClientPageProps {
    initialAllergens: Allergen[];
}

export function AllergensClientPage({ initialAllergens }: AllergensClientPageProps) {
  const [allergenToDelete, setAllergenToDelete] = useState<Allergen | null>(null);
  const [deleting, startDelete] = useTransition();
  const { toast } = useToast();
  const router = useRouter();
  const list = useCatalogList(initialAllergens, allergen => ({ name: allergen.allergenName, isActive: allergen.isActive }));

  const handleDelete = () => {
    if (!allergenToDelete) return;
    startDelete(async () => {
      const result = await deleteAllergen(allergenToDelete.id);
      setAllergenToDelete(null);
      if (result.error) {
        toast({ variant: 'destructive', title: 'Allergenen blev ikke slettet', description: result.message });
      } else {
        toast({ title: 'Success!', description: result.message });
        router.refresh();
      }
    });
  };

  return (
    <>
      <div className="flex items-center justify-between space-y-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Allergen Management</h1>
          <p className="text-muted-foreground">
            Manage the global list of allergens available to all brands.
          </p>
        </div>
        <Button asChild>
          <Link href="/superadmin/allergens/new">
            <PlusCircle className="mr-2" />
            Add New Allergen
          </Link>
        </Button>
      </div>
      <CatalogListToolbar
        filters={list.filters}
        onChange={list.setFilters}
        count={list.filtered.length}
        noun="allergener"
        searchPlaceholder="Søg efter allergen"
      />
      <Card>
        <CardContent className="pt-6">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Icon</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.pageRows.map((allergen) => (
                <TableRow key={allergen.id}>
                  <TableCell>
                    {allergen.icon && <DynamicIcon name={allergen.icon} className="h-5 w-5" />}
                  </TableCell>
                  <TableCell className="font-medium">{allergen.allergenName}</TableCell>
                   <TableCell>
                    <Badge variant={allergen.isActive ? 'default' : 'secondary'}>
                      {allergen.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <DropdownMenu modal={false}>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" className="h-8 w-8 p-0">
                          <span className="sr-only">Open menu</span>
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem asChild>
                           <Link href={`/superadmin/allergens/edit/${allergen.id}`}>
                                <Edit className="mr-2 h-4 w-4" />
                                Edit
                           </Link>
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => setAllergenToDelete(allergen)} className="text-destructive">
                            <Trash2 className="mr-2 h-4 w-4" />
                            Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
              {list.filtered.length === 0 && (
                <TableRow>
                  <TableCell colSpan={4} className="h-24 text-center text-muted-foreground">Ingen allergener. Prøv at ændre dine filtre.</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      
      <CatalogPagination page={list.page} pages={list.pages} pageSize={list.pageSize} onPage={list.setPage} onPageSize={list.setPageSize} />
      <ConfirmDeleteDialog
        name={allergenToDelete?.allergenName ?? null}
        pending={deleting}
        onConfirm={handleDelete}
        onCancel={() => setAllergenToDelete(null)}
      />
    </>
  );
}
