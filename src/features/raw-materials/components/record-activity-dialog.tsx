"use client";

import { PlusIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { TOUR_TARGETS } from "@/components/tour/tour-elements";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { RecordActivityForm } from "./record-activity-form";

// "Receive material" button + dialog. Shared by the
// Inventory Manager's and the Manager's materials pages — anyone holding
// raw-material:record can use it.
export function RecordActivityDialog() {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button data-tour={TOUR_TARGETS.receiveMaterial}>
          <PlusIcon data-icon="inline-start" />
          Receive material
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Receive raw material</DialogTitle>
        </DialogHeader>
        <RecordActivityForm onSuccess={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}
