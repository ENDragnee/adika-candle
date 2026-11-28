"use client";

import {
  CheckCircleIcon,
  DotsThreeVerticalIcon,
  PencilSimpleIcon,
  PlusIcon,
  ProhibitIcon,
} from "@phosphor-icons/react";
import { type FormEvent, useState } from "react";
import { usePageHeader } from "@/components/shell/use-page-header";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { TableContainer, TableSkeleton } from "@/components/ui/data-table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ToneBadge } from "@/components/ui/tone-badge";
import { usePagination } from "@/lib/use-pagination";
import {
  useCreateRawMaterial,
  useDeactivateRawMaterial,
  useRawMaterials,
  useUpdateRawMaterial,
} from "../hooks/use-raw-materials";
import { MATERIAL_KIND_BADGE } from "../labels";
import type { RawMaterialDTO } from "../validators/raw-material.schema";

function CreateMaterialForm({ onSuccess }: { onSuccess: () => void }) {
  const [name, setName] = useState("");
  const createMaterial = useCreateRawMaterial();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    await createMaterial.mutateAsync({ name });

    setName("");
    onSuccess();
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <label htmlFor="new-material-name" className="text-sm font-medium">
          Name
        </label>
        <Input
          id="new-material-name"
          placeholder="e.g. Wax, Kir"
          value={name}
          onChange={(event) => setName(event.target.value)}
          required
        />
      </div>
      <Button
        loading={createMaterial.isPending}
        type="submit"
        disabled={createMaterial.isPending}
      >
        {createMaterial.isPending ? "Adding…" : "Add material"}
      </Button>
    </form>
  );
}

function EditMaterialForm({
  material,
  onSuccess,
}: {
  material: RawMaterialDTO;
  onSuccess: () => void;
}) {
  const [name, setName] = useState(material.name);
  const updateMaterial = useUpdateRawMaterial();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    await updateMaterial.mutateAsync({
      id: material.id,
      input: { name },
    });
    onSuccess();
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <label htmlFor="edit-material-name" className="text-sm font-medium">
          Name
        </label>
        <Input
          id="edit-material-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          required
        />
      </div>
      <Button
        loading={updateMaterial.isPending}
        type="submit"
        disabled={updateMaterial.isPending}
      >
        {updateMaterial.isPending ? "Saving…" : "Save"}
      </Button>
    </form>
  );
}

function MaterialRow({ material }: { material: RawMaterialDTO }) {
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const updateMaterial = useUpdateRawMaterial();
  const deactivateMaterial = useDeactivateRawMaterial();

  async function handleActivate() {
    await updateMaterial.mutateAsync({
      id: material.id,
      input: { isActive: true },
    });
  }

  async function handleConfirmDeactivate() {
    await deactivateMaterial.mutateAsync(material.id);
    setIsConfirmOpen(false);
  }

  return (
    <TableRow>
      <TableCell>
        <span className="flex flex-col gap-0.5">
          <span>{material.name}</span>
          {material.kind === "PACKET" && material.usedBy.length > 0 && (
            <span className="text-xs text-muted-foreground">
              Used by{" "}
              {material.usedBy.map((product) => product.name).join(", ")}
            </span>
          )}
        </span>
      </TableCell>
      <TableCell>
        <ToneBadge tone={MATERIAL_KIND_BADGE[material.kind].tone}>
          {MATERIAL_KIND_BADGE[material.kind].label}
        </ToneBadge>
      </TableCell>
      <TableCell>{material.isActive ? "Active" : "Inactive"}</TableCell>
      <TableCell>
        <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
          <AlertDialog open={isConfirmOpen} onOpenChange={setIsConfirmOpen}>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm" aria-label="Actions">
                  <DotsThreeVerticalIcon />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => setIsEditOpen(true)}>
                  <PencilSimpleIcon />
                  Edit
                </DropdownMenuItem>
                {material.isActive ? (
                  <DropdownMenuItem
                    onSelect={() => setIsConfirmOpen(true)}
                    className="text-destructive focus:text-destructive"
                  >
                    <ProhibitIcon />
                    Deactivate
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem onSelect={handleActivate}>
                    <CheckCircleIcon />
                    Activate
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Deactivate material?</AlertDialogTitle>
                <AlertDialogDescription>
                  &ldquo;{material.name}&rdquo; will no longer be available when
                  recording deliveries.
                  {material.kind === "PACKET" &&
                    " A packet can only be deactivated once no active product is sold in it."}
                  {material.kind === "CARTON" &&
                    " Sales keep using the carton even while it is inactive."}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={handleConfirmDeactivate}>
                  Deactivate
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Edit material</DialogTitle>
            </DialogHeader>
            <EditMaterialForm
              material={material}
              onSuccess={() => setIsEditOpen(false)}
            />
          </DialogContent>
        </Dialog>
      </TableCell>
    </TableRow>
  );
}

export function MaterialManager() {
  usePageHeader({
    title: "Raw materials",
    description:
      "Production inputs (wax, kir) in kg, and packaging: the shared carton (crt) and each product's packet (pkt). Packets are made with their product — add or change one from the product's page. Deactivating a material hides it from new deliveries without deleting its history.",
  });
  const pager = usePagination();
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const { data: result, isLoading } = useRawMaterials(pager.params);
  const materials = result?.data;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
        <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
          <DialogTrigger asChild>
            <Button>
              <PlusIcon data-icon="inline-start" />
              Add material
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add material</DialogTitle>
            </DialogHeader>
            <CreateMaterialForm onSuccess={() => setIsCreateOpen(false)} />
          </DialogContent>
        </Dialog>
      </div>
      {isLoading ? (
        <TableSkeleton columns={4} mobileCard={false} />
      ) : (
        <>
          <TableContainer>
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="bg-muted/50">Name</TableHead>
                  <TableHead className="bg-muted/50">Type</TableHead>
                  <TableHead className="bg-muted/50">Status</TableHead>
                  <TableHead className="bg-muted/50">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {materials?.length ? (
                  materials.map((material) => (
                    <MaterialRow key={material.id} material={material} />
                  ))
                ) : (
                  <TableRow className="hover:bg-transparent">
                    <TableCell
                      colSpan={4}
                      className="h-24 text-center text-muted-foreground"
                    >
                      No raw materials yet.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
          <Pagination {...pager.Bind(result?.pagination)} />
        </>
      )}
    </div>
  );
}
