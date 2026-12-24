"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  FilePlus2,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Shield,
  User,
  Users,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ThemeToggle } from "@/components/theme-toggle";
import { signOutAction } from "@/app/(auth)/actions";
import { cn } from "@/lib/utils";
import type { UserRole } from "@/types/database";

interface AppShellProps {
  children: React.ReactNode;
  user: {
    cic_no: string;
    name: string;
    role: UserRole;
    is_approved: boolean;
  };
  mode: "user" | "admin";
  claimsEnabled?: boolean;
}

export function AppShell({
  children,
  user,
  mode,
  claimsEnabled = true,
}: AppShellProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = React.useState(false);

  const userNav = [
    { href: "/dashboard", label: "My Claims", icon: LayoutDashboard },
    { href: "/dashboard/new", label: "New Claim", icon: FilePlus2 },
    { href: "/dashboard/profile", label: "Profile", icon: User },
  ];

  const adminNav = [
    { href: "/admin", label: "Claims Queue", icon: Shield },
    { href: "/admin/users", label: "Users", icon: Users },
    { href: "/dashboard", label: "My Portal", icon: LayoutDashboard },
  ];

  const links = mode === "admin" ? adminNav : userNav;

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="sticky top-0 z-40 border-b border-border bg-white/90 dark:bg-card/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6 gap-4">
          <div className="flex items-center gap-6">
            <Link
              href={mode === "admin" ? "/admin" : "/dashboard"}
              className="flex items-center gap-2.5"
            >
              <Image
                src="/logo.png"
                alt="TA Portal Logo"
                width={32}
                height={32}
                className="h-8 w-8 rounded-lg object-contain"
                priority
              />
              <span className="font-semibold tracking-tight text-sm sm:text-base">
                TA Portal
              </span>
            </Link>

            <nav className="hidden md:flex items-center gap-1">
              {links.map((item) => {
                const Icon = item.icon;
                const disabled =
                  mode === "user" &&
                  item.href === "/dashboard/new" &&
                  !claimsEnabled;
                if (disabled) {
                  return (
                    <span
                      key={item.href}
                      aria-disabled="true"
                      title="New claims are currently disabled by an administrator"
                      className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium text-muted-foreground/60 cursor-not-allowed select-none"
                    >
                      <Lock className="h-3.5 w-3.5" />
                      {item.label}
                    </span>
                  );
                }
                const active =
                  item.href === "/dashboard" || item.href === "/admin"
                    ? pathname === item.href
                    : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                      active
                        ? "bg-primary/10 text-primary"
                        : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                );
              })}
              {mode === "user" && user.role === "admin" && (
                <Link
                  href="/admin"
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/10 transition-colors"
                >
                  <Shield className="h-4 w-4" />
                  Admin Console
                </Link>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <div className="hidden sm:flex items-center gap-2 rounded-lg border border-border bg-background px-2.5 py-1">
              <Badge variant="default" className="font-mono text-[11px]">
                {user.cic_no}
              </Badge>
              <span className="text-xs font-medium truncate max-w-[140px]">
                {user.name}
              </span>
              {user.role === "admin" && (
                <Badge variant="emerald" className="text-[10px] px-1.5 py-0">
                  Admin
                </Badge>
              )}
            </div>

            <ThemeToggle />

            <form action={signOutAction} className="hidden md:block">
              <Button
                type="submit"
                variant="outline"
                size="sm"
                title="Sign out"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden lg:inline">Sign Out</span>
              </Button>
            </form>

            <Button
              variant="outline"
              size="icon"
              className="md:hidden"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label="Toggle menu"
            >
              {mobileOpen ? (
                <X className="h-4 w-4" />
              ) : (
                <Menu className="h-4 w-4" />
              )}
            </Button>
          </div>
        </div>

        {mobileOpen && (
          <div className="md:hidden border-t border-border bg-card px-4 py-3 space-y-2">
            <div className="flex items-center justify-between pb-2 border-b border-border">
              <div className="flex items-center gap-2">
                <Badge variant="default" className="font-mono">
                  {user.cic_no}
                </Badge>
                <span className="text-sm font-medium">{user.name}</span>
              </div>
              {user.role === "admin" && <Badge variant="emerald">Admin</Badge>}
            </div>
            <div className="flex flex-col gap-1">
              {links.map((item) => {
                const Icon = item.icon;
                const disabled =
                  mode === "user" &&
                  item.href === "/dashboard/new" &&
                  !claimsEnabled;
                if (disabled) {
                  return (
                    <span
                      key={item.href}
                      aria-disabled="true"
                      className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground/60 cursor-not-allowed select-none"
                    >
                      <Lock className="h-4 w-4" />
                      {item.label} (Closed)
                    </span>
                  );
                }
                const active =
                  item.href === "/dashboard" || item.href === "/admin"
                    ? pathname === item.href
                    : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      "flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium",
                      active
                        ? "bg-primary/10 text-primary"
                        : "text-muted-foreground hover:bg-secondary"
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                );
              })}
              {mode === "user" && user.role === "admin" && (
                <Link
                  href="/admin"
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/10"
                >
                  <Shield className="h-4 w-4" />
                  Admin Console
                </Link>
              )}
            </div>
            <form action={signOutAction} className="pt-1">
              <Button type="submit" variant="outline" size="sm" className="w-full">
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </Button>
            </form>
          </div>
        )}
      </header>

      <main className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 py-6">
        {children}
      </main>
    </div>
  );
}
