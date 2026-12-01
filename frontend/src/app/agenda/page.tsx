"use client";

import {
  Suspense,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  ArchiveRestore,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleX,
  Clock3,
  MoreHorizontal,
  Plus,
  Stethoscope,
  Trash2,
  UserX,
} from "lucide-react";

import { useSearchParams } from "next/navigation";
import AppShell from "@/components/app-shell";
import NewAppointmentDialog from "@/components/new-appointment-dialog";
import RescheduleAppointmentDialog from "@/components/reschedule-appointment-dialog";

import {
  deleteAppointment,
  getDayAppointments,
  getPatients,
  getProfessionals,
  getServices,
  restoreAppointment,
  updateAppointmentStatus,
} from "@/lib/api";

import type {
  Appointment,
  AppointmentStatus,
  Patient,
  Professional,
  Service,
} from "@/lib/api";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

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


const filters = [
  ["all", "Todos"],
  ["active", "Activos"],
  ["scheduled", "Por confirmar"],
  ["cancelled", "Cancelados"],
  ["trash", "Papelera"],
] as const;

type AgendaFilter = typeof filters[number][0];

function getDateKey(date: Date) {
  return [
    date.getFullYear(),
    String(
      date.getMonth() + 1
    ).padStart(2, "0"),
    String(
      date.getDate()
    ).padStart(2, "0"),
  ].join("-");
}


function formatSelectedDate(
  date: Date
) {
  return new Intl.DateTimeFormat(
    "es-AR",
    {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }
  ).format(date);
}


function formatTime(
  value: string
) {
  return new Intl.DateTimeFormat(
    "es-AR",
    {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }
  ).format(
    new Date(value)
  );
}


function changeDay(
  date: Date,
  amount: number
) {
  const nextDate =
    new Date(date);

  nextDate.setDate(
    nextDate.getDate() +
      amount
  );

  return nextDate;
}


function getStatusLabel(
  status: Appointment["status"]
) {
  const labels = {
    scheduled: "Agendado",
    confirmed: "Confirmado",
    completed: "Completado",
    cancelled: "Cancelado",
    no_show: "No asistió",
  };

  return labels[status];
}


function getStatusClass(
  status: Appointment["status"]
) {
  const classes = {
    scheduled:
      "border-zinc-200 bg-white text-zinc-700",

    confirmed:
      "border-blue-200 bg-blue-50 text-blue-700",

    completed:
      "border-emerald-200 bg-emerald-50 text-emerald-700",

    cancelled:
      "border-zinc-200 bg-zinc-100 text-zinc-500",

    no_show:
      "border-amber-200 bg-amber-50 text-amber-700",
  };

  return classes[status];
}


function getPersonName(
  person:
    | Patient
    | Professional
    | undefined,
  fallback: string
) {
  if (!person) {
    return fallback;
  }

  if (person.name) {
    return person.name;
  }

  const fullName = [
    person.first_name,
    person.last_name,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    fullName ||
    fallback
  );
}


export default function AgendaPage() {
  return <Suspense fallback={<p>Cargando agenda...</p>}><Agenda /></Suspense>;
}

