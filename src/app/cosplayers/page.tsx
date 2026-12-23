"use client";

import React, { useState } from "react";
import { useUser } from "@clerk/nextjs";
import { toast } from "sonner";
import { Plus, MoreVertical, Pencil, Search, Trash2 } from "lucide-react";
import {
  createCosplayer,
  deleteCosplayer,
  listCosplayers,
  updateCosplayer,
  type CosplayerRow,
} from "@/actions";
import {
  EMPTY_CREATOR_FORM,
  CreatorFormFields,
  creatorFormFromRow,
  toCreatorPayload,
  type CreatorFormValues,
} from "@/components/creator-form";
import { ImportExportMenu } from "@/components/import-export-menu";
import { DraggableTableHead, useColumnDrag } from "@/components/draggable-table-head";
import { ResetColumnsButton } from "@/components/reset-columns-button";
import { ColumnSettings } from "@/components/column-settings";
import { CustomFilterPicker, useActiveFilterIds } from "@/components/custom-filter-picker";
import { TablePagination, useTablePagination } from "@/components/table-pagination";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader, CardContent } from "@/components/ui/card";
import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Table, TableHeader, TableBody, TableRow, TableCell } from "@/components/ui/table";
import { CONTRACT_STATUS_COLORS, MGMT_COLORS, PRIORITY_COLORS } from "@/lib/colors";
import { matchesFilter, type CustomFilter } from "@/lib/custom-filters";
import { useTableView } from "@/lib/use-table-view";
import { cn } from "@/lib/utils";
import { listCustomFilters } from "@/actions";
import { textColumn, type DataColumn } from "@/components/data-table-columns";

function followerCount(value: number | null | undefined) {
  return value != null && value > 0 ? value.toLocaleString("en-IN") : "—";
}

