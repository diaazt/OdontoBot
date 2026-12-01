"use client";

import { ReactNode, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";

import {
  Activity,
  Bot,
  CalendarDays,
  LayoutDashboard,
  ChartColumn,
  LogOut,
  Menu,
  Stethoscope,
  Users,
  UserRoundCog,
  Wrench,
} from "lucide-react";

import { getCurrentUser } from "@/lib/api";
import { CurrentUser, UserRole } from "@/types/auth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";


type AppShellProps = {
  children: ReactNode;
};


type NavigationItem = {
  label: string;
  href: string;
  icon: React.ElementType;
  roles: UserRole[];
};


const navigation: NavigationItem[] = [
  {label:"Mi consultorio", href:"/consultorio", icon:Stethoscope, roles:["professional","patient","admin"]},
  {label:"Accesos", href:"/accesos",icon:UserRoundCog,roles:["admin"]},
  { label: "WhatsApp", href: "/whatsapp", icon: CalendarDays, roles: ["admin","secretary"] },
  { label: "Confirmaciones", href: "/confirmaciones", icon: CalendarDays, roles: ["admin","secretary"] },
  { label: "Lista de espera", href: "/espera", icon: CalendarDays, roles: ["admin","secretary"] },
  { label: "Informes", href: "/informes", icon: ChartColumn, roles: ["admin"] },
  {
    label: "Dashboard",
    href: "/dashboard",
    icon: LayoutDashboard,
    roles: ["admin", "secretary"],
  },
  {
    label: "Agenda",
    href: "/agenda",
    icon: CalendarDays,
    roles: ["admin", "secretary"],
  },
  {
    label: "Pacientes",
    href: "/patients",
    icon: Users,
    roles: ["admin", "secretary"],
  },
  {
    label: "Profesionales",
    href: "/professionals",
    icon: Stethoscope,
    roles: ["admin"],
  },
  {
    label: "Servicios",
    href: "/services",
    icon: Wrench,
    roles: ["admin"],
  },
  {
    label: "Usuarios",
    href: "/users",
    icon: UserRoundCog,
    roles: ["admin"],
  },
];


export default function AppShell({
  children,
}: AppShellProps) {
  const router = useRouter();
  const pathname = usePathname();

  const [user, setUser] =
    useState<CurrentUser | null>(null);

  const [loading, setLoading] =
    useState(true);

  useEffect(() => {
    async function loadUser() {
      const token = sessionStorage.getItem(
        "odontobot_access_token"
      );

      if (!token) {
        router.replace("/login");
        return;
      }

      try {
        const currentUser =
          await getCurrentUser(token);

        if ((currentUser.role==="patient" || currentUser.role==="professional") && pathname!=="/consultorio") {
          router.replace("/consultorio");
        }
        const page = navigation.find(item=>item.href===pathname);
        if (page && !page.roles.includes(currentUser.role) && currentUser.role==="secretary") router.replace("/dashboard");
        setUser(currentUser);
      } catch {
        sessionStorage.removeItem(
          "odontobot_access_token"
        );

        router.replace("/login");
      } finally {
        setLoading(false);
      }
    }

    loadUser();
  }, [router,pathname]);

  function handleLogout() {
    sessionStorage.removeItem(
      "odontobot_access_token"
    );

    window.location.replace("/login");
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-zinc-50 text-zinc-950">
        <div className="text-center">
          <Activity className="mx-auto mb-4 size-6 animate-pulse" />

          <p className="text-sm text-zinc-500">
            Cargando OdontoBot...
          </p>
        </div>
      </main>
    );
  }

  if (!user || ((user.role==="patient" || user.role==="professional") && pathname!=="/consultorio")) {
    return null;
  }

  const visibleNavigation =
    navigation.filter((item) =>
      item.roles.includes(user.role)
    );

  return (
    <main className="min-h-screen bg-zinc-50 text-zinc-950">
      <div className="flex min-h-screen">

        {/* SIDEBAR */}
        <aside className="hidden w-64 shrink-0 flex-col bg-zinc-950 text-white lg:flex">

          {/* BRAND */}
          <div className="flex h-20 items-center gap-3 border-b border-white/10 px-6">
            <div className="flex size-10 items-center justify-center rounded-xl bg-white text-zinc-950">
              <Activity className="size-5" />
            </div>

            <div>
              <p className="font-semibold tracking-tight">
                OdontoBot
              </p>

              <p className="text-xs text-zinc-500">
                AI Clinical Reception
              </p>
            </div>
          </div>

          {/* NAVIGATION */}
          <nav className="flex-1 px-3 py-6">
            <div className="space-y-1">
              {visibleNavigation.map((item) => {
                const Icon = item.icon;

                const active =
                  pathname === item.href;

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={
                      active
                        ? "flex items-center gap-3 rounded-lg bg-white px-3 py-2.5 text-sm font-medium text-zinc-950"
                        : "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-zinc-400 transition hover:bg-white/5 hover:text-white"
                    }
                  >
                    <Icon className="size-4" />

                    {item.label}
                  </Link>
                );
              })}
            </div>

            {/* AI AREA */}
            {(user.role==="secretary" || user.role==="admin") && <div className="mt-8">
              <p className="mb-2 px-3 text-xs font-medium uppercase tracking-wider text-zinc-600">
                Automatización
              </p>

              <Link
                href="/ai-reception"
                className={
                  pathname === "/ai-reception"
                    ? "flex items-center gap-3 rounded-lg bg-white px-3 py-2.5 text-sm font-medium text-zinc-950"
                    : "flex items-center gap-3 rounded-lg border border-white/10 bg-white/5 px-3 py-2.5 text-sm text-zinc-200 transition hover:bg-white/10"
                }
              >
                <Bot className="size-4" />

                AI Reception

                <Badge
                  variant="secondary"
                  className="ml-auto px-1.5 text-[10px]"
                >
                  AI
                </Badge>
              </Link>
            </div>}

          </nav>

          {/* USER */}
          <div className="border-t border-white/10 p-4">
            <div className="mb-4 px-2">
              <p className="truncate text-sm font-medium">
                {user.email}
              </p>

              <p className="mt-1 text-xs capitalize text-zinc-500">
                {user.role}
              </p>
            </div>

            <Button
              variant="ghost"
              onClick={handleLogout}
              className="w-full justify-start text-zinc-400 hover:bg-white/5 hover:text-white"
            >
              <LogOut className="mr-2 size-4" />

              Cerrar sesión
            </Button>
          </div>
        </aside>

        {/* MAIN */}
        <section className="min-w-0 flex-1">
          <header className="flex h-20 items-center justify-between border-b border-zinc-200 bg-white px-6 lg:px-10">
            <div>
              <p className="text-sm text-zinc-500">
                OdontoBot
              </p>

              <p className="font-medium">
                Recepción inteligente
              </p>
            </div>

            <div className="flex items-center gap-3">
              <details className="relative lg:hidden">
                <summary className="flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm">
                  <Menu className="size-4" /> Menú
                </summary>
                <nav aria-label="Navegación móvil" className="absolute right-0 z-50 mt-2 w-52 rounded-lg border bg-white p-2 shadow-lg">
                  {visibleNavigation.map(item => (
                    <Link key={item.href} href={item.href} aria-current={pathname === item.href ? "page" : undefined}
                      className="block rounded px-3 py-2 hover:bg-zinc-100">{item.label}</Link>
                  ))}
                  {(user.role==="admin"||user.role==="secretary") && <Link href="/ai-reception" className="block px-3 py-2">Recepción inteligente</Link>}
                  <button onClick={handleLogout} className="w-full border-t px-3 py-2 text-left">Cerrar sesión</button>
                </nav>
              </details>
              <Badge
                variant="outline"
                className="capitalize"
              >
                {user.role}
              </Badge>
            </div>
          </header>

          {process.env.NEXT_PUBLIC_LOCAL_DEMO==="1" && <Link href="/demo" className="block bg-violet-50 px-6 py-3 text-sm font-medium text-violet-800">Demo local · Cambiar de perfil</Link>}
          {children}
        </section>

      </div>
    </main>
  );
}