"use client";

import {
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  ArchiveRestore,
  CalendarClock,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Stethoscope,
  Trash2,
  UserCheck,
  UserX,
} from "lucide-react";

import AppShell from "@/components/app-shell";
import ProfessionalDialog from "@/components/professional-dialog";
import ProfessionalScheduleDialog from "@/components/professional-schedule-dialog";

import {
  deleteProfessional,
  getProfessionals,
  restoreProfessional,
  updateProfessional,
} from "@/lib/api";

import type {
  Professional,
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import {
  Input,
} from "@/components/ui/input";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";


type ProfessionalFilter =
  | "all"
  | "active"
  | "inactive"
  | "trash";


function getProfessionalName(
  professional: Professional
) {
  const name = [
    professional.first_name,
    professional.last_name,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    name ||
    professional.name ||
    `Profesional #${professional.id}`
  );
}


export default function ProfessionalsPage() {
  const [
    token,
    setToken,
  ] = useState("");

  const [
    professionals,
    setProfessionals,
  ] =
    useState<Professional[]>([]);

  const [
    filter,
    setFilter,
  ] =
    useState<ProfessionalFilter>(
      "all"
    );

  const [
    search,
    setSearch,
  ] = useState("");

  const [
    debouncedSearch,
    setDebouncedSearch,
  ] = useState("");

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


  // CREATE / EDIT
  const [
    dialogOpen,
    setDialogOpen,
  ] = useState(false);

  const [
    professionalToEdit,
    setProfessionalToEdit,
  ] =
    useState<Professional | null>(
      null
    );


  // SCHEDULE
  const [
    scheduleOpen,
    setScheduleOpen,
  ] = useState(false);

  const [
    professionalForSchedule,
    setProfessionalForSchedule,
  ] =
    useState<Professional | null>(
      null
    );


  // DELETE
  const [
    professionalToDelete,
    setProfessionalToDelete,
  ] =
    useState<Professional | null>(
      null
    );

  const [
    deleteDialogOpen,
    setDeleteDialogOpen,
  ] = useState(false);


  const [
    updatingProfessionalId,
    setUpdatingProfessionalId,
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

    async function loadProfessionals() {
      setLoading(true);
      setError("");

      try {
        const data =
          await getProfessionals(
            token,
            {
              q:
                debouncedSearch ||
                undefined,

              active:
                filter ===
                "active"
                  ? true
                  : filter ===
                      "inactive"
                    ? false
                    : undefined,

              includeDeleted:
                filter ===
                "trash",

              pageSize: 100,
            }
          );

        setProfessionals(
          data
        );
      } catch (error) {
        setError(
          error instanceof Error
            ? error.message
            : "No se pudieron cargar los profesionales"
        );
      } finally {
        setLoading(
          false
        );
      }
    }

    loadProfessionals();
  }, [
    token,
    filter,
    debouncedSearch,
    refreshKey,
  ]);


  const visibleProfessionals =
    useMemo(() => {
      if (
        filter ===
        "trash"
      ) {
        return professionals.filter(
          (professional) =>
            Boolean(
              professional.deleted_at
            )
        );
      }

      return professionals.filter(
        (professional) =>
          !professional.deleted_at
      );
    }, [
      professionals,
      filter,
    ]);


  async function handleActiveChange(
    professional: Professional,
    active: boolean
  ) {
    if (!token) {
      return;
    }

    setUpdatingProfessionalId(
      professional.id
    );

    setActionError("");

    try {
      await updateProfessional(
        token,
        professional.id,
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
          : "No se pudo actualizar el profesional"
      );
    } finally {
      setUpdatingProfessionalId(
        null
      );
    }
  }


  async function handleDelete() {
    if (
      !token ||
      !professionalToDelete
    ) {
      return;
    }

    setUpdatingProfessionalId(
      professionalToDelete.id
    );

    setActionError("");

    try {
      await deleteProfessional(
        token,
        professionalToDelete.id
      );

      setDeleteDialogOpen(
        false
      );

      setProfessionalToDelete(
        null
      );

      setRefreshKey(
        (value) =>
          value + 1
      );
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "No se pudo eliminar el profesional"
      );
    } finally {
      setUpdatingProfessionalId(
        null
      );
    }
  }


  async function handleRestore(
    professional: Professional
  ) {
    if (!token) {
      return;
    }

    setUpdatingProfessionalId(
      professional.id
    );

    setActionError("");

    try {
      await restoreProfessional(
        token,
        professional.id
      );

      setRefreshKey(
        (value) =>
          value + 1
      );
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "No se pudo restaurar el profesional"
      );
    } finally {
      setUpdatingProfessionalId(
        null
      );
    }
  }


  function openCreateDialog() {
    setProfessionalToEdit(
      null
    );

    setDialogOpen(
      true
    );
  }


  function openEditDialog(
    professional: Professional
  ) {
    setProfessionalToEdit(
      professional
    );

    setDialogOpen(
      true
    );
  }


  function openScheduleDialog(
    professional: Professional
  ) {
    setProfessionalForSchedule(
      professional
    );

    setScheduleOpen(
      true
    );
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
              Equipo clínico
            </Badge>

            <h1 className="text-3xl font-semibold tracking-tight">
              Profesionales
            </h1>

            <p className="mt-2 text-zinc-500">
              Administrá los profesionales, sus datos y su disponibilidad.
            </p>

          </div>


          <Button
            onClick={
              openCreateDialog
            }
            className="bg-zinc-950 text-white hover:bg-zinc-800"
          >
            <Plus className="mr-2 size-4" />

            Nuevo profesional
          </Button>

        </div>


        {actionError && (
          <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {actionError}
          </div>
        )}


        {/* SEARCH / FILTERS */}
        <Card className="mb-6 border-zinc-200 bg-white shadow-sm">

          <CardContent className="p-4">

            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">

              <div className="relative w-full lg:max-w-md">

                <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />

                <Input
                  value={
                    search
                  }
                  onChange={(
                    event
                  ) =>
                    setSearch(
                      event.target.value
                    )
                  }
                  placeholder="Buscar por nombre, especialidad, matrícula, teléfono o email..."
                  className="pl-9"
                />

              </div>


              <div className="flex flex-wrap gap-2">

                {(
                  [
                    ["all", "Todos"],
                    ["active", "Activos"],
                    ["inactive", "Inactivos"],
                    ["trash", "Papelera"],
                  ] as const
                ).map(
                  ([
                    value,
                    label,
                  ]) => (
                    <Button
                      key={value}
                      variant={
                        filter ===
                        value
                          ? "default"
                          : "outline"
                      }
                      onClick={() =>
                        setFilter(
                          value
                        )
                      }
                      className={
                        filter ===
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


        {/* LIST */}
        <Card className="border-zinc-200 bg-white shadow-sm">

          <CardHeader className="border-b border-zinc-100">

            <div className="flex items-center justify-between">

              <div>

                <CardTitle>
                  Profesionales
                </CardTitle>

                <p className="mt-1 text-sm text-zinc-500">
                  {
                    visibleProfessionals.length
                  }{" "}
                  resultados
                </p>

              </div>

              <Stethoscope className="size-5 text-zinc-400" />

            </div>

          </CardHeader>


          <CardContent className="p-0">

            {loading && (
              <div className="flex min-h-64 items-center justify-center text-sm text-zinc-500">
                Cargando profesionales...
              </div>
            )}


            {!loading &&
              error && (
                <div className="flex min-h-64 items-center justify-center p-6 text-center">

                  <div>

                    <p className="font-medium">
                      No pudimos cargar los profesionales
                    </p>

                    <p className="mt-2 text-sm text-red-600">
                      {error}
                    </p>

                  </div>

                </div>
              )}


            {!loading &&
              !error &&
              visibleProfessionals.length ===
                0 && (
                <div className="flex min-h-64 items-center justify-center p-6">

                  <div className="max-w-sm text-center">

                    <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-xl bg-zinc-100">

                      <Stethoscope className="size-5 text-zinc-500" />

                    </div>

                    <p className="font-medium">
                      No encontramos profesionales
                    </p>

                    <p className="mt-2 text-sm leading-6 text-zinc-500">
                      {filter ===
                      "trash"
                        ? "La papelera está vacía."
                        : "Probá otra búsqueda o registrá un nuevo profesional."}
                    </p>

                  </div>

                </div>
              )}


            {!loading &&
              !error &&
              visibleProfessionals.length >
                0 && (
                <div className="overflow-x-auto">

                  <Table>

                    <TableHeader>

                      <TableRow>

                        <TableHead>
                          Profesional
                        </TableHead>

                        <TableHead>
                          Especialidad
                        </TableHead>

                        <TableHead>
                          Matrícula
                        </TableHead>

                        <TableHead>
                          Contacto
                        </TableHead>

                        <TableHead>
                          Estado
                        </TableHead>

                        <TableHead className="w-16" />

                      </TableRow>

                    </TableHeader>


                    <TableBody>

                      {visibleProfessionals.map(
                        (
                          professional
                        ) => {
                          const deleted =
                            Boolean(
                              professional.deleted_at
                            );

                          const updating =
                            updatingProfessionalId ===
                            professional.id;

                          return (
                            <TableRow
                              key={
                                professional.id
                              }
                              className={
                                deleted
                                  ? "bg-zinc-50 opacity-60"
                                  : ""
                              }
                            >

                              <TableCell>

                                <div className="font-medium text-zinc-950">
                                  {getProfessionalName(
                                    professional
                                  )}
                                </div>

                                <div className="mt-1 text-xs text-zinc-400">
                                  ID #{professional.id}
                                </div>

                              </TableCell>


                              <TableCell>
                                {professional.specialty ||
                                  "—"}
                              </TableCell>


                              <TableCell>
                                {professional.license_number ||
                                  "—"}
                              </TableCell>


                              <TableCell>

                                <div className="text-sm text-zinc-700">
                                  {professional.phone ||
                                    "Sin teléfono"}
                                </div>

                                <div className="mt-1 text-xs text-zinc-400">
                                  {professional.email ||
                                    "Sin email"}
                                </div>

                              </TableCell>


                              <TableCell>

                                {deleted ? (
                                  <Badge
                                    variant="outline"
                                    className="border-red-200 bg-red-50 text-red-600"
                                  >
                                    Eliminado
                                  </Badge>
                                ) : professional.active ===
                                  false ? (
                                  <Badge
                                    variant="outline"
                                    className="border-zinc-200 bg-zinc-100 text-zinc-600"
                                  >
                                    Inactivo
                                  </Badge>
                                ) : (
                                  <Badge
                                    variant="outline"
                                    className="border-emerald-200 bg-emerald-50 text-emerald-700"
                                  >
                                    Activo
                                  </Badge>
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
                                    className="w-56 border-zinc-200 bg-white text-zinc-950"
                                  >

                                    {deleted ? (
                                      <DropdownMenuItem
                                        onClick={() =>
                                          handleRestore(
                                            professional
                                          )
                                        }
                                      >
                                        <ArchiveRestore className="mr-2 size-4" />

                                        Restaurar
                                      </DropdownMenuItem>
                                    ) : (
                                      <>

                                        <DropdownMenuItem
                                          onClick={() =>
                                            openScheduleDialog(
                                              professional
                                            )
                                          }
                                        >
                                          <CalendarClock className="mr-2 size-4" />

                                          Administrar agenda
                                        </DropdownMenuItem>


                                        <DropdownMenuItem
                                          onClick={() =>
                                            openEditDialog(
                                              professional
                                            )
                                          }
                                        >
                                          <Pencil className="mr-2 size-4" />

                                          Editar
                                        </DropdownMenuItem>


                                        {professional.active ===
                                        false ? (
                                          <DropdownMenuItem
                                            onClick={() =>
                                              handleActiveChange(
                                                professional,
                                                true
                                              )
                                            }
                                          >
                                            <UserCheck className="mr-2 size-4" />

                                            Activar profesional
                                          </DropdownMenuItem>
                                        ) : (
                                          <DropdownMenuItem
                                            onClick={() =>
                                              handleActiveChange(
                                                professional,
                                                false
                                              )
                                            }
                                          >
                                            <UserX className="mr-2 size-4" />

                                            Desactivar profesional
                                          </DropdownMenuItem>
                                        )}


                                        <DropdownMenuSeparator />


                                        <DropdownMenuItem
                                          onClick={() => {
                                            setProfessionalToDelete(
                                              professional
                                            );

                                            setDeleteDialogOpen(
                                              true
                                            );
                                          }}
                                          className="text-red-600 focus:bg-red-50 focus:text-red-700"
                                        >
                                          <Trash2 className="mr-2 size-4" />

                                          Eliminar por error
                                        </DropdownMenuItem>

                                      </>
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


        {/* CREATE / EDIT */}
        <ProfessionalDialog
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
              setProfessionalToEdit(
                null
              );
            }
          }}
          token={token}
          professional={
            professionalToEdit
          }
          onSaved={() => {
            setRefreshKey(
              (value) =>
                value + 1
            );
          }}
        />


        {/* SCHEDULE */}
        <ProfessionalScheduleDialog
          open={
            scheduleOpen
          }
          onOpenChange={(
            open
          ) => {
            setScheduleOpen(
              open
            );

            if (!open) {
              setProfessionalForSchedule(
                null
              );
            }
          }}
          token={token}
          professional={
            professionalForSchedule
          }
        />


        {/* DELETE */}
        <Dialog
          open={
            deleteDialogOpen
          }
          onOpenChange={(
            open
          ) => {
            setDeleteDialogOpen(
              open
            );

            if (!open) {
              setProfessionalToDelete(
                null
              );
            }
          }}
        >

          <DialogContent className="border-zinc-200 bg-white text-zinc-950 sm:max-w-md">

            <DialogHeader>

              <DialogTitle>
                Eliminar profesional por error
              </DialogTitle>

              <DialogDescription>
                El profesional desaparecerá de la operación normal, pero quedará guardado en la Papelera.
              </DialogDescription>

            </DialogHeader>


            {professionalToDelete && (
              <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4">

                <p className="font-medium">
                  {getProfessionalName(
                    professionalToDelete
                  )}
                </p>

                <p className="mt-1 text-sm text-zinc-500">
                  {professionalToDelete.specialty ||
                    "Sin especialidad"}
                </p>

              </div>
            )}


            <DialogFooter>

              <Button
                variant="outline"
                onClick={() =>
                  setDeleteDialogOpen(
                    false
                  )
                }
              >
                Volver
              </Button>


              <Button
                onClick={
                  handleDelete
                }
                disabled={
                  updatingProfessionalId !==
                  null
                }
                className="bg-red-600 text-white hover:bg-red-700"
              >
                <Trash2 className="mr-2 size-4" />

                Eliminar por error
              </Button>

            </DialogFooter>

          </DialogContent>

        </Dialog>

      </div>
    </AppShell>
  );
}