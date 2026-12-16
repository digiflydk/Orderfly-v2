'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PlusCircle, MoreHorizontal, Edit, Trash2 } from "lucide-react";
import type { FoodCategory } from '@/types';
import { FoodCategoryForm } from '@/components/superadmin/food-category-form';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { deleteFoodCategory } from './actions';
import { useToast } from '@/hooks/use-toast';
import { ConfirmDeleteDialog } from '@/components/superadmin/confirm-delete-dialog';

interface FoodCategoriesClientPageProps {
    initialCategories: FoodCategory[];
}

export function FoodCategoriesClientPage({ initialCategories }: FoodCategoriesClientPageProps) {
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<FoodCategory | null>(null);
  const [categoryToDelete, setCategoryToDelete] = useState<FoodCategory | null>(null);
  const [deleting, startDelete] = useTransition();
  const router = useRouter();
  const { toast } = useToast();

  const handleEdit = (category: FoodCategory) => {
    setSelectedCategory(category);
    setIsFormOpen(true);
  };

  const handleAddNew = () => {
    setSelectedCategory(null);
    setIsFormOpen(true);
  };

  const handleDelete = () => {
    if (!categoryToDelete) return;
    startDelete(async () => {
      const result = await deleteFoodCategory(categoryToDelete.id);
      setCategoryToDelete(null);
      if (result.error) {
        toast({ variant: 'destructive', title: 'Error', description: result.message });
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
          {/* This component is now used in a tab, so title is handled by parent */}
        </div>
        <Button onClick={handleAddNew}>
          <PlusCircle className="mr-2" />
          Add New Category
        </Button>
      </div>
      <Card className="mt-4">
        <CardContent className="pt-6">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Description</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {initialCategories.map((category) => (
                <TableRow key={category.id}>
                  <TableCell className="font-medium">{category.name}</TableCell>
                  <TableCell>{category.description}</TableCell>
                  <TableCell className="text-right">
                    <DropdownMenu modal={false}>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" className="h-8 w-8 p-0">
                          <span className="sr-only">Open menu</span>
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => handleEdit(category)}>
                          <Edit className="mr-2 h-4 w-4" />
                          Edit
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => setCategoryToDelete(category)} className="text-destructive">
                            <Trash2 className="mr-2 h-4 w-4" />
                            Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      
      <ConfirmDeleteDialog
        name={categoryToDelete?.name ?? null}
        pending={deleting}
        onConfirm={handleDelete}
        onCancel={() => setCategoryToDelete(null)}
      />

      <FoodCategoryForm
        isOpen={isFormOpen}
        setIsOpen={open => { setIsFormOpen(open); if (!open) router.refresh(); }}
        category={selectedCategory}
      />
    </>
  );
}
