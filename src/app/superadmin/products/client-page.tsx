'use client';

import { useState, useEffect, useTransition } from 'react';
import Link from '@/components/superadmin/admin-link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { DndContext, closestCenter } from '@dnd-kit/core';
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PlusCircle, MoreHorizontal, Edit, Trash2, GripVertical, Copy, ImageIcon } from "lucide-react";
import type { Product, Brand, Location } from '@/types';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { deleteProduct, updateProductSortOrder } from './actions';
import { useToast } from '@/hooks/use-toast';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { ProductDuplicationDialog } from '@/components/superadmin/product-duplication-dialog';
import { ConfirmDeleteDialog } from '@/components/superadmin/confirm-delete-dialog';
import { CatalogListToolbar, CatalogPagination, useCatalogList } from '@/components/superadmin/catalog-list/catalog-list';
import { useCatalogReorder } from '@/components/superadmin/catalog-list/use-catalog-reorder';

type ProductWithDetails = Product & { brandName: string, categoryName: string };

function priceLabel(price: Product['price']) {
    return typeof price === 'number' && Number.isFinite(price)
        ? new Intl.NumberFormat('da-DK', { style: 'currency', currency: 'DKK' }).format(price) : 'Pris mangler';
}

interface ProductsClientPageProps {
    initialProducts: ProductWithDetails[];
    brands: Brand[];
    locations: Location[];
    categories: { id: string; name: string; brandIds: string[] }[];
}

function SortableProductRow({ product, selected, dragDisabled, onSelectChange, onDuplicate, onDelete }: {
    product: ProductWithDetails;
    selected: boolean;
    dragDisabled: boolean;
    onSelectChange: (checked: boolean) => void;
    onDuplicate: () => void;
    onDelete: () => void;
}) {
    const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: product.id, disabled: dragDisabled });

    return (
        <TableRow ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} data-state={selected ? 'selected' : undefined}>
            <TableCell className="w-12 pl-4">
                <button type="button" {...attributes} {...listeners} disabled={dragDisabled} aria-label={`Flyt ${product.productName}`} className={dragDisabled ? 'p-2 opacity-40' : 'p-2 cursor-grab active:cursor-grabbing'} title={dragDisabled ? 'Ryd søgningen for at ændre rækkefølgen' : undefined}>
                    <GripVertical className="h-5 w-5 text-muted-foreground" />
                </button>
            </TableCell>
            <TableCell className="w-12">
                <Checkbox checked={selected} onCheckedChange={checked => onSelectChange(checked === true)} aria-label="Select product" />
            </TableCell>
            <TableCell>
                {product.imageUrl
                    ? <Image src={product.imageUrl} alt={product.productName} width={48} height={48} className="rounded-md object-cover" />
                    : <div className="flex h-12 w-12 items-center justify-center rounded-md bg-muted" aria-label="Intet billede"><ImageIcon className="h-5 w-5 text-muted-foreground" /></div>}
            </TableCell>
            <TableCell className="font-medium">{product.productName}</TableCell>
            <TableCell>{product.brandName}</TableCell>
            <TableCell>{product.categoryName}</TableCell>
            <TableCell>{priceLabel(product.price)}</TableCell>
            <TableCell>{product.sortOrder}</TableCell>
            <TableCell>
                <Badge variant={product.isActive ? 'default' : 'secondary'}>
                {product.isActive ? 'Active' : 'Inactive'}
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
                        <Link href={`/superadmin/products/edit/${product.id}`}>
                            <Edit className="mr-2 h-4 w-4" />
                            Edit
                        </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={onDuplicate}>
                        <Copy className="mr-2 h-4 w-4" />
                        Duplicate
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={onDelete} className="text-destructive">
                        <Trash2 className="mr-2 h-4 w-4" />
                        Delete
                    </DropdownMenuItem>
                </DropdownMenuContent>
                </DropdownMenu>
            </TableCell>
        </TableRow>
    );
}

