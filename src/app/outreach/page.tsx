"use client";

import React, { useState } from "react";
import { toast } from "sonner";
import { useUser } from "@clerk/nextjs";
import { Search, Plus, MoreVertical, Pencil, Trash2, Table2, Columns3 } from "lucide-react";
import { Outreach, Creator } from "@/lib/types";
import { createOutreach, deleteOutreach, listOutreach, listCreators, updateOutreach, type OutreachWithCreator } from "@/actions";
import { dateColumn, textColumn, type DataColumn } from "@/components/data-table-columns";
import { OUTREACH_STATUS_COLORS } from "@/lib/colors";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader, CardContent } from "@/components/ui/card";
import { Table, TableHeader, TableBody, TableRow, TableCell } from "@/components/ui/table";
import { DraggableTableHead, useColumnDrag } from "@/components/draggable-table-head";
import { ResetColumnsButton } from "@/components/reset-columns-button";
import { ColumnSettings } from "@/components/column-settings";
import { useTableView } from "@/lib/use-table-view";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EnumSelect } from "@/components/enum-select";
import { pickOption, useDropdownOptions } from "@/lib/use-dropdown-options";
import { TablePagination, useTablePagination } from "@/components/table-pagination";

type OutreachForm = {
  creator_id: string;
  contact_method: string;
  date_contacted: string;
  next_follow_up_date: string;
  current_status: string;
  outcome: string;
  notes: string;
};

const EMPTY: OutreachForm = {
  creator_id: "",
  contact_method: "Email",
  date_contacted: "",
  next_follow_up_date: "",
  current_status: "No Response",
  outcome: "Pending",
  notes: "",
};

