"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DEFAULT_SORT, type SortDirection } from "@/lib/list-query";
import { cn } from "@/lib/utils";

export interface SortOption<K extends string> {
  key: K;
  dir: SortDirection;
  label: string;
}

function ValueOf(key: string, dir: SortDirection): string {
  // The default order has no direction.
  return key === DEFAULT_SORT ? key : `${key}:${dir}`;
}

// Sort switcher for server-sorted lists. Works where column headers
// aren't shown (card view on phones) and is the only way to pick an
// order no column stands for, like DEFAULT_SORT.
export function SortSelect<K extends string>({
  options,
  sortKey,
  dir,
  onChange,
  className,
}: {
  options: SortOption<K>[];
  sortKey: K;
  dir: SortDirection;
  onChange: (key: K, dir: SortDirection) => void;
  className?: string;
}) {
  return (
    <Select
      value={ValueOf(sortKey, dir)}
      onValueChange={(value) => {
        const option = options.find(
          (candidate) => ValueOf(candidate.key, candidate.dir) === value,
        );
        if (option) onChange(option.key, option.dir);
      }}
    >
      <SelectTrigger className={cn("w-44", className)} aria-label="Sort">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem
            key={ValueOf(option.key, option.dir)}
            value={ValueOf(option.key, option.dir)}
          >
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