export function ProductsClientPage({ initialProducts, brands, locations, categories }: ProductsClientPageProps) {
  const { toast } = useToast();
  const router = useRouter();

  const [orderedProducts, setOrderedProducts] = useState(initialProducts);
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [isDuplicationDialogOpen, setIsDuplicationDialogOpen] = useState(false);
  const [productToDelete, setProductToDelete] = useState<ProductWithDetails | null>(null);
  const [deleting, startDelete] = useTransition();

  useEffect(() => setOrderedProducts(initialProducts), [initialProducts]);

  const list = useCatalogList(orderedProducts, product => ({
    name: product.productName, brandIds: [product.brandId], locationIds: product.locationIds,
    categoryId: product.categoryId, isActive: product.isActive,
  }), locations);
  const reorder = useCatalogReorder(orderedProducts, setOrderedProducts, updateProductSortOrder);
  const dragDisabled = list.filters.query.trim() !== '' || reorder.pending;

  const handleDelete = () => {
    if (!productToDelete) return;
    startDelete(async () => {
      const result = await deleteProduct(productToDelete.id);
      setProductToDelete(null);
      if (result.error) {
        toast({ variant: 'destructive', title: 'Produktet blev ikke slettet', description: result.message });
      } else {
        toast({ title: 'Success!', description: result.message });
        router.refresh();
      }
    });
  };

  const handleSelectAll = (checked: boolean) => {
      setSelectedProductIds(checked ? list.filtered.map(p => p.id) : []);
  }

  const handleOpenDuplicateDialog = (productId?: string) => {
    if (productId) {
      setSelectedProductIds([productId]);
    }
    if (selectedProductIds.length > 0 || productId) {
      setIsDuplicationDialogOpen(true);
    } else {
        toast({
            variant: "destructive",
            title: "No Products Selected",
            description: "Please select at least one product to duplicate.",
        })
    }
  };

  const onDuplicationSuccess = () => {
      setSelectedProductIds([]);
      router.refresh();
  }

  return (
    <>
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                <h1 className="text-2xl font-bold tracking-tight">Product Management</h1>
                <p className="text-muted-foreground">
                    Create, view, and manage all products across all brands. Drag and drop to reorder.
                </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <Button onClick={() => handleOpenDuplicateDialog()} disabled={selectedProductIds.length === 0} variant="outline">
                        <Copy className="mr-2 h-4 w-4" />
                        Duplicate ({selectedProductIds.length})
                    </Button>
                    <Button asChild>
                        <Link href="/superadmin/products/new">
                            <PlusCircle className="mr-2" />
                            Add New Product
                        </Link>
                    </Button>
                </div>
            </div>

            <CatalogListToolbar
                filters={list.filters}
                onChange={list.setFilters}
                count={list.filtered.length}
                noun="produkter"
                searchPlaceholder="Søg efter produktnavn"
                brands={brands}
                locations={locations}
                categories={categories}
            />

            <Card>
                <CardContent className="pt-6">
                <DndContext id="superadmin-products" sensors={reorder.sensors} collisionDetection={closestCenter} onDragEnd={event => reorder.onDragEnd(list.filtered, event)}>
                    <Table>
                        <TableHeader>
                        <TableRow>
                            <TableHead className="w-[60px]"></TableHead>
                            <TableHead className="w-12">
                                <Checkbox
                                    checked={selectedProductIds.length > 0 && selectedProductIds.length === list.filtered.length}
                                    onCheckedChange={checked => handleSelectAll(checked === true)}
                                    aria-label="Select all"
                                />
                            </TableHead>
                            <TableHead className="w-[80px]">Image</TableHead>
                            <TableHead>Product Name</TableHead>
                            <TableHead>Brand</TableHead>
                            <TableHead>Category</TableHead>
                            <TableHead>Price</TableHead>
                            <TableHead>Sort</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                        </TableHeader>
                        <SortableContext items={list.pageRows.map(p => p.id)} strategy={verticalListSortingStrategy}>
                            <TableBody>
                            {list.pageRows.map((product) => (
                                <SortableProductRow
                                  key={product.id}
                                  product={product}
                                  selected={selectedProductIds.includes(product.id)}
                                  dragDisabled={dragDisabled}
                                  onSelectChange={(checked) => setSelectedProductIds(prev => checked ? [...prev, product.id] : prev.filter(id => id !== product.id))}
                                  onDuplicate={() => handleOpenDuplicateDialog(product.id)}
                                  onDelete={() => setProductToDelete(product)}
                                />
                            ))}
                            {list.filtered.length === 0 && (
                                <TableRow>
                                    <TableCell colSpan={10} className="h-24 text-center text-muted-foreground">
                                        Ingen produkter. Prøv at ændre dine filtre.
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
        </div>
        <ConfirmDeleteDialog
            name={productToDelete?.productName ?? null}
            pending={deleting}
            onConfirm={handleDelete}
            onCancel={() => setProductToDelete(null)}
        />
        <ProductDuplicationDialog
            isOpen={isDuplicationDialogOpen}
            setIsOpen={setIsDuplicationDialogOpen}
            productIds={selectedProductIds}
            products={orderedProducts}
            brands={brands}
            locations={locations}
            onSuccess={onDuplicationSuccess}
        />
    </>
  );
}