export default function OutreachPage() {
  const { user } = useUser();
  const isAdmin = user?.publicMetadata?.role === "admin";
  const dd = useDropdownOptions();

  function freshForm(): OutreachForm {
    return {
      ...EMPTY,
      contact_method: pickOption(dd.options.contact_method, EMPTY.contact_method),
      current_status: pickOption(dd.options.current_status, EMPTY.current_status),
      outcome: pickOption(dd.options.outcome, EMPTY.outcome),
    };
  }

  const [items, setItems] = useState<OutreachWithCreator[]>([]);
  const [creators, setCreators] = useState<Creator[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [viewMode, setViewMode] = useState<"table" | "board">("table");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<OutreachWithCreator | null>(null);
  const [form, setForm] = useState<OutreachForm>(() => freshForm());
  const [saving, setSaving] = useState(false);
  const [savingItemId, setSavingItemId] = useState<string | null>(null);
  const [draggedItemId, setDraggedItemId] = useState<string | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<string | null>(null);

  const load = React.useCallback(async () => {
    try {
      const [outreachData, creatorData] = await Promise.all([listOutreach(), listCreators()]);
      setItems(outreachData);
      setCreators(creatorData);
      setLoaded(true);
    } catch {
      toast.error("Could not load outreach");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  const filtered = query.trim()
    ? items.filter((o) =>
        [o.creators?.creator_name, o.contact_method, o.current_status, o.outcome].some((v) =>
          (v ?? "").toLowerCase().includes(query.toLowerCase())
        )
      )
    : items;
  const pagination = useTablePagination(filtered);

  const boardColumns: {
    key: string;
    label: string;
    status: string | null;
    items: OutreachWithCreator[];
  }[] = [
    ...new Set([
    ...dd.options.current_status.filter((status) => status.trim()),
    ...items
      .map((item) => item.current_status)
      .filter((status): status is string => Boolean(status?.trim())),
    ]),
  ].map((status) => ({
    key: `status:${status}`,
    label: status,
    status,
    items: filtered.filter((item) => item.current_status === status),
  }));
  const unassignedItems = filtered.filter((item) => !item.current_status?.trim());
  if (unassignedItems.length > 0) {
    boardColumns.push({
    key: "unassigned",
    label: "Unassigned",
    status: null,
    items: unassignedItems,
    });
  }

  function resetForm() {
    setEditing(null);
    setForm(freshForm());
  }

  function set(v: Partial<OutreachForm>) {
    setForm((prev) => ({ ...prev, ...v }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: Partial<Outreach> = {
        creator_id: form.creator_id,
        contact_method: form.contact_method || null,
        date_contacted: form.date_contacted || null,
        next_follow_up_date: form.next_follow_up_date || null,
        current_status: form.current_status || null,
        outcome: form.outcome || null,
        notes: form.notes || null,
      };
      if (!payload.creator_id) throw new Error("Please pick a creator");
      if (editing) {
        await updateOutreach(editing.id, payload);
        toast.success("Updated outreach record");
      } else {
        await createOutreach(payload);
        toast.success("Created outreach record");
      }
      setDialogOpen(false);
      resetForm();
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(item: Outreach) {
    if (!window.confirm("Delete this outreach record? This cannot be undone.")) return;
    try {
      await deleteOutreach(item.id);
      toast.success("Deleted outreach record");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    }
  }

  function startEditing(item: OutreachWithCreator) {
    setEditing(item);
    setForm({
      creator_id: item.creator_id ?? "",
      contact_method: item.contact_method ?? "Email",
      date_contacted: item.date_contacted ?? "",
      next_follow_up_date: item.next_follow_up_date ?? "",
      current_status: item.current_status ?? "No Response",
      outcome: item.outcome ?? "",
      notes: item.notes ?? "",
    });
    setDialogOpen(true);
  }

  async function moveItemToStatus(itemId: string, status: string | null) {
    if (!isAdmin || savingItemId) return;
    const item = items.find((record) => record.id === itemId);
    if (!item || item.current_status === status) return;

    setSavingItemId(itemId);
    try {
      await updateOutreach(itemId, { current_status: status });
      setItems((current) =>
        current.map((record) =>
          record.id === itemId ? { ...record, current_status: status } : record
        )
      );
      toast.success("Updated outreach status");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update outreach status");
    } finally {
      setSavingItemId(null);
      setDraggedItemId(null);
    }
  }

  const columns: DataColumn<OutreachWithCreator>[] = [
    {
      key: "creator",
      label: "Creator",
      cellClassName: "font-medium",
      render: (item) => item.creators?.creator_name ?? "—",
    },
    {
      key: "contact_method",
      label: "Method",
      render: (item) => <Badge variant="outline">{item.contact_method || "—"}</Badge>,
    },
    {
      key: "current_status",
      label: "Status",
      render: (item) => (
        <Badge className={OUTREACH_STATUS_COLORS[item.current_status ?? ""] ?? "bg-muted text-muted-foreground"}>
          {item.current_status || "—"}
        </Badge>
      ),
    },
    dateColumn("date_contacted", "Contacted", (item) => item.date_contacted),
    dateColumn("next_follow_up_date", "Next follow-up", (item) => item.next_follow_up_date),
    textColumn("outcome", "Outcome", (item) => item.outcome, "max-w-[220px] truncate text-muted-foreground"),
    {
      key: "actions",
      label: "Actions",
      align: "right",
      render: (item) =>
        isAdmin && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Actions for outreach record">
                <MoreVertical className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="glass-strong">
              <DropdownMenuItem
                onClick={() => startEditing(item)}
              >
                <Pencil className="size-4" /> Edit
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onClick={() => handleDelete(item)}>
                <Trash2 className="size-4" /> Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ),
    },
  ];

  const { ordered, all, hidden, moveColumn, toggleColumn, renameColumn, reset, canReset } =
    useTableView("outreach", columns);
  const drag = useColumnDrag(moveColumn);

  return (
    <div className="flex h-full min-h-0 flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Outreach</h1>
          <p className="mt-1 text-muted-foreground">
            {loaded ? `${items.length} outreach activit${items.length === 1 ? "y" : "ies"} logged.` : "Loading outreach…"}
          </p>
        </div>
        <Dialog
          open={dialogOpen}
          onOpenChange={(open) => {
            setDialogOpen(open);
            if (!open) resetForm();
          }}
        >
          {isAdmin && (
            <DialogTrigger asChild>
              <Button className="glass" variant="secondary">
                <Plus className="size-4" /> Log Outreach
              </Button>
            </DialogTrigger>
          )}
          <DialogContent className="glass-strong sm:max-w-4xl">
            <DialogHeader>
              <DialogTitle>{editing ? "Edit Outreach" : "Log Outreach"}</DialogTitle>
              <DialogDescription>
                {editing ? "Update the outreach record." : "Log a new outreach touchpoint."}
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="grid gap-4">
              <div className="grid gap-2">
                <Label>Creator *</Label>
                <Select
                  value={form.creator_id}
                  onValueChange={(v) => set({ creator_id: v })}
                  disabled={!loaded}
                >
                  <SelectTrigger id="o-creator">
                    <SelectValue placeholder="Select creator" />
                  </SelectTrigger>
                  <SelectContent className="glass-strong">
                    {creators.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.creator_name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="grid gap-2">
                  <Label htmlFor="o-method">Contact method</Label>
                  <EnumSelect
                    id="o-method"
                    value={form.contact_method}
                    onChange={(v) => set({ contact_method: v })}
                    options={dd.options.contact_method}
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="o-status">Current status</Label>
                  <EnumSelect
                    id="o-status"
                    value={form.current_status}
                    onChange={(v) => set({ current_status: v })}
                    options={dd.options.current_status}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="grid gap-2">
                  <Label htmlFor="o-contacted">Date contacted</Label>
                  <Input id="o-contacted" type="date" value={form.date_contacted} onChange={(e) => set({ date_contacted: e.target.value })} />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="o-followup">Next follow-up</Label>
                  <Input id="o-followup" type="date" value={form.next_follow_up_date} onChange={(e) => set({ next_follow_up_date: e.target.value })} />
                </div>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="o-outcome">Outcome</Label>
                <EnumSelect
                  id="o-outcome"
                  value={form.outcome}
                  onChange={(v) => set({ outcome: v })}
                  options={dd.options.outcome}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="o-notes">Notes</Label>
                <Input id="o-notes" value={form.notes} onChange={(e) => set({ notes: e.target.value })} />
              </div>
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => setDialogOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? "Saving…" : editing ? "Save changes" : "Log outreach"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <Card className="glass flex min-h-0 flex-1 flex-col">
        <CardHeader>
          <div className="flex flex-wrap items-center gap-2">
            <Search className="size-4 text-muted-foreground" />
            <Input
              placeholder="Search outreach…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full sm:w-72 sm:flex-1"
            />
            <div className="ml-auto flex items-center gap-1">
              <Button
                type="button"
                variant={viewMode === "table" ? "secondary" : "ghost"}
                aria-pressed={viewMode === "table"}
                onClick={() => setViewMode("table")}
              >
                <Table2 className="size-4" />
                Table
              </Button>
              <Button
                type="button"
                variant={viewMode === "board" ? "secondary" : "ghost"}
                aria-pressed={viewMode === "board"}
                onClick={() => setViewMode("board")}
              >
                <Columns3 className="size-4" />
                Board
              </Button>
              {viewMode === "table" && (
                <>
                  <ColumnSettings
                    columns={all}
                    hidden={hidden}
                    onToggle={toggleColumn}
                    onRename={renameColumn}
                  />
                  <ResetColumnsButton onReset={reset} visible={canReset} />
                </>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent className="flex min-h-0 flex-1 flex-col p-0">
          {viewMode === "table" ? (
            <>
              <div className="min-h-0 flex-1 overflow-auto">
                <Table>
                <TableHeader className="sticky top-0 z-10 bg-card/60 backdrop-blur-xl">
                  <TableRow className="hover:bg-transparent">
                    {ordered.map((col, i) => (
                      <DraggableTableHead
                        key={col.key}
                        columnKey={col.key}
                        drag={drag}
                        className={cn(
                          i === 0 && "pl-6",
                          i === ordered.length - 1 && "pr-6",
                          col.align === "right" && "text-right"
                        )}
                      >
                        {col.label}
                      </DraggableTableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pagination.pageItems.map((row) => (
                    <TableRow key={row.id} className="hover:bg-accent/40">
                      {ordered.map((col, i) => (
                        <TableCell
                          key={col.key}
                          className={cn(
                            col.cellClassName,
                            i === 0 && "pl-6",
                            i === ordered.length - 1 && "pr-6",
                            col.align === "right" && "text-right"
                          )}
                        >
                          {col.render(row)}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
                </Table>
              </div>
              <TablePagination
                page={pagination.page}
                pageSize={pagination.pageSize}
                total={filtered.length}
                onPageChange={pagination.setPage}
              />
            </>
          ) : (
            <div className="flex min-h-0 flex-1 items-start gap-4 overflow-x-auto p-4">
              {boardColumns.map((column) => (
                <section
                  key={column.key}
                  aria-label={`${column.label} outreach`}
                  onDragOver={(event) => {
                    if (!isAdmin || savingItemId) return;
                    event.preventDefault();
                    setDragOverColumn(column.key);
                  }}
                  onDragLeave={() => setDragOverColumn((current) => current === column.key ? null : current)}
                  onDrop={(event) => {
                    if (!isAdmin || savingItemId) return;
                    event.preventDefault();
                    setDragOverColumn(null);
                    const itemId = event.dataTransfer.getData("text/plain") || draggedItemId;
                    if (itemId) void moveItemToStatus(itemId, column.status);
                  }}
                  className={cn(
                    "flex min-h-64 w-72 shrink-0 flex-col rounded-xl border border-border/50 bg-muted/20 p-3 transition-colors",
                    dragOverColumn === column.key && "border-primary/60 bg-accent/50"
                  )}
                >
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <h2 className="truncate font-medium">{column.label}</h2>
                    <Badge variant="outline" className="tabular-nums">{column.items.length}</Badge>
                  </div>
                  <div className="flex flex-1 flex-col gap-3">
                    {column.items.map((item) => (
                      <article
                        key={item.id}
                        draggable={isAdmin && savingItemId === null}
                        onDragStart={(event) => {
                          if (!isAdmin) return;
                          event.dataTransfer.setData("text/plain", item.id);
                          event.dataTransfer.effectAllowed = "move";
                          setDraggedItemId(item.id);
                        }}
                        onDragEnd={() => {
                          setDraggedItemId(null);
                          setDragOverColumn(null);
                        }}
                        className={cn(
                          "rounded-lg border border-border/50 bg-card p-3 shadow-sm",
                          isAdmin && "cursor-grab active:cursor-grabbing",
                          draggedItemId === item.id && "opacity-50"
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="min-w-0 font-medium leading-snug">
                            {item.creators?.creator_name ?? "Unknown creator"}
                          </h3>
                          {isAdmin && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={`Edit outreach for ${item.creators?.creator_name ?? "creator"}`}
                              onClick={() => startEditing(item)}
                            >
                              <Pencil className="size-4" />
                            </Button>
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2">
                          {item.contact_method && <Badge variant="outline">{item.contact_method}</Badge>}
                          {item.outcome && (
                            <span className="text-sm text-muted-foreground">{item.outcome}</span>
                          )}
                        </div>
                        {item.date_contacted && (
                          <p className="mt-2 text-xs text-muted-foreground">
                            Contacted {new Date(item.date_contacted).toLocaleDateString()}
                          </p>
                        )}
                        {item.next_follow_up_date && (
                          <p className="mt-1 text-xs text-muted-foreground">
                            Follow up {new Date(item.next_follow_up_date).toLocaleDateString()}
                          </p>
                        )}
                      </article>
                    ))}
                    {column.items.length === 0 && (
                      <p className="py-6 text-center text-xs text-muted-foreground">No outreach</p>
                    )}
                  </div>
                </section>
              ))}
            </div>
          )}

          {loading && (
            <div className="flex items-center justify-center gap-3 px-6 py-12 text-muted-foreground">
              <div className="size-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
              Loading outreach…
            </div>
          )}
          {!loading && filtered.length === 0 && (
            <p className="px-6 py-12 text-center text-sm text-muted-foreground">
              {loaded && items.length === 0 ? "No outreach yet. Log your first touchpoint!" : "No outreach matches your search."}
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