function Agenda() {
  const [
    selectedDate,
    setSelectedDate,
  ] =
    useState<Date | null>(
      null
    );

  const [
    appointments,
    setAppointments,
  ] =
    useState<Appointment[]>([]);

  const [
    patients,
    setPatients,
  ] =
    useState<Patient[]>([]);

  const [
    professionals,
    setProfessionals,
  ] =
    useState<Professional[]>([]);

  const [
    services,
    setServices,
  ] =
    useState<Service[]>([]);

  const params = useSearchParams();
  const linkedDay = params.get("dia");
  const agendaFilter = filters.find(([key]) => key === params.get("estado"))?.[0] ?? "all";

  function setAgendaFilter(value: AgendaFilter) {
    const url = new URL(window.location.href);
    if (value === "all") url.searchParams.delete("estado");
    else url.searchParams.set("estado", value);
    window.history.replaceState(null, "", url.toString());
  }

  const [
    newAppointmentOpen,
    setNewAppointmentOpen,
  ] =
    useState(false);

  const [
    appointmentToReschedule,
    setAppointmentToReschedule,
  ] =
    useState<Appointment | null>(
      null
    );

  const [
    rescheduleOpen,
    setRescheduleOpen,
  ] =
    useState(false);

  const [
    appointmentToDelete,
    setAppointmentToDelete,
  ] =
    useState<Appointment | null>(
      null
    );

  const [
    deleteDialogOpen,
    setDeleteDialogOpen,
  ] =
    useState(false);

  const [
    refreshKey,
    setRefreshKey,
  ] =
    useState(0);

  const [
    authToken,
    setAuthToken,
  ] =
    useState("");

  const [
    loading,
    setLoading,
  ] =
    useState(true);

  const [
    error,
    setError,
  ] =
    useState("");

  const [
    actionError,
    setActionError,
  ] =
    useState("");

  const [
    updatingAppointmentId,
    setUpdatingAppointmentId,
  ] =
    useState<number | null>(
      null
    );


  useEffect(() => {
    setSelectedDate(linkedDay && /^\d{4}-\d{2}-\d{2}$/.test(linkedDay) ? new Date(linkedDay+"T12:00:00") : new Date());
  }, [linkedDay]);


  useEffect(() => {
    if (!selectedDate) return;
    const token = sessionStorage.getItem("odontobot_access_token");
    if (!token) {
      setLoading(false);
      return;
    }
    setAuthToken(token);
    let current = true;
    setLoading(true);
    setError("");
    Promise.all([
      getDayAppointments(token, selectedDate, true), getPatients(token), getProfessionals(token), getServices(token),
    ]).then(([rows, patientList, professionalList, serviceList]) => {
      if (!current) return;
      setAppointments(rows);
      setPatients(patientList);
      setProfessionals(professionalList);
      setServices(serviceList);
    }).catch((err: unknown) => {
      if (current) setError(err instanceof Error ? err.message : "No se pudo cargar la agenda");
    }).finally(() => {
      if (current) setLoading(false);
    });
    return () => { current = false; };
  }, [selectedDate, refreshKey]);


  const requestedTurn = params.get("reprogramar");
  useEffect(() => {
    if (!requestedTurn || !selectedDate || getDateKey(selectedDate) !== linkedDay) return;
    const target = appointments.find(item => String(item.id) === requestedTurn &&
      !item.deleted_at && ["scheduled","confirmed"].includes(item.status) &&
      getDateKey(new Date(item.start_at)) === linkedDay);
    if (!target) return;
    setAppointmentToReschedule(target);
    setRescheduleOpen(true);
    const url = new URL(window.location.href);
    url.searchParams.delete("reprogramar");
    window.history.replaceState(null,"",url);
  }, [requestedTurn, appointments, selectedDate, linkedDay]);
  async function handleStatusChange(
    appointment: Appointment,
    status: AppointmentStatus
  ) {
    if (!authToken) {
      return;
    }

    setUpdatingAppointmentId(
      appointment.id
    );

    setActionError("");

    try {
      const updatedAppointment =
        await updateAppointmentStatus(
          authToken,
          appointment.id,
          status
        );

      setAppointments(
        (current) =>
          current.map(
            (item) =>
              item.id ===
              updatedAppointment.id
                ? updatedAppointment
                : item
          )
      );
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "No se pudo actualizar el turno"
      );
    } finally {
      setUpdatingAppointmentId(
        null
      );
    }
  }


  async function handleDelete() {
    if (
      !authToken ||
      !appointmentToDelete
    ) {
      return;
    }

    setUpdatingAppointmentId(
      appointmentToDelete.id
    );

    setActionError("");

    try {
      const deleted =
        await deleteAppointment(
          authToken,
          appointmentToDelete.id
        );

      setAppointments(
        (current) =>
          current.map(
            (item) =>
              item.id === deleted.id
                ? deleted
                : item
          )
      );

      setDeleteDialogOpen(
        false
      );

      setAppointmentToDelete(
        null
      );
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "No se pudo eliminar el turno"
      );
    } finally {
      setUpdatingAppointmentId(
        null
      );
    }
  }


  async function handleRestore(
    appointment: Appointment
  ) {
    if (!authToken) {
      return;
    }

    setUpdatingAppointmentId(
      appointment.id
    );

    setActionError("");

    try {
      const restored =
        await restoreAppointment(
          authToken,
          appointment.id
        );

      setAppointments(
        (current) =>
          current.map(
            (item) =>
              item.id ===
              restored.id
                ? restored
                : item
          )
      );
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "No se pudo restaurar el turno"
      );
    } finally {
      setUpdatingAppointmentId(
        null
      );
    }
  }


  const patientById =
    useMemo(
      () =>
        new Map(
          patients.map(
            (patient) => [
              patient.id,
              patient,
            ]
          )
        ),
      [patients]
    );


  const professionalById =
    useMemo(
      () =>
        new Map(
          professionals.map(
            (professional) => [
              professional.id,
              professional,
            ]
          )
        ),
      [professionals]
    );


  const serviceById =
    useMemo(
      () =>
        new Map(
          services.map(
            (service) => [
              service.id,
              service,
            ]
          )
        ),
      [services]
    );


  const appointmentsForSelectedDay =
    useMemo(() => {
      if (!selectedDate) {
        return [];
      }

      const selectedKey =
        getDateKey(
          selectedDate
        );

      return appointments
        .filter(
          (appointment) => {
            const appointmentDate =
              new Date(
                appointment.start_at
              );

            if (
              getDateKey(
                appointmentDate
              ) !== selectedKey
            ) {
              return false;
            }

            if (
              agendaFilter ===
              "trash"
            ) {
              return Boolean(
                appointment.deleted_at
              );
            }

            if (
              appointment.deleted_at
            ) {
              return false;
            }

            if (agendaFilter === "scheduled") {
              return appointment.status === "scheduled";
            }

            if (
              agendaFilter ===
              "active"
            ) {
              return (
                appointment.status ===
                  "scheduled" ||
                appointment.status ===
                  "confirmed"
              );
            }

            if (
              agendaFilter ===
              "cancelled"
            ) {
              return (
                appointment.status ===
                "cancelled"
              );
            }

            return true;
          }
        )
        .sort(
          (a, b) =>
            new Date(
              a.start_at
            ).getTime() -
            new Date(
              b.start_at
            ).getTime()
        );
    }, [
      appointments,
      selectedDate,
      agendaFilter,
    ]);


  function getEmptyMessage() {
    if (agendaFilter === "scheduled") {
      return { title: "No hay turnos por confirmar", description: "No quedan confirmaciones pendientes para este día." };
    }

    if (
      agendaFilter ===
      "trash"
    ) {
      return {
        title:
          "La papelera está vacía",

        description:
          "Los turnos eliminados por error aparecerán acá.",
      };
    }

    if (
      agendaFilter ===
      "cancelled"
    ) {
      return {
        title:
          "No hay turnos cancelados",

        description:
          "No hay cancelaciones para este día.",
      };
    }

    if (
      agendaFilter ===
      "active"
    ) {
      return {
        title:
          "No hay turnos activos",

        description:
          "No hay turnos agendados o confirmados para este día.",
      };
    }

    return {
      title:
        "No hay turnos este día",

      description:
        "Podés crear un turno manualmente o dejar que OdontoBot encuentre disponibilidad y lo agende.",
    };
  }


  const emptyMessage =
    getEmptyMessage();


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
              Agenda clínica
            </Badge>

            <h1 className="text-3xl font-semibold tracking-tight">
              Turnos
            </h1>

            <p className="mt-2 text-zinc-500">
              Administrá la agenda de la clínica
              y supervisá los turnos creados por
              OdontoBot.
            </p>
          </div>


          <Button
            onClick={() =>
              setNewAppointmentOpen(
                true
              )
            }
            className="bg-zinc-950 text-white hover:bg-zinc-800"
          >
            <Plus className="mr-2 size-4" />

            Nuevo turno
          </Button>

        </div>


        {actionError && (
          <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {actionError}
          </div>
        )}


        {/* DATE */}
        <Card className="mb-4 border-zinc-200 bg-white shadow-sm">

          <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">

            <div className="flex items-center gap-2">

              <Button
                variant="outline"
                size="icon"
                aria-label="Día anterior"
                disabled={
                  !selectedDate
                }
                className="border-zinc-200 bg-white text-zinc-950 hover:bg-zinc-100"
                onClick={() => {
                  if (
                    !selectedDate
                  ) {
                    return;
                  }

                  setSelectedDate(
                    changeDay(
                      selectedDate,
                      -1
                    )
                  );
                }}
              >
                <ChevronLeft className="size-4" />
              </Button>


              <Button
                variant="outline"
                className="border-zinc-200 bg-white px-5 text-zinc-950 hover:bg-zinc-100"
                onClick={() =>
                  setSelectedDate(
                    new Date()
                  )
                }
              >
                Hoy
              </Button>


              <Button
                variant="outline"
                size="icon"
                aria-label="Día siguiente"
                disabled={
                  !selectedDate
                }
                className="border-zinc-200 bg-white text-zinc-950 hover:bg-zinc-100"
                onClick={() => {
                  if (
                    !selectedDate
                  ) {
                    return;
                  }

                  setSelectedDate(
                    changeDay(
                      selectedDate,
                      1
                    )
                  );
                }}
              >
                <ChevronRight className="size-4" />
              </Button>

              <input
                type="date"
                aria-label="Fecha de la agenda"
                className="min-w-0 rounded-md border border-zinc-200 bg-white px-2 py-1 text-sm"
                value={selectedDate ? getDateKey(selectedDate) : ""}
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  if (value) setSelectedDate(new Date(value + "T12:00:00"));
                }}
              />
            </div>


            <div>
              <p className="font-medium text-zinc-950">
                {selectedDate
                  ? formatSelectedDate(
                      selectedDate
                    )
                  : "Cargando fecha..."}
              </p>

              <p className="mt-1 text-sm text-zinc-500">
                {
                  appointmentsForSelectedDay.length
                }{" "}
                turnos
              </p>
            </div>

          </CardContent>

        </Card>


        {/* FILTERS */}
        <div className="mb-6 flex flex-wrap gap-2">

          {filters.map(([key, label]) => (
            <Button
              key={key}
              aria-pressed={agendaFilter === key}
              variant={agendaFilter === key ? "default" : "outline"}
              onClick={() => setAgendaFilter(key)}
              className={agendaFilter === key
                ? "bg-zinc-950 text-white hover:bg-zinc-800"
                : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100"}
            >
              {key === "trash" && <Trash2 className="mr-2 size-4" />}
              {label}
            </Button>
          ))}
        </div>


        {/* AGENDA */}
        <Card className="border-zinc-200 bg-white shadow-sm">

          <CardHeader className="border-b border-zinc-100">

            <div className="flex items-center justify-between">

              <CardTitle>
                Agenda del día
              </CardTitle>

              <CalendarDays className="size-5 text-zinc-400" />

            </div>

          </CardHeader>


          <CardContent className="p-0">

            {loading && (
              <div className="flex min-h-72 items-center justify-center">

                <p className="text-sm text-zinc-500">
                  Cargando agenda...
                </p>

              </div>
            )}


            {!loading &&
              error && (
                <div className="flex min-h-72 items-center justify-center p-6">

                  <div className="text-center">

                    <p className="font-medium">
                      No pudimos cargar la agenda
                    </p>

                    <p className="mt-2 text-sm text-red-600">
                      {error}
                    </p>

                  </div>

                </div>
              )}


            {!loading &&
              !error &&
              appointmentsForSelectedDay.length ===
                0 && (
                <div className="flex min-h-72 items-center justify-center p-6">

                  <div className="max-w-sm text-center">

                    <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-xl bg-zinc-100">

                      {agendaFilter ===
                      "trash" ? (
                        <Trash2 className="size-5 text-zinc-500" />
                      ) : (
                        <CalendarDays className="size-5 text-zinc-500" />
                      )}

                    </div>

                    <p className="font-medium">
                      {
                        emptyMessage.title
                      }
                    </p>

                    <p className="mt-2 text-sm leading-6 text-zinc-500">
                      {
                        emptyMessage.description
                      }
                    </p>

                  </div>

                </div>
              )}


            {!loading &&
              !error &&
              appointmentsForSelectedDay.length >
                0 && (
                <div className="divide-y divide-zinc-100">

                  {appointmentsForSelectedDay.map(
                    (
                      appointment
                    ) => {
                      const patient =
                        patientById.get(
                          appointment.patient_id
                        );

                      const professional =
                        professionalById.get(
                          appointment.professional_id
                        );

                      const service =
                        appointment.service_id
                          ? serviceById.get(
                              appointment.service_id
                            )
                          : undefined;

                      const updating =
                        updatingAppointmentId ===
                        appointment.id;

                      const inactive =
                        appointment.status ===
                          "cancelled" ||
                        appointment.status ===
                          "completed";

                      const deleted =
                        Boolean(
                          appointment.deleted_at
                        );

                      return (
                        <div
                          key={
                            appointment.id
                          }
                          className={
                            deleted ||
                            appointment.status ===
                              "cancelled"
                              ? "flex gap-5 bg-zinc-50 p-5 opacity-60"
                              : "flex gap-5 p-5 transition hover:bg-zinc-50"
                          }
                        >

                          {/* TIME */}
                          <div className="w-24 shrink-0">

                            <p className="font-semibold text-zinc-950">
                              {formatTime(
                                appointment.start_at
                              )}
                            </p>

                            <p className="mt-1 text-xs text-zinc-400">
                              hasta{" "}
                              {formatTime(
                                appointment.end_at
                              )}
                            </p>

                          </div>


                          <div className="min-w-0 flex-1">

                            <div className="flex items-start justify-between gap-4">

                              <div className="min-w-0">

                                <div className="flex flex-wrap items-center gap-2">

                                  <p className="font-medium text-zinc-950">
                                    {getPersonName(
                                      patient,
                                      `Paciente #${appointment.patient_id}`
                                    )}
                                  </p>


                                  <Badge
                                    variant="outline"
                                    className={
                                      getStatusClass(
                                        appointment.status
                                      )
                                    }
                                  >
                                    {getStatusLabel(
                                      appointment.status
                                    )}
                                  </Badge>


                                  {deleted && (
                                    <Badge
                                      variant="outline"
                                      className="border-red-200 bg-red-50 text-red-600"
                                    >
                                      Eliminado
                                    </Badge>
                                  )}

                                </div>


                                {service && (
                                  <p className="mt-1 text-sm font-medium text-zinc-700">
                                    {
                                      service.name
                                    }
                                  </p>
                                )}


                                <div className="mt-2 flex items-center gap-2 text-sm text-zinc-500">

                                  <Stethoscope className="size-4" />

                                  {getPersonName(
                                    professional,
                                    `Profesional #${appointment.professional_id}`
                                  )}

                                </div>


                                <div className="mt-1 flex items-center gap-2 text-xs text-zinc-400">

                                  <Clock3 className="size-3.5" />

                                  {formatTime(
                                    appointment.start_at
                                  )}

                                  {" — "}

                                  {formatTime(
                                    appointment.end_at
                                  )}

                                </div>


                                {appointment.status === "cancelled" && !appointment.deleted_at && Date.parse(appointment.start_at) > Date.now() && <a className="mt-2 inline-block font-medium underline" href={"/espera?turno="+appointment.id}>Ver pacientes en espera</a>}
                                {appointment.reason && (
                                  <p className="mt-3 text-sm text-zinc-500">
                                    {
                                      appointment.reason
                                    }
                                  </p>
                                )}

                              </div>


                              {/* ACTIONS */}
                              <DropdownMenu>

                                <DropdownMenuTrigger
                                  render={
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      disabled={
                                        updating
                                      }
                                      className="shrink-0 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-950"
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
                                          appointment
                                        )
                                      }
                                    >
                                      <ArchiveRestore className="mr-2 size-4" />

                                      Restaurar turno
                                    </DropdownMenuItem>
                                  ) : (
                                    <>

                                      <DropdownMenuItem
                                        disabled={
                                          appointment.status !==
                                          "scheduled"
                                        }
                                        onClick={() =>
                                          handleStatusChange(
                                            appointment,
                                            "confirmed"
                                          )
                                        }
                                      >
                                        <CheckCircle2 className="mr-2 size-4" />

                                        Confirmar turno
                                      </DropdownMenuItem>


                                      <DropdownMenuItem
                                        disabled={
                                          inactive ||
                                          appointment.status ===
                                            "no_show"
                                        }
                                        onClick={() =>
                                          handleStatusChange(
                                            appointment,
                                            "completed"
                                          )
                                        }
                                      >
                                        <CheckCircle2 className="mr-2 size-4" />

                                        Marcar completado
                                      </DropdownMenuItem>


                                      <DropdownMenuItem
                                        disabled={
                                          inactive ||
                                          appointment.status ===
                                            "no_show"
                                        }
                                        onClick={() =>
                                          handleStatusChange(
                                            appointment,
                                            "no_show"
                                          )
                                        }
                                      >
                                        <UserX className="mr-2 size-4" />

                                        No asistió
                                      </DropdownMenuItem>


                                      <DropdownMenuItem
                                        disabled={
                                          appointment.status ===
                                            "cancelled" ||
                                          appointment.status ===
                                            "completed" ||
                                          appointment.status ===
                                            "no_show"
                                        }
                                        onClick={() => {
                                          setAppointmentToReschedule(
                                            appointment
                                          );

                                          setRescheduleOpen(
                                            true
                                          );
                                        }}
                                      >
                                        <CalendarClock className="mr-2 size-4" />

                                        Reprogramar turno
                                      </DropdownMenuItem>


                                      <DropdownMenuSeparator />


                                      <DropdownMenuItem
                                        disabled={
                                          appointment.status ===
                                            "cancelled" ||
                                          appointment.status ===
                                            "completed"
                                        }
                                        onClick={() =>
                                          handleStatusChange(
                                            appointment,
                                            "cancelled"
                                          )
                                        }
                                        className="text-amber-700 focus:bg-amber-50 focus:text-amber-800"
                                      >
                                        <CircleX className="mr-2 size-4" />

                                        Cancelar turno
                                      </DropdownMenuItem>


                                      <DropdownMenuSeparator />


                                      <DropdownMenuItem
                                        onClick={() => {
                                          setAppointmentToDelete(
                                            appointment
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

                            </div>

                          </div>

                        </div>
                      );
                    }
                  )}

                </div>
              )}

          </CardContent>

        </Card>


        {/* NEW */}
        <NewAppointmentDialog
          open={
            newAppointmentOpen
          }
          onOpenChange={
            setNewAppointmentOpen
          }
          token={
            authToken
          }
          patients={
            patients.filter(
              (patient) =>
                patient.active !==
                  false &&
                !patient.deleted_at
            )
          }
          professionals={
            professionals.filter(
              (professional) =>
                professional.active !==
                  false &&
                !professional.deleted_at
            )
          }
          services={
            services.filter(
              (service) =>
                service.active !==
                  false &&
                !service.deleted_at
            )
          }
          defaultDate={
            selectedDate
          }
          onCreated={() => {
            setRefreshKey(
              (current) =>
                current + 1
            );
          }}
        />


        {/* RESCHEDULE */}
        <RescheduleAppointmentDialog
          open={
            rescheduleOpen
          }
          onOpenChange={(
            open
          ) => {
            setRescheduleOpen(
              open
            );

            if (!open) {
              setAppointmentToReschedule(
                null
              );
            }
          }}
          token={
            authToken
          }
          appointment={
            appointmentToReschedule
          }
          professional={
            appointmentToReschedule
              ? professionalById.get(
                  appointmentToReschedule.professional_id
                )
              : undefined
          }
          onUpdated={(
            updatedAppointment
          ) => {
            setAppointments(
              (current) =>
                current.map(
                  (appointment) =>
                    appointment.id ===
                    updatedAppointment.id
                      ? updatedAppointment
                      : appointment
                )
            );
          }}
        />


        {/* DELETE CONFIRMATION */}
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
              setAppointmentToDelete(
                null
              );
            }
          }}
        >
          <DialogContent className="border-zinc-200 bg-white text-zinc-950 sm:max-w-md">

            <DialogHeader>

              <DialogTitle>
                Eliminar turno por error
              </DialogTitle>

              <DialogDescription className="text-zinc-500">
                Esta acción no borra definitivamente
                el turno. Se moverá a la Papelera y
                podrá restaurarse más adelante.
              </DialogDescription>

            </DialogHeader>


            {appointmentToDelete && (
              <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4">

                <p className="font-medium">
                  {getPersonName(
                    patientById.get(
                      appointmentToDelete.patient_id
                    ),
                    `Paciente #${appointmentToDelete.patient_id}`
                  )}
                </p>

                <p className="mt-1 text-sm text-zinc-500">
                  {selectedDate
                    ? formatSelectedDate(
                        new Date(
                          appointmentToDelete.start_at
                        )
                      )
                    : ""}
                  {" · "}
                  {formatTime(
                    appointmentToDelete.start_at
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
                className="border-zinc-200 bg-white text-zinc-950 hover:bg-zinc-100"
              >
                Volver
              </Button>


              <Button
                onClick={
                  handleDelete
                }
                disabled={
                  updatingAppointmentId !==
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