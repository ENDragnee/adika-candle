"use client";

import {
  BellIcon,
  CheckCircleIcon,
  ChecksIcon,
  type Icon,
  InfoIcon,
  TrashIcon,
  WarningIcon,
  XCircleIcon,
} from "@phosphor-icons/react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { TOUR_TARGETS } from "@/components/tour/tour-elements";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ToneColor } from "@/components/ui/tone-badge";
import { FormatMaterialQuantity } from "@/features/raw-materials/material-units";
import { STOCK_STATUS_META } from "@/features/stock/components/stock-status-badge";
import { FormatRelative } from "@/lib/format";
import { FormatPacking, FormatPackingBreakdown } from "@/lib/packing";
import { cn } from "@/lib/utils";
import {
  useClearNotifications,
  useInbox,
  useMarkNotificationsRead,
} from "../hooks/use-notifications";
import type { MessageType } from "../notification-keys";
import type { NotificationDTO } from "../validators/notification.schema";
import type { StockAlertDTO } from "../validators/stock-alert.schema";
import { useToastRecorder } from "./use-toast-recorder";

const NO_ITEMS: NotificationDTO[] = [];

const TYPE_META: Record<
  MessageType,
  { icon: Icon; tone: "critical" | "warning" | "info" | "good" }
> = {
  error: { icon: XCircleIcon, tone: "critical" },
  warning: { icon: WarningIcon, tone: "warning" },
  info: { icon: InfoIcon, tone: "info" },
  success: { icon: CheckCircleIcon, tone: "good" },
};

// Where an alert or a correction notice leads: the Manager-area detail
// page when the user has that area's page, otherwise the Inventory list
// (where the Inventory Manager's recent receipts are).
function SubjectHref(
  subject: "PRODUCT" | "MATERIAL",
  subjectId: string,
  hrefs: Set<string>,
): string {
  if (subject === "PRODUCT") {
    return hrefs.has("/manager/stock")
      ? `/manager/stock/${subjectId}`
      : "/inventory/stock";
  }
  return hrefs.has("/manager/materials")
    ? `/manager/materials/${subjectId}`
    : "/inventory/materials";
}

function AlertHref(alert: StockAlertDTO, hrefs: Set<string>): string {
  return SubjectHref(alert.subject, alert.subjectId, hrefs);
}

function Amount(alert: StockAlertDTO, value: string): string {
  return alert.materialKind === null
    ? FormatPacking(value)
    : FormatMaterialQuantity(value, alert.materialKind);
}

function AlertDetail(alert: StockAlertDTO): string {
  if (alert.status === "NEGATIVE") {
    return "Recorded balance is below zero — a stock count will correct it.";
  }
  if (alert.status === "OUT_OF_STOCK") return "Nothing on hand.";
  const left =
    alert.materialKind === null
      ? FormatPackingBreakdown(alert.quantity)
      : FormatMaterialQuantity(alert.quantity, alert.materialKind);
  return alert.threshold === null
    ? `${left} left.`
    : `${left} left, below the ${Amount(alert, alert.threshold)} alert level.`;
}

function UnreadDot({ show }: { show: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "mt-1.5 size-2 shrink-0 rounded-full",
        show ? "bg-primary" : "bg-transparent",
      )}
    />
  );
}