function CosplayersInner() {
  const { user } = useUser();
  const isAdmin = user?.publicMetadata?.role === "admin";
  const [rows, setRows] = useState<CosplayerRow[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<CosplayerRow | null>(null);
  const [form, setForm] = useState<CreatorFormValues>(EMPTY_CREATOR_FORM);
  const [saving, setSaving] = useState(false);
  const activeIds = useActiveFilterIds();
  const [savedFilters, setSavedFilters] = useState<CustomFilter[]>([]);

  React.useEffect(() => {
    listCustomFilters()
      .then(setSavedFilters)
      .catch(() => setSavedFilters([]));
  }, []);

  const activeConditions = React.useMemo(
    () => savedFilters.filter((filter) => activeIds.includes(filter.id)).flatMap((filter) => filter.conditions),
    [savedFilters, activeIds]
  );

  const refresh = React.useCallback(async () => {
    try {
      setRows(await listCosplayers());
      setLoaded(true);
    } catch {
      toast.error("Could not load cosplayers");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void (async () => {
      await refresh();
    })();
  }, [refresh]);

  const customFiltered =
    activeConditions.length > 0
      ? rows.filter((row) => matchesFilter(row as unknown as Record<string, unknown>, activeConditions))
      : rows;
  const normalizedQuery = query.trim().toLowerCase();
  const filtered = normalizedQuery
    ? customFiltered.filter((row) =>
        [row.creator_name, row.creator_type, row.email, row.niche, row.city, row.country, row.assigned_manager].some(
          (value) => (value ?? "").toLowerCase().includes(normalizedQuery)
        )
      )
    : customFiltered;
  const pagination = useTablePagination(filtered);

  function resetForm() {
    setEditing(null);
    setForm(EMPTY_CREATOR_FORM);
  }

  function set(v: Partial<CreatorFormValues>) {
    setForm((previous) => ({ ...previous, ...v }));
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      const payload = toCreatorPayload(form);
      if (editing) {
        await updateCosplayer(editing.id, payload);
        toast.success(`Updated ${payload.creator_name}`);
      } else {
        await createCosplayer(payload);
        toast.success(`Added ${payload.creator_name}`);
      }
      setDialogOpen(false);
      resetForm();
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save cosplayer");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(row: CosplayerRow) {
    if (!window.confirm(`Delete ${row.creator_name}? This cannot be undone.`)) return;
    try {
      await deleteCosplayer(row.id);
      toast.success(`Deleted ${row.creator_name}`);
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete cosplayer");
    }
  }

  const columns: DataColumn<CosplayerRow>[] = [
    {
      key: "creator_name",
      label: "Cosplayer Name",
      render: (row) => (
        <div className="flex items-center gap-2">
          <div className="grid size-7 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-bold text-primary">
            {row.creator_name.charAt(0).toUpperCase()}
          </div>
          <span className="whitespace-nowrap font-medium">{row.creator_name}</span>
        </div>
      ),
    },
    textColumn("creator_type", "Type", (row) => row.creator_type),
    textColumn("niche", "Niche", (row) => row.niche),
    textColumn("email", "Email", (row) => row.email),
    textColumn("city", "City", (row) => row.city),
    textColumn("country", "Country", (row) => row.country),
    {
      key: "followers_instagram",
      label: "Followers (IG)",
      align: "right",
      cellClassName: "tabular-nums",
      render: (row) => followerCount(row.followers_instagram),
    },
    {
      key: "followers_youtube",
      label: "Followers (YT)",
      align: "right",
      cellClassName: "tabular-nums",
      render: (row) => followerCount(row.followers_youtube),
    },
    {
      key: "total_reach",
      label: "Total Reach",
      align: "right",
      cellClassName: "font-semibold tabular-nums",
      render: (row) => followerCount(row.total_reach),
    },
    {
      key: "engagement_rate",
      label: "Engagement",
      align: "right",
      cellClassName: "tabular-nums",
      render: (row) => (row.engagement_rate != null ? `${row.engagement_rate}%` : "—"),
    },
    {
      key: "management_status",
      label: "Mgmt Status",
      render: (row) => (
        <Badge className={MGMT_COLORS[row.management_status ?? ""] ?? "bg-muted text-muted-foreground"}>
          {row.management_status || "—"}
        </Badge>
      ),
    },
    textColumn("assigned_manager", "Manager", (row) => row.assigned_manager),
    {
      key: "priority",
      label: "Priority",
      render: (row) => (
        <Badge className={PRIORITY_COLORS[row.priority ?? ""] ?? "bg-muted text-muted-foreground"}>
          {row.priority || "—"}
        </Badge>
      ),
    },
    {
      key: "contract_status",
      label: "Contract Status",
      render: (row) => (
        <Badge className={CONTRACT_STATUS_COLORS[row.contract_status ?? ""] ?? "bg-muted text-muted-foreground"}>
          {row.contract_status || "—"}
        </Badge>
      ),
    },
    {
      key: "actions",
      label: "Actions",
      align: "right",
      render: (row) =>
        isAdmin && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label={`Actions for ${row.creator_name}`}>
                <MoreVertical className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="glass-strong">
              <DropdownMenuItem
                onClick={() => {
                  setEditing(row);
                  setForm(creatorFormFromRow(row));
                  setDialogOpen(true);
                }}
              >
                <Pencil className="size-4" /> Edit
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onClick={() => void handleDelete(row)}>
                <Trash2 className="size-4" /> Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ),
    },
  ];

  const { ordered, all, hidden, moveColumn, toggleColumn, renameColumn, reset, canReset } =
    useTableView("cosplayers", columns);
  const drag = useColumnDrag(moveColumn);

  return (
    <div className="flex h-full min-h-0 flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Cosplayers</h1>
          <p className="mt-1 text-muted-foreground">
            {loaded ? `${rows.length} cosplayer${rows.length === 1 ? "" : "s"} in the roster.` : "Loading cosplayers…"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <ImportExportMenu rows={filtered} fileName="cosplayers" recordLabel="cosplayer" />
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
                  <Plus className="size-4" /> Add Cosplayer
                </Button>
              </DialogTrigger>
            )}
            <DialogContent className="glass-strong max-h-[85vh] overflow-y-auto sm:max-w-4xl">
              <DialogHeader>
                <DialogTitle>{editing ? `Edit ${editing.creator_name}` : "Add Cosplayer"}</DialogTitle>
                <DialogDescription>
                  {editing ? "Update this cosplayer's details." : "Add a cosplayer to the separate roster."}
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="grid gap-5">
                <CreatorFormFields values={form} onChange={set} nameLabel="Cosplayer Name" />
                <DialogFooter>
                  <Button type="button" variant="ghost" onClick={() => setDialogOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={saving}>
                    {saving ? "Saving…" : editing ? "Save changes" : "Add cosplayer"}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <Card className="glass flex min-h-0 flex-1 flex-col">
        <CardHeader>
          <div className="flex items-center gap-2">
            <Search className="size-4 text-muted-foreground" />
            <Input
              placeholder="Search cosplayers…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="w-full sm:w-72"
            />
            <span className="hidden text-xs text-muted-foreground sm:inline">
              Drag column headers to reorder
            </span>
            {activeConditions.length > 0 && loaded && (
              <span className="hidden text-xs text-muted-foreground md:inline">
                {filtered.length} of {rows.length} shown
              </span>
            )}
            <div className="ml-auto flex items-center gap-2">
              <ColumnSettings columns={all} hidden={hidden} onToggle={toggleColumn} onRename={renameColumn} />
              <ResetColumnsButton onReset={reset} visible={canReset} />
              <CustomFilterPicker />
            </div>
          </div>
        </CardHeader>
        <CardContent className="flex min-h-0 flex-1 flex-col p-0">
          <div className="min-h-0 flex-1 overflow-auto">
            <Table className="min-w-max">
              <TableHeader className="sticky top-0 z-10 bg-card/60 backdrop-blur-xl">
                <TableRow className="hover:bg-transparent">
                  {ordered.map((column, index) => (
                    <DraggableTableHead
                      key={column.key}
                      columnKey={column.key}
                      drag={drag}
                      className={cn(
                        index === 0 && "pl-6",
                        index === ordered.length - 1 && "pr-6",
                        column.align === "right" && "text-right"
                      )}
                    >
                      {column.label}
                    </DraggableTableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {pagination.pageItems.map((row) => (
                  <TableRow key={row.id} className="hover:bg-accent/40">
                    {ordered.map((column, index) => (
                      <TableCell
                        key={column.key}
                        className={cn(
                          column.cellClassName,
                          index === 0 && "pl-6",
                          index === ordered.length - 1 && "pr-6",
                          column.align === "right" && "text-right"
                        )}
                      >
                        {column.render(row)}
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
          {loading && (
            <div className="flex items-center justify-center gap-3 px-6 py-12 text-muted-foreground">
              <div className="size-4 animate-spin rounded-full border-2 border-foreground border-t-transparent" />
              Loading cosplayers…
            </div>
          )}
          {!loading && filtered.length === 0 && (
            <p className="px-6 py-12 text-center text-sm text-muted-foreground">
              {loaded && rows.length === 0 ? "No cosplayers yet. Add your first one!" : "No cosplayers match your search or filters."}
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function CosplayersPage() {
  return (
    <React.Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading…</div>}>
      <CosplayersInner />
    </React.Suspense>
  );
}
