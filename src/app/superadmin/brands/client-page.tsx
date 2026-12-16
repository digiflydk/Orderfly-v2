
'use client';

import { useState, useMemo } from 'react';
import Link from '@/components/superadmin/admin-link';
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PlusCircle, MoreHorizontal, Edit, Trash2, Search, MapPin } from "lucide-react";
import type { BrandOverviewRow } from './actions';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { deleteBrand } from './actions';
import { useToast } from '@/hooks/use-toast';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Input } from '@/components/ui/input';

interface BrandsClientPageProps {
    initialBrands: BrandOverviewRow[];
    /** Brand writes are platform administration (superuser only). */
    canManage: boolean;
    canCreate: boolean;
}

export function BrandsClientPage({ initialBrands, canManage, canCreate }: BrandsClientPageProps) {
  const { toast } = useToast();
  const [searchQuery, setSearchQuery] = useState('');

  const filteredBrands = useMemo(() => {
    if (!searchQuery) {
      return initialBrands;
    }
    return initialBrands.filter(brand =>
      brand.name.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [initialBrands, searchQuery]);

  const handleDelete = async (brandId: string) => {
    const result = await deleteBrand(brandId);
    if(result.error) {
        toast({ variant: 'destructive', title: 'Fejl', description: result.message });
    } else {
        toast({ title: 'Slettet', description: result.message });
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between space-y-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Brand Management</h1>
          <p className="text-muted-foreground">
            Create, view, and manage all brands on the platform from Firestore.
          </p>
        </div>
        {canCreate && <Button asChild>
          <Link href="/superadmin/brands/new">
            <PlusCircle className="mr-2" />
            Add New Brand
          </Link>
        </Button>}
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
            placeholder="Search by brand name..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10"
        />
      </div>

      <Card>
        <CardContent className="pt-6">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Brand Name</TableHead>
                {canManage && <TableHead>Owner</TableHead>}
                <TableHead>Location</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredBrands.map((brand) => (
                <TableRow key={brand.id}>
                  <TableCell className="font-medium">{brand.name}</TableCell>
                  {canManage && <TableCell>{brand.ownerName}</TableCell>}
                  <TableCell>{brand.city}, {brand.country}</TableCell>
                  <TableCell>{brand.status}</TableCell>
                  <TableCell className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" className="h-8 w-8 p-0">
                          <span className="sr-only">Open menu</span>
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {canManage && <DropdownMenuItem asChild>
                          <Link href={`/superadmin/brands/edit/${brand.id}`}>
                            <Edit className="mr-2 h-4 w-4" />
                            Edit Brand
                          </Link>
                        </DropdownMenuItem>}
                        <DropdownMenuItem asChild>
                          <Link href={`/superadmin/locations?brand=${encodeURIComponent(brand.id)}`}>
                            <MapPin className="mr-2 h-4 w-4" />
                            Manage Locations
                          </Link>
                        </DropdownMenuItem>
                        {canManage && <>
                        <DropdownMenuSeparator />
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <DropdownMenuItem onSelect={(e) => e.preventDefault()} className="text-destructive">
                                <Trash2 className="mr-2 h-4 w-4" />
                                Delete
                            </DropdownMenuItem>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Slet brandet {brand.name}?</AlertDialogTitle>
                              <AlertDialogDescription>
                                Kun brandet selv slettes. Det kan ikke slettes, så længe det har lokationer, produkter,
                                ordrer eller andre poster. Vil du lukke brandet, så sæt dets status til suspenderet.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Annullér</AlertDialogCancel>
                              <AlertDialogAction onClick={() => handleDelete(brand.id)}>Slet brand</AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                        </>}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