// The TopBar's bell (2026-11-28; server-backed since 2026-11-30): live
// stock alerts (products and materials at or below their alert level)
// plus the toasts this user was shown, with an unread count. Read and
// cleared state lives in the notification table, so it follows the user
// to every device (see server/notification-inbox.ts).
export function NotificationBell({ navHrefs }: { navHrefs: string[] }) {
  const [open, setOpen] = useState(false);

  useToastRecorder();

  // Before 2026-11-30 the bell kept its state in localStorage; drop it.
  useEffect(() => {
    try {
      localStorage.removeItem("adika-notifications");
    } catch {}
  }, []);

  const { data } = useInbox();
  const markRead = useMarkNotificationsRead();
  const clear = useClearNotifications();
  const items = data?.items ?? NO_ITEMS;
  const unread = data?.unread ?? 0;
  const hrefs = useMemo(() => new Set(navHrefs), [navHrefs]);
  const isEmpty = items.length === 0;

  // Only what the bell shows, so nothing that arrived after it rendered
  // is read or cleared unseen.
  const unreadIds = items.filter((item) => !item.read).map((item) => item.id);
  const allIds = items.map((item) => item.id);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          data-tour={TOUR_TARGETS.bell}
          className="relative shrink-0"
          aria-label={
            unread > 0 ? `Notifications, ${unread} unread` : "Notifications"
          }
        >
          <BellIcon className="size-5" />
          {unread > 0 && (
            <span className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold leading-none text-white tabular-nums">
              {unread > 99 ? "99+" : unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="flex max-h-[min(32rem,80vh)] w-[min(24rem,calc(100vw-2rem))] flex-col gap-0 p-0"
      >
        <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
          <p className="text-sm font-semibold">Notifications</p>
          <div className="flex gap-1">
            <Button
              variant="ghost"
              size="sm"
              disabled={unreadIds.length === 0}
              onClick={() => markRead.mutate(unreadIds)}
            >
              <ChecksIcon data-icon="inline-start" />
              Mark all read
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={isEmpty}
              onClick={() => clear.mutate(allIds)}
            >
              <TrashIcon data-icon="inline-start" />
              Clear
            </Button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto">
          {isEmpty ? (
            <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
              <CheckCircleIcon
                weight="fill"
                className="size-6"
                style={{ color: ToneColor("good") }}
              />
              <p className="text-sm font-medium">You're all caught up</p>
              <p className="text-xs text-muted-foreground">
                Stock alerts and recent messages show here.
              </p>
            </div>
          ) : (
            <ul className="flex flex-col py-1">
              {items.map((item) => {
                const markItemRead = () => {
                  if (!item.read) markRead.mutate([item.id]);
                };
                if (item.kind === "STOCK_ALERT") {
                  const { alert } = item;
                  const meta = STOCK_STATUS_META[alert.status];
                  const StatusIcon =
                    alert.status === "LOW" ? WarningIcon : meta.icon;
                  return (
                    <li key={item.id}>
                      <Link
                        href={AlertHref(alert, hrefs)}
                        onClick={() => {
                          markItemRead();
                          setOpen(false);
                        }}
                        className="flex items-start gap-2.5 px-3 py-2 hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none"
                      >
                        <UnreadDot show={!item.read} />
                        <StatusIcon
                          weight="fill"
                          className="mt-0.5 size-4 shrink-0"
                          style={{ color: ToneColor(meta.tone) }}
                          aria-label={meta.label}
                        />
                        <span className="flex min-w-0 flex-col gap-0.5">
                          <span className="text-sm font-medium leading-snug">
                            {alert.name}{" "}
                            <span className="font-normal text-muted-foreground">
                              · {meta.label}
                            </span>
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {AlertDetail(alert)}
                          </span>
                          {alert.at && (
                            <span className="text-xs text-muted-foreground">
                              {FormatRelative(new Date(alert.at))}
                            </span>
                          )}
                        </span>
                      </Link>
                    </li>
                  );
                }
                const meta = TYPE_META[item.type];
                const TypeIcon = meta.icon;
                const body = (
                  <>
                    <UnreadDot show={!item.read} />
                    <TypeIcon
                      weight="fill"
                      className="mt-0.5 size-4 shrink-0"
                      style={{ color: ToneColor(meta.tone) }}
                    />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="text-sm font-medium leading-snug">
                        {item.title}
                      </span>
                      {item.description && (
                        <span className="text-xs break-words text-muted-foreground">
                          {item.description}
                        </span>
                      )}
                      <span className="text-xs text-muted-foreground">
                        {FormatRelative(new Date(item.at))}
                      </span>
                    </span>
                  </>
                );
                const rowClass =
                  "flex w-full items-start gap-2.5 px-3 py-2 text-left hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none";
                return (
                  <li key={item.id}>
                    {item.link ? (
                      // A correction notice: opens the corrected item.
                      <Link
                        href={SubjectHref(
                          item.link.subject,
                          item.link.subjectId,
                          hrefs,
                        )}
                        onClick={() => {
                          markItemRead();
                          setOpen(false);
                        }}
                        className={rowClass}
                      >
                        {body}
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={markItemRead}
                        className={rowClass}
                      >
                        {body}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
