"use client";

import {
  useEffect,
  useState,
} from "react";

import {
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  UserCheck,
  UserX,
  Users,
} from "lucide-react";

import AppShell from "@/components/app-shell";
import UserDialog from "@/components/user-dialog";

import {
  getUsers,
  updateUser,
} from "@/lib/api";

import type {
  AppUser,
  UserRole,
} from "@/lib/api";

import {
  Badge,
} from "@/components/ui/badge";

import {
  Button,
} from "@/components/ui/button";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import {
  Input,
} from "@/components/ui/input";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";


type ActiveFilter =
  | "all"
  | "active"
  | "inactive";


type RoleFilter =
  | "all"
  | UserRole;


function getRoleLabel(
  role: UserRole
) {
  const labels = {
    patient: "Paciente",
    admin:
      "Administrador",

    secretary:
      "Secretaría",

    professional:
      "Profesional",
  };

  return labels[role];
}


function getRoleBadgeClass(
  role: UserRole
) {
  switch (role) {
    case "admin":
      return "border-violet-200 bg-violet-50 text-violet-700";

    case "professional":
      return "border-blue-200 bg-blue-50 text-blue-700";

    default:
      return "border-zinc-200 bg-zinc-50 text-zinc-700";
  }
}


function formatDate(
  value: string
) {
  return new Intl.DateTimeFormat(
    "es-AR",
    {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }
  ).format(
    new Date(value)
  );
}


