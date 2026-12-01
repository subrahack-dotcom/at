import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { useRef, useState, type PointerEvent, type ReactNode } from "react";
import { Bell, Trash2, TriangleAlert, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { apiClient, type UserNotification } from "@/lib/api-client";
import { useAppStore } from "@/lib/app-store";
import { cn } from "@/lib/utils";

const when = (iso: string) => format(parseISO(iso), "d MMM yyyy, h:mm a");
const title = (n: UserNotification) => (n.kind === "warning" ? "Warning" : "Message from ApnaTech");

/** Swipe distance (px, left to right) that deletes a notification. */
export const SWIPE_DELETE_PX = 90;
export const swipeDeletes = (dx: number) => dx >= SWIPE_DELETE_PX;

/** A list row that is deleted by swiping it from left to right. */
function SwipeToDelete({ onDelete, children }: { onDelete: () => void; children: ReactNode }) {
  const start = useRef<number | null>(null);
  const [dx, setDx] = useState(0);
  const end = () => {
    if (start.current === null) return;
    start.current = null;
    if (swipeDeletes(dx)) onDelete();
    setDx(0);
  };
  return (
    <li className="relative overflow-hidden">
      <div
        aria-hidden="true"
        className={cn(
          "absolute inset-0 flex items-center gap-2 bg-destructive px-4 text-sm font-bold text-white",
          dx > 0 ? "opacity-100" : "opacity-0",
        )}
      >
        <Trash2 className="size-4" /> Delete
      </div>
      <div
        className="relative touch-pan-y bg-popover px-4 py-3 select-none"
        style={{ transform: `translateX(${dx}px)`, transition: start.current === null ? "transform 200ms" : "none" }}
        onPointerDown={(e: PointerEvent<HTMLDivElement>) => {
          if ((e.target as HTMLElement).closest("button")) return;
          start.current = e.clientX;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (start.current !== null) setDx(Math.max(0, e.clientX - start.current));
        }}
        onPointerUp={end}
        onPointerCancel={() => {
          start.current = null;
          setDx(0);
        }}
      >
        {children}
      </div>
    </li>
  );
}

/**
 * Bell in the header with the customer's messages from the admin. A message the customer
 * has not closed yet opens as a popup first; after that it stays in the list for 2 hours
 * (the server deletes it then). The customer can swipe one away or clear them all.
 */
export function Notifications() {
  const { user } = useAppStore();
  const queryClient = useQueryClient();
  const key = ["notifications", user?.id];
  const q = useQuery({
    queryKey: key,
    queryFn: async () => (await apiClient.getNotifications()).notifications,
    enabled: Boolean(user),
    refetchInterval: 60_000,
  });
  const seen = useMutation({
    mutationFn: (id: string) => apiClient.markNotificationSeen(id),
    onMutate: (id) => {
      queryClient.setQueryData<UserNotification[]>(key, (list) =>
        list?.map((n) => (n.id === id ? { ...n, seen: true } : n)),
      );
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });

  const remove = useMutation({
    mutationFn: (id: string) => apiClient.deleteNotification(id),
    onMutate: (id) => {
      queryClient.setQueryData<UserNotification[]>(key, (list) => list?.filter((n) => n.id !== id));
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
  const clearAll = useMutation({
    mutationFn: () => apiClient.clearNotifications(),
    onMutate: () => {
      queryClient.setQueryData<UserNotification[]>(key, []);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });

  if (!user) return null;
  const list = q.data ?? [];
  // Oldest unseen first, so messages pop up in the order they were sent.
  const unseen = list.filter((n) => !n.seen);
  const current = unseen.at(-1);

  return (
    <>
      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label="Notifications"
            className="relative grid size-10 place-items-center rounded-full bg-secondary text-foreground"
          >
            <Bell className="size-5" aria-hidden="true" />
            {unseen.length ? (
              <span className="absolute -top-0.5 -right-0.5 grid min-w-5 place-items-center rounded-full bg-destructive px-1 text-[11px] font-bold text-white">
                {unseen.length}
              </span>
            ) : null}
          </button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-96 max-w-[calc(100vw-1.5rem)] p-0">
          <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-2.5">
            <p className="font-bold">Notifications</p>
            {list.length ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-destructive"
                disabled={clearAll.isPending}
                onClick={() => clearAll.mutate()}
              >
                Clear all
              </Button>
            ) : null}
          </div>
          {list.length ? (
            <ul className="max-h-[65vh] divide-y divide-border overflow-x-hidden overflow-y-auto">
              {list.map((n) => (
                <SwipeToDelete key={n.id} onDelete={() => remove.mutate(n.id)}>
                  <button
                    type="button"
                    aria-label="Delete notification"
                    className="absolute top-2 right-2 grid size-7 place-items-center rounded-full text-muted-foreground hover:bg-secondary"
                    onClick={() => remove.mutate(n.id)}
                  >
                    <X className="size-4" aria-hidden="true" />
                  </button>
                  <p
                    className={cn(
                      "flex items-center gap-1.5 pr-8 text-xs font-bold",
                      n.kind === "warning" ? "text-destructive" : "text-primary",
                    )}
                  >
                    {n.kind === "warning" ? <TriangleAlert className="size-3.5" aria-hidden="true" /> : null}
                    {title(n)}
                  </p>
                  <p className="mt-1 text-sm break-words whitespace-pre-wrap">{n.message}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{when(n.createdAt)}</p>
                </SwipeToDelete>
              ))}
            </ul>
          ) : null}
          {list.length ? (
            <p className="border-t border-border px-4 py-2 text-center text-xs text-muted-foreground">
              Swipe right to delete. Read messages are removed after 2 hours.
            </p>
          ) : (
            <p className="px-4 py-6 text-center text-sm text-muted-foreground">No notifications yet.</p>
          )}
        </PopoverContent>
      </Popover>

      <Dialog
        open={Boolean(current)}
        onOpenChange={(open) => {
          if (!open && current) seen.mutate(current.id);
        }}
      >
        {current ? (
          <DialogContent className="max-w-sm rounded-3xl">
            <DialogHeader>
              <DialogTitle
                className={cn("flex items-center gap-2", current.kind === "warning" ? "text-destructive" : "")}
              >
                {current.kind === "warning" ? <TriangleAlert className="size-5" aria-hidden="true" /> : null}
                {title(current)}
              </DialogTitle>
              <DialogDescription>{when(current.createdAt)}</DialogDescription>
            </DialogHeader>
            <p className="text-sm break-words whitespace-pre-wrap">{current.message}</p>
            <DialogFooter>
              <Button variant="brand" className="rounded-full" onClick={() => seen.mutate(current.id)}>
                OK, got it
              </Button>
            </DialogFooter>
          </DialogContent>
        ) : null}
      </Dialog>
    </>
  );
}
