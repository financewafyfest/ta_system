"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, Search, Shield, UserCheck } from "lucide-react";
import { formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  toggleUserApprovalAction,
  updateUserRoleAction,
} from "@/app/admin/actions";
import type { AdminUserRow, UserRole } from "@/types/database";

interface AdminUsersViewProps {
  users: AdminUserRow[];
  totalCount: number;
  page: number;
  pageSize: number;
  filter: "all" | "pending" | "approved";
  searchQuery: string;
  currentAdminId: string;
}

export function AdminUsersView({
  users,
  totalCount,
  page,
  pageSize,
  filter,
  searchQuery,
  currentAdminId,
}: AdminUsersViewProps) {
  const router = useRouter();
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const [searchInput, setSearchInput] = React.useState(searchQuery);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  function buildUrl(
    nextFilter: "all" | "pending" | "approved",
    nextPage: number,
    nextQuery: string
  ) {
    const params = new URLSearchParams();
    if (nextFilter !== "all") params.set("filter", nextFilter);
    if (nextPage > 1) params.set("page", String(nextPage));
    if (nextQuery.trim()) params.set("q", nextQuery.trim());
    const qs = params.toString();
    return qs ? `/admin/users?${qs}` : "/admin/users";
  }

  function handleSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    router.push(buildUrl(filter, 1, searchInput));
  }

  async function handleApprovalToggle(userId: string, nextVal: boolean) {
    setBusyId(userId);
    try {
      const result = await toggleUserApprovalAction(userId, nextVal);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success(result.success ?? "Updated.");
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handleRoleChange(userId: string, nextRole: UserRole) {
    setBusyId(userId);
    try {
      const result = await updateUserRoleAction(userId, nextRole);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success(result.success ?? "Role updated.");
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          User Directory &amp; Approvals
        </h1>
        <p className="text-sm text-muted-foreground">
          Approve newly registered CIC staff accounts and manage administrator
          permissions.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-lg bg-muted p-1 w-fit">
          {(["all", "pending", "approved"] as const).map((f) => (
            <Link
              key={f}
              href={buildUrl(f, 1, searchQuery)}
              className={`rounded-md px-3 py-1.5 text-xs sm:text-sm font-medium capitalize transition-colors ${
                filter === f
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {f}
            </Link>
          ))}
        </div>

        <form onSubmit={handleSearch} className="flex items-center gap-2 w-full sm:w-80">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search CIC, name, or email..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="pl-8"
            />
          </div>
          <Button type="submit" size="sm" variant="secondary">
            Search
          </Button>
        </form>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <UserCheck className="h-4 w-4 text-primary" />
            Registered Profiles ({totalCount})
          </CardTitle>
          <span className="text-xs text-muted-foreground">
            Page {page} of {totalPages}
          </span>
        </CardHeader>
        <CardContent className="p-0">
          {users.length === 0 ? (
            <div className="py-16 text-center text-sm text-muted-foreground">
              No users found.
            </div>
          ) : (
            <>
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>CIC No.</TableHead>
                      <TableHead>Name &amp; Place</TableHead>
                      <TableHead>Contact</TableHead>
                      <TableHead>UPI ID</TableHead>
                      <TableHead>Joined</TableHead>
                      <TableHead>Approved</TableHead>
                      <TableHead>Role</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {users.map((u) => (
                      <TableRow key={u.id}>
                        <TableCell>
                          <div className="flex flex-col gap-1 items-start">
                            <Badge variant="default" className="font-mono">
                              {u.cic_no}
                            </Badge>
                            {u.code && (
                              <span className="text-[11px] font-mono text-muted-foreground">
                                Code: {u.code}
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <p className="font-medium">{u.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {u.place}
                          </p>
                        </TableCell>
                        <TableCell className="text-xs">
                          <p>{u.email}</p>
                          <p className="text-muted-foreground">{u.phone_no}</p>
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          {u.upi_id}
                        </TableCell>
                        <TableCell className="text-xs whitespace-nowrap">
                          {formatDate(u.created_at)}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Switch
                              checked={u.is_approved}
                              disabled={busyId === u.id}
                              onCheckedChange={(val) =>
                                handleApprovalToggle(u.id, val)
                              }
                            />
                            <span className="text-xs">
                              {u.is_approved ? "Approved" : "Pending"}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Select
                            value={u.role}
                            disabled={
                              busyId === u.id || u.id === currentAdminId
                            }
                            onValueChange={(val) =>
                              handleRoleChange(u.id, val as UserRole)
                            }
                          >
                            <SelectTrigger className="w-28 h-8 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="user">user</SelectItem>
                              <SelectItem value="admin">admin</SelectItem>
                            </SelectContent>
                          </Select>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="md:hidden divide-y divide-border">
                {users.map((u) => (
                  <div key={u.id} className="p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Badge variant="default" className="font-mono">
                          {u.cic_no}
                        </Badge>
                        <span className="font-medium text-sm">{u.name}</span>
                      </div>
                      {u.role === "admin" && (
                        <Badge variant="emerald">
                          <Shield className="h-3 w-3" /> Admin
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {u.place} • {u.email} • {u.phone_no}
                    </p>
                    <p className="text-xs font-mono">UPI: {u.upi_id}</p>
                    <div className="flex items-center justify-between pt-1">
                      <div className="flex items-center gap-2">
                        <Switch
                          checked={u.is_approved}
                          disabled={busyId === u.id}
                          onCheckedChange={(val) =>
                            handleApprovalToggle(u.id, val)
                          }
                        />
                        <span className="text-xs">
                          {u.is_approved ? "Approved" : "Pending"}
                        </span>
                      </div>
                      <Select
                        value={u.role}
                        disabled={busyId === u.id || u.id === currentAdminId}
                        onValueChange={(val) =>
                          handleRoleChange(u.id, val as UserRole)
                        }
                      >
                        <SelectTrigger className="w-24 h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="user">user</SelectItem>
                          <SelectItem value="admin">admin</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                ))}
              </div>

              {totalPages > 1 && (
                <div className="flex items-center justify-between border-t border-border px-4 py-3">
                  <p className="text-xs text-muted-foreground">
                    Showing {(page - 1) * pageSize + 1}–
                    {Math.min(page * pageSize, totalCount)} of {totalCount}
                  </p>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={page <= 1}
                      asChild={page > 1}
                    >
                      {page > 1 ? (
                        <Link href={buildUrl(filter, page - 1, searchQuery)}>
                          <ChevronLeft className="h-4 w-4" />
                          Previous
                        </Link>
                      ) : (
                        <>
                          <ChevronLeft className="h-4 w-4" />
                          Previous
                        </>
                      )}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={page >= totalPages}
                      asChild={page < totalPages}
                    >
                      {page < totalPages ? (
                        <Link href={buildUrl(filter, page + 1, searchQuery)}>
                          Next
                          <ChevronRight className="h-4 w-4" />
                        </Link>
                      ) : (
                        <>
                          Next
                          <ChevronRight className="h-4 w-4" />
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