export default function UsersPage() {
  const [
    token,
    setToken,
  ] = useState("");

  const [
    users,
    setUsers,
  ] =
    useState<AppUser[]>([]);

  const [
    search,
    setSearch,
  ] = useState("");

  const [
    debouncedSearch,
    setDebouncedSearch,
  ] = useState("");

  const [
    activeFilter,
    setActiveFilter,
  ] =
    useState<ActiveFilter>(
      "all"
    );

  const [
    roleFilter,
    setRoleFilter,
  ] =
    useState<RoleFilter>(
      "all"
    );

  const [
    loading,
    setLoading,
  ] = useState(true);

  const [
    error,
    setError,
  ] = useState("");

  const [
    actionError,
    setActionError,
  ] = useState("");

  const [
    dialogOpen,
    setDialogOpen,
  ] = useState(false);

  const [
    userToEdit,
    setUserToEdit,
  ] =
    useState<AppUser | null>(
      null
    );

  const [
    updatingUserId,
    setUpdatingUserId,
  ] =
    useState<number | null>(
      null
    );

  const [
    refreshKey,
    setRefreshKey,
  ] = useState(0);


  useEffect(() => {
    const storedToken =
      sessionStorage.getItem(
        "odontobot_access_token"
      );

    if (storedToken) {
      setToken(
        storedToken
      );
    }
  }, []);


  useEffect(() => {
    const timeout =
      window.setTimeout(
        () => {
          setDebouncedSearch(
            search
          );
        },
        300
      );

    return () =>
      window.clearTimeout(
        timeout
      );
  }, [search]);


  useEffect(() => {
    if (!token) {
      return;
    }

    async function loadUsers() {
      setLoading(true);
      setError("");

      try {
        const data =
          await getUsers(
            token,
            {
              q:
                debouncedSearch ||
                undefined,

              role:
                roleFilter ===
                "all"
                  ? undefined
                  : roleFilter,

              active:
                activeFilter ===
                "active"
                  ? true
                  : activeFilter ===
                      "inactive"
                    ? false
                    : undefined,

              pageSize: 100,
            }
          );

        setUsers(
          data
        );
      } catch (error) {
        setError(
          error instanceof Error
            ? error.message
            : "No se pudieron cargar los usuarios"
        );
      } finally {
        setLoading(
          false
        );
      }
    }

    loadUsers();
  }, [
    token,
    debouncedSearch,
    activeFilter,
    roleFilter,
    refreshKey,
  ]);


  function openCreateDialog() {
    setUserToEdit(
      null
    );

    setDialogOpen(
      true
    );
  }


  function openEditDialog(
    user: AppUser
  ) {
    setUserToEdit(
      user
    );

    setDialogOpen(
      true
    );
  }


  async function handleActiveChange(
    user: AppUser,
    active: boolean
  ) {
    if (!token) {
      return;
    }

    setUpdatingUserId(
      user.id
    );

    setActionError("");

    try {
      await updateUser(
        token,
        user.id,
        {
          active,
        }
      );

      setRefreshKey(
        (value) =>
          value + 1
      );
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "No se pudo actualizar el usuario"
      );
    } finally {
      setUpdatingUserId(
        null
      );
    }
  }


  return (
    <AppShell>
      <div className="p-6 lg:p-10">

        {/* HEADER */}
        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">

          <div>

            <Badge
              variant="outline"
              className="mb-4 border-zinc-200 bg-white text-zinc-700"
            >
              Acceso al sistema
            </Badge>

            <h1 className="text-3xl font-semibold tracking-tight">
              Usuarios
            </h1>

            <p className="mt-2 text-zinc-500">
              Administrá las cuentas que pueden ingresar a OdontoBot.
            </p>

          </div>


          <Button
            onClick={
              openCreateDialog
            }
            className="bg-zinc-950 text-white hover:bg-zinc-800"
          >
            <Plus className="mr-2 size-4" />

            Nuevo usuario
          </Button>

        </div>


        {actionError && (
          <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {actionError}
          </div>
        )}


        {/* FILTERS */}
        <Card className="mb-6 border-zinc-200 bg-white shadow-sm">

          <CardContent className="p-4">

            <div className="grid gap-3 lg:grid-cols-[1fr_220px_auto]">

              <div className="relative">

                <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />

                <Input
                  value={search}
                  onChange={(
                    event
                  ) =>
                    setSearch(
                      event.target.value
                    )
                  }
                  placeholder="Buscar por email..."
                  className="pl-9"
                />

              </div>


              <Select
                value={
                  roleFilter
                }
                onValueChange={(
                  value
                ) => {
                  setRoleFilter(
                    (
                      value ??
                      "all"
                    ) as RoleFilter
                  );
                }}
              >
                <SelectTrigger className="w-full border-zinc-200 bg-white text-zinc-950">

                  <span>
                    {roleFilter ===
                    "all"
                      ? "Todos los roles"
                      : getRoleLabel(
                          roleFilter
                        )}
                  </span>

                </SelectTrigger>


                <SelectContent
                  alignItemWithTrigger={
                    false
                  }
                  sideOffset={6}
                >

                  <SelectItem value="all">
                    Todos los roles
                  </SelectItem>

                  <SelectItem value="admin">
                    Administrador
                  </SelectItem>

                  <SelectItem value="secretary">
                    Secretaría
                  </SelectItem>

                  <SelectItem value="patient">Paciente</SelectItem>
                <SelectItem value="professional">
                    Profesional
                  </SelectItem>

                </SelectContent>

              </Select>


              <div className="flex flex-wrap gap-2">

                {(
                  [
                    [
                      "all",
                      "Todos",
                    ],
                    [
                      "active",
                      "Activos",
                    ],
                    [
                      "inactive",
                      "Inactivos",
                    ],
                  ] as const
                ).map(
                  ([
                    value,
                    label,
                  ]) => (
                    <Button
                      key={
                        value
                      }
                      variant={
                        activeFilter ===
                        value
                          ? "default"
                          : "outline"
                      }
                      onClick={() =>
                        setActiveFilter(
                          value
                        )
                      }
                      className={
                        activeFilter ===
                        value
                          ? "bg-zinc-950 text-white hover:bg-zinc-800"
                          : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100"
                      }
                    >
                      {label}
                    </Button>
                  )
                )}

              </div>

            </div>

          </CardContent>

        </Card>


        {/* USERS */}
        <Card className="border-zinc-200 bg-white shadow-sm">

          <CardHeader className="border-b border-zinc-100">

            <div className="flex items-center justify-between">

              <div>

                <CardTitle>
                  Cuentas
                </CardTitle>

                <p className="mt-1 text-sm text-zinc-500">
                  {users.length} resultados
                </p>

              </div>

              <Users className="size-5 text-zinc-400" />

            </div>

          </CardHeader>


          <CardContent className="p-0">

            {loading && (
              <div className="flex min-h-64 items-center justify-center text-sm text-zinc-500">
                Cargando usuarios...
              </div>
            )}


            {!loading &&
              error && (
                <div className="flex min-h-64 items-center justify-center p-6 text-center">

                  <div>

                    <ShieldCheck className="mx-auto mb-3 size-6 text-zinc-400" />

                    <p className="font-medium">
                      No pudimos cargar los usuarios
                    </p>

                    <p className="mt-2 text-sm text-red-600">
                      {error}
                    </p>

                  </div>

                </div>
              )}


            {!loading &&
              !error &&
              users.length ===
                0 && (
                <div className="flex min-h-64 items-center justify-center p-6">

                  <div className="text-center">

                    <Users className="mx-auto mb-3 size-6 text-zinc-400" />

                    <p className="font-medium">
                      No encontramos usuarios
                    </p>

                    <p className="mt-1 text-sm text-zinc-500">
                      Probá otros filtros o creá una nueva cuenta.
                    </p>

                  </div>

                </div>
              )}


            {!loading &&
              !error &&
              users.length >
                0 && (
                <div className="overflow-x-auto">

                  <Table>

                    <TableHeader>

                      <TableRow>

                        <TableHead>
                          Usuario
                        </TableHead>

                        <TableHead>
                          Rol
                        </TableHead>

                        <TableHead>
                          Estado
                        </TableHead>

                        <TableHead>
                          Creado
                        </TableHead>

                        <TableHead className="w-16" />

                      </TableRow>

                    </TableHeader>


                    <TableBody>

                      {users.map(
                        (user) => {
                          const updating =
                            updatingUserId ===
                            user.id;

                          return (
                            <TableRow
                              key={
                                user.id
                              }
                            >

                              <TableCell>

                                <p className="font-medium text-zinc-950">
                                  {user.email}
                                </p>

                                <p className="mt-1 text-xs text-zinc-400">
                                  ID #{user.id}
                                </p>

                              </TableCell>


                              <TableCell>

                                <Badge
                                  variant="outline"
                                  className={
                                    getRoleBadgeClass(
                                      user.role
                                    )
                                  }
                                >
                                  {getRoleLabel(
                                    user.role
                                  )}
                                </Badge>

                              </TableCell>


                              <TableCell>

                                {user.active ? (
                                  <Badge
                                    variant="outline"
                                    className="border-emerald-200 bg-emerald-50 text-emerald-700"
                                  >
                                    Activo
                                  </Badge>
                                ) : (
                                  <Badge
                                    variant="outline"
                                    className="border-zinc-200 bg-zinc-100 text-zinc-600"
                                  >
                                    Inactivo
                                  </Badge>
                                )}

                              </TableCell>


                              <TableCell className="text-sm text-zinc-500">
                                {formatDate(
                                  user.created_at
                                )}
                              </TableCell>


                              <TableCell>

                                <DropdownMenu>

                                  <DropdownMenuTrigger
                                    render={
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        disabled={
                                          updating
                                        }
                                        className="text-zinc-500 hover:bg-zinc-100 hover:text-zinc-950"
                                      />
                                    }
                                  >
                                    <MoreHorizontal className="size-5" />
                                  </DropdownMenuTrigger>


                                  <DropdownMenuContent
                                    align="end"
                                    className="w-52 border-zinc-200 bg-white text-zinc-950"
                                  >

                                    <DropdownMenuItem
                                      onClick={() =>
                                        openEditDialog(
                                          user
                                        )
                                      }
                                    >
                                      <Pencil className="mr-2 size-4" />

                                      Editar
                                    </DropdownMenuItem>


                                    {user.active ? (
                                      <DropdownMenuItem
                                        onClick={() =>
                                          handleActiveChange(
                                            user,
                                            false
                                          )
                                        }
                                      >
                                        <UserX className="mr-2 size-4" />

                                        Desactivar
                                      </DropdownMenuItem>
                                    ) : (
                                      <DropdownMenuItem
                                        onClick={() =>
                                          handleActiveChange(
                                            user,
                                            true
                                          )
                                        }
                                      >
                                        <UserCheck className="mr-2 size-4" />

                                        Activar
                                      </DropdownMenuItem>
                                    )}

                                  </DropdownMenuContent>

                                </DropdownMenu>

                              </TableCell>

                            </TableRow>
                          );
                        }
                      )}

                    </TableBody>

                  </Table>

                </div>
              )}

          </CardContent>

        </Card>


        <UserDialog
          open={
            dialogOpen
          }
          onOpenChange={(
            open
          ) => {
            setDialogOpen(
              open
            );

            if (!open) {
              setUserToEdit(
                null
              );
            }
          }}
          token={token}
          user={
            userToEdit
          }
          onSaved={() => {
            setRefreshKey(
              (value) =>
                value + 1
            );
          }}
        />

      </div>
    </AppShell>
  );
}