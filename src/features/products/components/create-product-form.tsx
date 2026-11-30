"use client";

import { PlusIcon } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCategories } from "@/features/categories/hooks/use-categories";
import { CARTON_SIZE_META, CARTON_SIZES, type CartonSize } from "@/lib/packing";
import { MAX_PAGE_SIZE } from "@/lib/pagination";
import { useCreateProduct } from "../hooks/use-products";
import {
  IsPackagingDraftReady,
  NEW_PACKAGING_DRAFT,
  type PackagingDraft,
  PackagingPicker,
  ToPackagingChoice,
} from "./packaging-picker";

export function CreateProductForm({ onSuccess }: { onSuccess: () => void }) {
  const router = useRouter();
  const { data: categoriesResult, isLoading: categoriesLoading } =
    useCategories({ pageSize: MAX_PAGE_SIZE });
  const activeCategories =
    categoriesResult?.data.filter((category) => category.isActive) ?? [];

  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [cartonSize, setCartonSize] = useState<CartonSize>("NORMAL");
  const [carton, setCarton] = useState<PackagingDraft>(NEW_PACKAGING_DRAFT);
  const [packet, setPacket] = useState<PackagingDraft>(NEW_PACKAGING_DRAFT);
  const createProduct = useCreateProduct();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const product = await createProduct.mutateAsync({
      name,
      categoryId,
      cartonSize,
      carton: ToPackagingChoice("CARTON", carton, name),
      packet: ToPackagingChoice("PACKET", packet, name),
    });
    onSuccess();
    router.push(`/manager/products/${product.id}`);
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <label htmlFor="product-name" className="text-sm font-medium">
          Name
        </label>
        <Input
          id="product-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          required
        />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="product-category" className="text-sm font-medium">
          Category
        </label>
        <Select
          value={categoryId}
          onValueChange={setCategoryId}
          disabled={categoriesLoading}
        >
          <SelectTrigger id="product-category" className="w-full">
            <SelectValue placeholder="Select a category" />
          </SelectTrigger>
          <SelectContent>
            {activeCategories.map((category) => (
              <SelectItem key={category.id} value={category.id}>
                {category.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {!categoriesLoading && activeCategories.length === 0 && (
          <p className="text-sm text-muted-foreground">
            No active categories yet — create one first.
          </p>
        )}
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="product-carton-size" className="text-sm font-medium">
          Carton size
        </label>
        <Select
          value={cartonSize}
          onValueChange={(value) => setCartonSize(value as CartonSize)}
        >
          <SelectTrigger id="product-carton-size" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {CARTON_SIZES.map((size) => (
              <SelectItem key={size} value={size}>
                {CARTON_SIZE_META[size].label} ·{" "}
                {CARTON_SIZE_META[size].description}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-xs text-muted-foreground">
          Sets how much wax each carton uses. Can't be changed once stock has
          been recorded.
        </p>
      </div>
      <PackagingPicker
        kind="CARTON"
        value={carton}
        onChange={setCarton}
        productName={name}
      />
      <PackagingPicker
        kind="PACKET"
        value={packet}
        onChange={setPacket}
        productName={name}
      />
      <Button
        loading={createProduct.isPending}
        type="submit"
        disabled={
          createProduct.isPending ||
          activeCategories.length === 0 ||
          !IsPackagingDraftReady(carton) ||
          !IsPackagingDraftReady(packet)
        }
        className="mt-1"
      >
        <PlusIcon data-icon="inline-start" />
        {createProduct.isPending ? "Creating…" : "Create product"}
      </Button>
    </form>
  );
}
