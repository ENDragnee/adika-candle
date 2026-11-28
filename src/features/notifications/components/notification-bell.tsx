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
import { useStockAlerts } from "../hooks/use-stock-alerts";
import {
  AlertKey,
  ClearInbox,
  MarkAllRead,
  MarkEntryRead,
  type NotificationType,
  PruneAlertKeys,
  UnreadCount,
  useInbox,
  useNotificationStore,
} from "../notification-store";
import {
  STOCK_ALERT_PERMISSIONS,
  type StockAlertDTO,
} from "../validators/stock-alert.schema";
import { useToastRecorder } from "./use-toast-recorder";

// Stable empties, so effects keyed on them don't re-run every render.
const NO_ALERTS: StockAlertDTO[] = [];
const NO_KEYS: string[] = [];

const TYPE_META: Record<
  NotificationType,
  { icon: Icon; tone: "critical" | "warning" | "info" | "good" }
> = {
  error: { icon: XCircleIcon, tone: "critical" },
  warning: { icon: WarningIcon, tone: "warning" },
  info: { icon: InfoIcon, tone: "info" },
  success: { icon: CheckCircleIcon, tone: "good" },
};

// Where an alert leads: the Manager-area detail page when the user has
// that area's page, otherwise the Inventory list.
function AlertHref(alert: StockAlertDTO, hrefs: Set<string>): string {
  if (alert.subject === "PRODUCT") {
    return hrefs.has("/manager/stock")
      ? `/manager/stock/${alert.subjectId}`
      : "/inventory/stock";
  }
  return hrefs.has("/manager/materials")
    ? `/manager/materials/${alert.subjectId}`
    : "/inventory/materials";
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

// The TopBar's bell (2026-11-28): live stock alerts (products and
// materials at or below their alert level) plus the toasts this browser
// showed, with an unread count. Read and cleared state is per user, kept
// in this browser (see notification-store.ts).
export function NotificationBell({
  userId,
  permissions,
  navHrefs,
}: {
  userId: string;
  permissions: string[];
  navHrefs: string[];
}) {
  const [hydrated, setHydrated] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.resolve(useNotificationStore.persist.rehydrate()).finally(() => {
      if (active) setHydrated(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useToastRecorder(userId, hydrated);

  const canSeeAlerts = STOCK_ALERT_PERMISSIONS.some((permission) =>
    permissions.includes(permission),
  );
  const { data } = useStockAlerts(canSeeAlerts);
  const alerts = data?.alerts ?? NO_ALERTS;
  const alertKeys = data?.keys ?? NO_KEYS;
  const inbox = useInbox(userId);
  const update = useNotificationStore((state) => state.update);
  const hrefs = useMemo(() => new Set(navHrefs), [navHrefs]);

  const cleared = new Set(inbox.clearedAlerts);
  const read = new Set(inbox.readAlerts);
  const visibleAlerts = alerts.filter((alert) => !cleared.has(AlertKey(alert)));
  const unread = hydrated ? UnreadCount(inbox, alertKeys) : 0;

  // Forget read/cleared marks for alerts that are no longer live.
  useEffect(() => {
    if (!hydrated || !canSeeAlerts) return;
    update(userId, (current) => PruneAlertKeys(current, alertKeys));
  }, [hydrated, canSeeAlerts, alertKeys, update, userId]);

  const isEmpty = visibleAlerts.length === 0 && inbox.entries.length === 0;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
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
              disabled={unread === 0}
              onClick={() =>
                update(userId, (current) => MarkAllRead(current, alertKeys))
              }
            >
              <ChecksIcon data-icon="inline-start" />
              Mark all read
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={isEmpty}
              onClick={() =>
                update(userId, (current) => ClearInbox(current, alertKeys))
              }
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
            <>
              {visibleAlerts.length > 0 && (
                <section aria-label="Stock alerts">
                  <p className="px-3 pt-2.5 pb-1 text-xs font-medium text-muted-foreground">
                    Stock alerts
                  </p>
                  <ul className="flex flex-col">
                    {visibleAlerts.map((alert) => {
                      const meta = STOCK_STATUS_META[alert.status];
                      const StatusIcon =
                        alert.status === "LOW" ? WarningIcon : meta.icon;
                      const isUnread = !read.has(AlertKey(alert));
                      return (
                        <li key={alert.id}>
                          <Link
                            href={AlertHref(alert, hrefs)}
                            onClick={() => {
                              update(userId, (current) =>
                                MarkAllRead(current, [AlertKey(alert)]),
                              );
                              setOpen(false);
                            }}
                            className="flex items-start gap-2.5 px-3 py-2 hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none"
                          >
                            <UnreadDot show={isUnread} />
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
                            </span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              )}
              {inbox.entries.length > 0 && (
                <section aria-label="Recent messages">
                  <p className="px-3 pt-2.5 pb-1 text-xs font-medium text-muted-foreground">
                    Recent
                  </p>
                  <ul className="flex flex-col pb-1">
                    {inbox.entries.map((entry) => {
                      const meta = TYPE_META[entry.type];
                      const TypeIcon = meta.icon;
                      return (
                        <li key={entry.id}>
                          <button
                            type="button"
                            onClick={() =>
                              update(userId, (current) =>
                                MarkEntryRead(current, entry.id),
                              )
                            }
                            className="flex w-full items-start gap-2.5 px-3 py-2 text-left hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none"
                          >
                            <UnreadDot show={!entry.read} />
                            <TypeIcon
                              weight="fill"
                              className="mt-0.5 size-4 shrink-0"
                              style={{ color: ToneColor(meta.tone) }}
                            />
                            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                              <span className="text-sm font-medium leading-snug">
                                {entry.title}
                              </span>
                              {entry.description && (
                                <span className="text-xs break-words text-muted-foreground">
                                  {entry.description}
                                </span>
                              )}
                              <span className="text-xs text-muted-foreground">
                                {FormatRelative(new Date(entry.at))}
                              </span>
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              )}
            </>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
