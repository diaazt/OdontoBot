"use client";

import {
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  ArchiveRestore,
  History,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserCheck,
  UserRound,
  UserX,
} from "lucide-react";

import AppShell from "@/components/app-shell";
import PatientDialog from "@/components/patient-dialog";
import PatientHistoryDialog from "@/components/patient-history-dialog";

import {
  deletePatient,
  getPatients,
  restorePatient,
  updatePatient,
} from "@/lib/api";

import type {
  Patient,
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


type PatientFilter =
  | "all"
  | "active"
  | "inactive"
  | "trash";


function getPatientName(
  patient: Patient
) {
  const name = [
    patient.first_name,
    patient.last_name,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    name ||
    patient.name ||
    `Paciente #${patient.id}`
  );
}


function formatDni(
  dni?: string | null
) {
  if (!dni) {
    return "—";
  }

  if (
    dni.length === 8
  ) {
    return `${dni.slice(
      0,
      2
    )}.${dni.slice(
      2,
      5
    )}.${dni.slice(5)}`;
  }

  return dni;
}


export default function PatientsPage() {
  const [
    token,
    setToken,
  ] = useState("");

  const [
    patients,
    setPatients,
  ] =
    useState<Patient[]>([]);

  const [
    filter,
    setFilter,
  ] =
    useState<PatientFilter>(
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

  const [
    dialogOpen,
    setDialogOpen,
  ] = useState(false);

  const [
    patientToEdit,
    setPatientToEdit,
  ] =
    useState<Patient | null>(
      null
    );

  const [
    historyOpen,
    setHistoryOpen,
  ] = useState(false);

  const [
    patientForHistory,
    setPatientForHistory,
  ] =
    useState<Patient | null>(
      null
    );

  const [
    patientToDelete,
    setPatientToDelete,
  ] =
    useState<Patient | null>(
      null
    );

  const [
    deleteDialogOpen,
    setDeleteDialogOpen,
  ] = useState(false);

  const [
    updatingPatientId,
    setUpdatingPatientId,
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

    if (
      storedToken
    ) {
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

    async function loadPatients() {
      setLoading(true);
      setError("");

      try {
        const data =
          await getPatients(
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

        setPatients(
          data
        );
      } catch (error) {
        setError(
          error instanceof Error
            ? error.message
            : "No se pudieron cargar los pacientes"
        );
      } finally {
        setLoading(
          false
        );
      }
    }

    loadPatients();
  }, [
    token,
    filter,
    debouncedSearch,
    refreshKey,
  ]);


  const visiblePatients =
    useMemo(() => {
      if (
        filter ===
        "trash"
      ) {
        return patients.filter(
          (patient) =>
            Boolean(
              patient.deleted_at
            )
        );
      }

      return patients.filter(
        (patient) =>
          !patient.deleted_at
      );
    }, [
      patients,
      filter,
    ]);


  async function handleActiveChange(
    patient: Patient,
    active: boolean
  ) {
    if (!token) {
      return;
    }

    setUpdatingPatientId(
      patient.id
    );

    setActionError("");

    try {
      const updated =
        await updatePatient(
          token,
          patient.id,
          {
            active,
          }
        );

      setPatients(
        (current) =>
          current.map(
            (item) =>
              item.id ===
              updated.id
                ? updated
                : item
          )
      );

      if (
        filter ===
          "active" &&
        !active
      ) {
        setRefreshKey(
          (value) =>
            value + 1
        );
      }

      if (
        filter ===
          "inactive" &&
        active
      ) {
        setRefreshKey(
          (value) =>
            value + 1
        );
      }
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "No se pudo actualizar el paciente"
      );
    } finally {
      setUpdatingPatientId(
        null
      );
    }
  }


  async function handleDelete() {
    if (
      !token ||
      !patientToDelete
    ) {
      return;
    }

    setUpdatingPatientId(
      patientToDelete.id
    );

    setActionError("");

    try {
      await deletePatient(
        token,
        patientToDelete.id
      );

      setDeleteDialogOpen(
        false
      );

      setPatientToDelete(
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
          : "No se pudo eliminar el paciente"
      );
    } finally {
      setUpdatingPatientId(
        null
      );
    }
  }


  async function handleRestore(
    patient: Patient
  ) {
    if (!token) {
      return;
    }

    setUpdatingPatientId(
      patient.id
    );

    setActionError("");

    try {
      await restorePatient(
        token,
        patient.id
      );

      setRefreshKey(
        (value) =>
          value + 1
      );
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "No se pudo restaurar el paciente"
      );
    } finally {
      setUpdatingPatientId(
        null
      );
    }
  }


  function openCreateDialog() {
    setPatientToEdit(
      null
    );

    setDialogOpen(
      true
    );
  }


  function openEditDialog(
    patient: Patient
  ) {
    setPatientToEdit(
      patient
    );

    setDialogOpen(
      true
    );
  }


  function openHistoryDialog(
    patient: Patient
  ) {
    setPatientForHistory(
      patient
    );

    setHistoryOpen(
      true
    );
  }


  return (
    <AppShell>
      <div className="p-6 lg:p-10">

        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">

          <div>
            <Badge
              variant="outline"
              className="mb-4 border-zinc-200 bg-white text-zinc-700"
            >
              Gestión clínica
            </Badge>

            <h1 className="text-3xl font-semibold tracking-tight">
              Pacientes
            </h1>

            <p className="mt-2 text-zinc-500">
              Administrá los pacientes de la clínica y encontralos rápidamente por nombre, DNI, teléfono o email.
            </p>
          </div>


          <Button
            onClick={
              openCreateDialog
            }
            className="bg-zinc-950 text-white hover:bg-zinc-800"
          >
            <Plus className="mr-2 size-4" />

            Nuevo paciente
          </Button>

        </div>


        {actionError && (
          <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {actionError}
          </div>
        )}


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
                  placeholder="Buscar por nombre, DNI, teléfono o email..."
                  className="pl-9"
                />

              </div>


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
                    [
                      "trash",
                      "Papelera",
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


        <Card className="border-zinc-200 bg-white shadow-sm">

          <CardHeader className="border-b border-zinc-100">

            <div className="flex items-center justify-between">

              <div>
                <CardTitle>
                  Pacientes
                </CardTitle>

                <p className="mt-1 text-sm text-zinc-500">
                  {
                    visiblePatients.length
                  }{" "}
                  resultados
                </p>
              </div>

              <UserRound className="size-5 text-zinc-400" />

            </div>

          </CardHeader>


          <CardContent className="p-0">

            {loading && (
              <div className="flex min-h-64 items-center justify-center text-sm text-zinc-500">
                Cargando pacientes...
              </div>
            )}


            {!loading &&
              error && (
                <div className="flex min-h-64 items-center justify-center p-6 text-center">

                  <div>
                    <p className="font-medium">
                      No pudimos cargar los pacientes
                    </p>

                    <p className="mt-2 text-sm text-red-600">
                      {error}
                    </p>
                  </div>

                </div>
              )}


            {!loading &&
              !error &&
              visiblePatients.length ===
                0 && (
                <div className="flex min-h-64 items-center justify-center p-6">

                  <div className="max-w-sm text-center">

                    <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-xl bg-zinc-100">
                      <UserRound className="size-5 text-zinc-500" />
                    </div>

                    <p className="font-medium">
                      No encontramos pacientes
                    </p>

                    <p className="mt-2 text-sm leading-6 text-zinc-500">
                      {filter ===
                      "trash"
                        ? "La papelera de pacientes está vacía."
                        : "Probá otra búsqueda o registrá un nuevo paciente."}
                    </p>

                  </div>

                </div>
              )}


            {!loading &&
              !error &&
              visiblePatients.length >
                0 && (
                <div className="overflow-x-auto">

                  <Table>

                    <TableHeader>
                      <TableRow>
                        <TableHead>
                          Paciente
                        </TableHead>

                        <TableHead>
                          DNI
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

                      {visiblePatients.map(
                        (
                          patient
                        ) => {
                          const deleted =
                            Boolean(
                              patient.deleted_at
                            );

                          const updating =
                            updatingPatientId ===
                            patient.id;

                          return (
                            <TableRow
                              key={
                                patient.id
                              }
                              className={
                                deleted
                                  ? "bg-zinc-50 opacity-60"
                                  : ""
                              }
                            >

                              <TableCell>

                                <div className="font-medium text-zinc-950">
                                  {getPatientName(
                                    patient
                                  )}
                                </div>

                                <div className="mt-1 text-xs text-zinc-400">
                                  ID #{patient.id}
                                </div>

                              </TableCell>


                              <TableCell className="font-mono text-sm text-zinc-700">
                                {formatDni(
                                  patient.dni
                                )}
                              </TableCell>


                              <TableCell>

                                <div className="text-sm text-zinc-700">
                                  {patient.phone ||
                                    "Sin teléfono"}
                                </div>

                                <div className="mt-1 text-xs text-zinc-400">
                                  {patient.email ||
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
                                ) : patient.active ===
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
                                    className="w-52 border-zinc-200 bg-white text-zinc-950"
                                  >

                                    {deleted ? (
                                      <DropdownMenuItem
                                        onClick={() =>
                                          handleRestore(
                                            patient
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
                                            openHistoryDialog(
                                              patient
                                            )
                                          }
                                        >
                                          <History className="mr-2 size-4" />

                                          Ver historial
                                        </DropdownMenuItem>


                                        <DropdownMenuItem
                                          onClick={() =>
                                            openEditDialog(
                                              patient
                                            )
                                          }
                                        >
                                          <Pencil className="mr-2 size-4" />

                                          Editar
                                        </DropdownMenuItem>


                                        {patient.active ===
                                        false ? (
                                          <DropdownMenuItem
                                            onClick={() =>
                                              handleActiveChange(
                                                patient,
                                                true
                                              )
                                            }
                                          >
                                            <UserCheck className="mr-2 size-4" />

                                            Activar paciente
                                          </DropdownMenuItem>
                                        ) : (
                                          <DropdownMenuItem
                                            onClick={() =>
                                              handleActiveChange(
                                                patient,
                                                false
                                              )
                                            }
                                          >
                                            <UserX className="mr-2 size-4" />

                                            Desactivar paciente
                                          </DropdownMenuItem>
                                        )}


                                        <DropdownMenuSeparator />


                                        <DropdownMenuItem
                                          onClick={() => {
                                            setPatientToDelete(
                                              patient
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


        <PatientDialog
          open={dialogOpen}
          onOpenChange={(
            open
          ) => {
            setDialogOpen(
              open
            );

            if (!open) {
              setPatientToEdit(
                null
              );
            }
          }}
          token={token}
          patient={
            patientToEdit
          }
          onSaved={() => {
            setRefreshKey(
              (value) =>
                value + 1
            );
          }}
        />


        <PatientHistoryDialog
          open={
            historyOpen
          }
          onOpenChange={(
            open
          ) => {
            setHistoryOpen(
              open
            );

            if (!open) {
              setPatientForHistory(
                null
              );
            }
          }}
          token={token}
          patient={
            patientForHistory
          }
        />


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
              setPatientToDelete(
                null
              );
            }
          }}
        >
          <DialogContent className="border-zinc-200 bg-white text-zinc-950 sm:max-w-md">

            <DialogHeader>

              <DialogTitle>
                Eliminar paciente por error
              </DialogTitle>

              <DialogDescription>
                El paciente desaparecerá de la operación normal, pero quedará guardado en la Papelera y podrá restaurarse.
              </DialogDescription>

            </DialogHeader>


            {patientToDelete && (
              <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4">

                <p className="font-medium">
                  {getPatientName(
                    patientToDelete
                  )}
                </p>

                <p className="mt-1 text-sm text-zinc-500">
                  DNI{" "}
                  {formatDni(
                    patientToDelete.dni
                  )}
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
                  updatingPatientId !==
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