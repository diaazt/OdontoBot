"use client";

import Link from "next/link";

import {
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  ArrowRight,
  Bot,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Stethoscope,
  Users,
  Wrench,
} from "lucide-react";

import AppShell from "@/components/app-shell";

import {
  getAppointments,
  getDayAppointments,
  getPatients,
  getProfessionals,
  getServices,
} from "@/lib/api";

import type {
  Appointment,
  Patient,
  Professional,
  Service,
} from "@/lib/api";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import { Badge } from "@/components/ui/badge";


function getDateKey(
  date: Date
) {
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


function formatAppointmentDate(
  value: string
) {
  return new Intl.DateTimeFormat(
    "es-AR",
    {
      weekday: "short",
      day: "2-digit",
      month: "short",
    }
  ).format(
    new Date(value)
  );
}


function formatAppointmentTime(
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


function formatLongDate(
  value: Date
) {
  return new Intl.DateTimeFormat(
    "es-AR",
    {
      weekday: "long",
      day: "numeric",
      month: "long",
    }
  ).format(value);
}


function getGreeting(
  date: Date | null
) {
  if (!date) {
    return "Bienvenido";
  }

  const hour =
    date.getHours();

  if (hour < 12) {
    return "Buenos días";
  }

  if (hour < 20) {
    return "Buenas tardes";
  }

  return "Buenas noches";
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
  switch (status) {
    case "confirmed":
      return "border-blue-200 bg-blue-50 text-blue-700";

    case "completed":
      return "border-emerald-200 bg-emerald-50 text-emerald-700";

    case "cancelled":
      return "border-red-200 bg-red-50 text-red-700";

    case "no_show":
      return "border-amber-200 bg-amber-50 text-amber-700";

    default:
      return "border-zinc-200 bg-zinc-50 text-zinc-700";
  }
}


export default function DashboardPage() {
  const [futureRows, setFutureRows] = useState<Appointment[]>([]);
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

  const [
    now,
    setNow,
  ] =
    useState<Date | null>(
      null
    );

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


  useEffect(() => {
    async function loadDashboard() {
      const currentDate =
        new Date();

      setNow(
        currentDate
      );

      setLoading(true);
      setError("");

      const token =
        sessionStorage.getItem(
          "odontobot_access_token"
        );

      if (!token) {
        setLoading(false);
        return;
      }

      try {
        const [
          appointmentsData, scheduledUpcoming, confirmedUpcoming,
          patientsData,
          professionalsData,
          servicesData,
        ] =
          await Promise.all([
            getDayAppointments(token, currentDate),
            getAppointments(token, { status: "scheduled", startFrom: currentDate.toISOString(), pageSize: 6 }),
            getAppointments(token, { status: "confirmed", startFrom: currentDate.toISOString(), pageSize: 6 }),
            getPatients(
              token,
              {
                pageSize: 100,
              }
            ),

            getProfessionals(
              token,
              {
                pageSize: 100,
              }
            ),

            getServices(
              token,
              {
                pageSize: 100,
              }
            ),
          ]);

        setFutureRows([...scheduledUpcoming, ...confirmedUpcoming]);
        setAppointments(
          appointmentsData
        );

        setPatients(
          patientsData
        );

        setProfessionals(
          professionalsData
        );

        setServices(
          servicesData
        );
      } catch (error) {
        setError(
          error instanceof Error
            ? error.message
            : "No se pudo cargar el dashboard"
        );
      } finally {
        setLoading(false);
      }
    }

    loadDashboard();
  }, []);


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
            (
              professional
            ) => [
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


  const activePatients =
    useMemo(
      () =>
        patients.filter(
          (patient) =>
            patient.active !==
              false &&
            !patient.deleted_at
        ),
      [patients]
    );


  const activeProfessionals =
    useMemo(
      () =>
        professionals.filter(
          (professional) =>
            professional.active !==
              false &&
            !professional.deleted_at
        ),
      [professionals]
    );


  const activeServices =
    useMemo(
      () =>
        services.filter(
          (service) =>
            service.active !==
              false &&
            !service.deleted_at
        ),
      [services]
    );


  const appointmentsToday =
    useMemo(() => {
      if (!now) {
        return [];
      }

      const todayKey =
        getDateKey(now);

      return appointments
        .filter(
          (appointment) => {
            const appointmentDate =
              new Date(
                appointment.start_at
              );

            return (
              getDateKey(
                appointmentDate
              ) ===
                todayKey &&
              appointment.status !==
                "cancelled"
            );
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
      now,
    ]);


  const scheduledToday =
    useMemo(
      () =>
        appointmentsToday.filter(
          (appointment) =>
            appointment.status ===
            "scheduled"
        ).length,
      [
        appointmentsToday,
      ]
    );


  const confirmedToday =
    useMemo(
      () =>
        appointmentsToday.filter(
          (appointment) =>
            appointment.status ===
            "confirmed"
        ).length,
      [
        appointmentsToday,
      ]
    );


  const completedToday =
    useMemo(
      () =>
        appointmentsToday.filter(
          (appointment) =>
            appointment.status ===
            "completed"
        ).length,
      [
        appointmentsToday,
      ]
    );


  const noShowToday =
    useMemo(
      () =>
        appointmentsToday.filter(
          (appointment) =>
            appointment.status ===
            "no_show"
        ).length,
      [
        appointmentsToday,
      ]
    );


  const upcomingAppointments =
    useMemo(() => {
      if (!now) {
        return [];
      }

      return futureRows
        .filter(
          (appointment) =>
            new Date(
              appointment.start_at
            ).getTime() >=
              now.getTime() &&
            appointment.status !==
              "cancelled" &&
            appointment.status !==
              "completed" &&
            appointment.status !==
              "no_show"
        )
        .sort(
          (a, b) =>
            new Date(
              a.start_at
            ).getTime() -
            new Date(
              b.start_at
            ).getTime()
        )
        .slice(0, 6);
    }, [
      futureRows,
      now,
    ]);


  return (
    <AppShell>
      <div className="p-6 lg:p-10">

        {/* HEADER */}
        <div className="mb-8">

          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">

            <div>

              <Badge
                variant="outline"
                className="mb-4 border-zinc-200 bg-white text-zinc-700"
              >
                Operación de hoy
              </Badge>


              <h1 className="text-3xl font-semibold tracking-tight text-zinc-950">
                {getGreeting(
                  now
                )}
              </h1>


              <p className="mt-2 max-w-2xl text-zinc-500">
                Supervisá la actividad de la clínica desde un solo lugar.
              </p>

            </div>


            {now && (
              <div className="flex items-center gap-2 text-sm text-zinc-500">

                <CalendarDays className="size-4" />

                <span className="capitalize">
                  {formatLongDate(
                    now
                  )}
                </span>

              </div>
            )}

          </div>

        </div>


        {/* ERROR */}
        {error && (
          <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}


        {/* MAIN METRICS */}
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">

          <Card className="border-zinc-200 bg-white shadow-sm">

            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">

              <CardTitle className="text-sm font-medium text-zinc-500">
                Turnos de hoy
              </CardTitle>

              <CalendarDays className="size-4 text-zinc-400" />

            </CardHeader>


            <CardContent>

              <p className="text-3xl font-semibold text-zinc-950">
                {loading
                  ? "—"
                  : appointmentsToday.length}
              </p>

              <p className="mt-2 text-xs text-zinc-400">
                No incluye cancelados
              </p>

            </CardContent>

          </Card>


          <Card className="border-zinc-200 bg-white shadow-sm">

            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">

              <CardTitle className="text-sm font-medium text-zinc-500">
                Pacientes activos
              </CardTitle>

              <Users className="size-4 text-zinc-400" />

            </CardHeader>


            <CardContent>

              <p className="text-3xl font-semibold text-zinc-950">
                {loading
                  ? "—"
                  : activePatients.length}
              </p>

              <p className="mt-2 text-xs text-zinc-400">
                Registrados en la clínica
              </p>

            </CardContent>

          </Card>


          <Card className="border-zinc-200 bg-white shadow-sm">

            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">

              <CardTitle className="text-sm font-medium text-zinc-500">
                Profesionales activos
              </CardTitle>

              <Stethoscope className="size-4 text-zinc-400" />

            </CardHeader>


            <CardContent>

              <p className="text-3xl font-semibold text-zinc-950">
                {loading
                  ? "—"
                  : activeProfessionals.length}
              </p>

              <p className="mt-2 text-xs text-zinc-400">
                Disponibles para operar
              </p>

            </CardContent>

          </Card>


          <Card className="border-zinc-200 bg-white shadow-sm">

            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">

              <CardTitle className="text-sm font-medium text-zinc-500">
                Servicios activos
              </CardTitle>

              <Wrench className="size-4 text-zinc-400" />

            </CardHeader>


            <CardContent>

              <p className="text-3xl font-semibold text-zinc-950">
                {loading
                  ? "—"
                  : activeServices.length}
              </p>

              <p className="mt-2 text-xs text-zinc-400">
                Tratamientos configurados
              </p>

            </CardContent>

          </Card>

        </div>


        {/* MAIN CONTENT */}
        <div className="mt-6 grid gap-6 xl:grid-cols-[1.7fr_1fr]">

          {/* UPCOMING APPOINTMENTS */}
          <Card className="border-zinc-200 bg-white shadow-sm">

            <CardHeader className="flex flex-row items-center justify-between">

              <div>

                <CardTitle>
                  Próximos turnos
                </CardTitle>

                <p className="mt-1 text-sm text-zinc-500">
                  Próxima actividad programada
                </p>

              </div>


              <Link
                href="/agenda"
                className="flex items-center gap-1 text-sm font-medium text-zinc-600 transition hover:text-zinc-950"
              >
                Ver agenda

                <ArrowRight className="size-4" />
              </Link>

            </CardHeader>


            <CardContent>

              {loading && (
                <div className="flex min-h-72 items-center justify-center">

                  <p className="text-sm text-zinc-500">
                    Cargando turnos...
                  </p>

                </div>
              )}


              {!loading &&
                upcomingAppointments.length ===
                  0 && (
                  <div className="flex min-h-72 items-center justify-center rounded-xl border border-dashed border-zinc-200">

                    <div className="text-center">

                      <CalendarDays className="mx-auto mb-3 size-6 text-zinc-400" />

                      <p className="font-medium">
                        No hay próximos turnos
                      </p>

                      <p className="mt-1 text-sm text-zinc-500">
                        Los próximos turnos aparecerán acá.
                      </p>

                    </div>

                  </div>
                )}


              {!loading &&
                upcomingAppointments.length >
                  0 && (
                  <div className="divide-y divide-zinc-100">

                    {upcomingAppointments.map(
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

                        return (
                          <div
                            key={
                              appointment.id
                            }
                            className="flex items-center gap-4 py-4 first:pt-0 last:pb-0"
                          >

                            <div className="w-20 shrink-0">

                              <p className="text-xs font-medium capitalize text-zinc-400">
                                {formatAppointmentDate(
                                  appointment.start_at
                                )}
                              </p>

                              <p className="mt-1 font-semibold text-zinc-950">
                                {formatAppointmentTime(
                                  appointment.start_at
                                )}
                              </p>

                            </div>


                            <div className="min-w-0 flex-1">

                              <div className="flex flex-wrap items-center gap-2">

                                <p className="truncate font-medium text-zinc-950">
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

                              </div>


                              <p className="mt-1 text-sm text-zinc-500">
                                {service
                                  ? service.name
                                  : appointment.reason ||
                                    "Turno"}
                              </p>


                              <div className="mt-1 flex items-center gap-1.5 text-xs text-zinc-400">

                                <Stethoscope className="size-3.5" />

                                {getPersonName(
                                  professional,
                                  `Profesional #${appointment.professional_id}`
                                )}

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


          {/* TODAY STATUS */}
          <Card className="border-zinc-200 bg-white shadow-sm">

            <CardHeader>

              <CardTitle>
                Estado de hoy
              </CardTitle>

              <p className="text-sm text-zinc-500">
                Distribución de los turnos del día
              </p>

            </CardHeader>


            <CardContent className="space-y-3">

              <Link href="/agenda?estado=scheduled" className="hover:bg-zinc-50 flex items-center justify-between rounded-xl border border-zinc-200 p-4">

                <div className="flex items-center gap-3">

                  <div className="flex size-9 items-center justify-center rounded-lg bg-zinc-100">

                    <Clock3 className="size-4 text-zinc-500" />

                  </div>

                  <div>

                    <p className="text-sm font-medium">
                      Agendados
                    </p>

                    <p className="text-xs text-zinc-400">
                      Pendientes de confirmación
                    </p>

                  </div>

                </div>

                <span className="text-xl font-semibold">
                  {loading
                    ? "—"
                    : scheduledToday}
                </span>

              </Link>


              <div className="flex items-center justify-between rounded-xl border border-blue-200 bg-blue-50/40 p-4">

                <div className="flex items-center gap-3">

                  <div className="flex size-9 items-center justify-center rounded-lg bg-blue-100">

                    <CheckCircle2 className="size-4 text-blue-700" />

                  </div>

                  <div>

                    <p className="text-sm font-medium">
                      Confirmados
                    </p>

                    <p className="text-xs text-zinc-500">
                      Esperados para hoy
                    </p>

                  </div>

                </div>

                <span className="text-xl font-semibold">
                  {loading
                    ? "—"
                    : confirmedToday}
                </span>

              </div>


              <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">

                <div className="flex items-center gap-3">

                  <div className="flex size-9 items-center justify-center rounded-lg bg-emerald-100">

                    <CheckCircle2 className="size-4 text-emerald-700" />

                  </div>

                  <div>

                    <p className="text-sm font-medium">
                      Completados
                    </p>

                    <p className="text-xs text-zinc-500">
                      Atención finalizada
                    </p>

                  </div>

                </div>

                <span className="text-xl font-semibold">
                  {loading
                    ? "—"
                    : completedToday}
                </span>

              </div>


              <div className="flex items-center justify-between rounded-xl border border-zinc-200 p-4">

                <div>

                  <p className="text-sm font-medium">
                    No asistieron
                  </p>

                  <p className="text-xs text-zinc-400">
                    Marcados como no show
                  </p>

                </div>

                <span className="text-xl font-semibold">
                  {loading
                    ? "—"
                    : noShowToday}
                </span>

              </div>

            </CardContent>

          </Card>

        </div>


        {/* QUICK ACCESS */}
        <div className="mt-6">

          <div className="mb-4">

            <h2 className="text-lg font-semibold text-zinc-950">
              Accesos rápidos
            </h2>

            <p className="mt-1 text-sm text-zinc-500">
              Operaciones frecuentes de la clínica
            </p>

          </div>


          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">

            <Link href="/agenda">

              <Card className="h-full border-zinc-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">

                <CardContent className="p-5">

                  <div className="flex size-10 items-center justify-center rounded-xl bg-zinc-100">

                    <CalendarDays className="size-5 text-zinc-700" />

                  </div>

                  <p className="mt-4 font-medium text-zinc-950">
                    Agenda
                  </p>

                  <p className="mt-1 text-sm text-zinc-500">
                    Crear y administrar turnos.
                  </p>

                </CardContent>

              </Card>

            </Link>


            <Link href="/patients">

              <Card className="h-full border-zinc-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">

                <CardContent className="p-5">

                  <div className="flex size-10 items-center justify-center rounded-xl bg-zinc-100">

                    <Users className="size-5 text-zinc-700" />

                  </div>

                  <p className="mt-4 font-medium text-zinc-950">
                    Pacientes
                  </p>

                  <p className="mt-1 text-sm text-zinc-500">
                    Datos e historial de atención.
                  </p>

                </CardContent>

              </Card>

            </Link>


            <Link href="/professionals">

              <Card className="h-full border-zinc-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">

                <CardContent className="p-5">

                  <div className="flex size-10 items-center justify-center rounded-xl bg-zinc-100">

                    <Stethoscope className="size-5 text-zinc-700" />

                  </div>

                  <p className="mt-4 font-medium text-zinc-950">
                    Profesionales
                  </p>

                  <p className="mt-1 text-sm text-zinc-500">
                    Horarios y ausencias.
                  </p>

                </CardContent>

              </Card>

            </Link>


            <Link href="/services">

              <Card className="h-full border-zinc-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">

                <CardContent className="p-5">

                  <div className="flex size-10 items-center justify-center rounded-xl bg-zinc-100">

                    <Wrench className="size-5 text-zinc-700" />

                  </div>

                  <p className="mt-4 font-medium text-zinc-950">
                    Servicios
                  </p>

                  <p className="mt-1 text-sm text-zinc-500">
                    Duraciones, precios y tratamientos.
                  </p>

                </CardContent>

              </Card>

            </Link>

          </div>

        </div>


        {/* AI FUTURE LAYER */}
        <Card className="mt-6 overflow-hidden border-zinc-800 bg-zinc-950 text-white shadow-sm">

          <CardContent className="p-6 lg:p-8">

            <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">

              <div className="max-w-2xl">

                <div className="mb-4 flex items-center gap-2">

                  <div className="flex size-9 items-center justify-center rounded-lg bg-white/10">

                    <Bot className="size-5" />

                  </div>

                  <Badge className="border-white/10 bg-white/10 text-zinc-200">
                    Próxima capa
                  </Badge>

                </div>


                <h2 className="text-xl font-semibold">
                  AI Reception
                </h2>

                <p className="mt-2 text-sm leading-6 text-zinc-400">
                  La misma información que hoy usa el panel —pacientes, servicios, duración, profesionales y disponibilidad— será la base para que OdontoBot pueda resolver turnos automáticamente por chat.
                </p>

              </div>


              <div className="grid gap-2 text-sm sm:grid-cols-3 lg:w-[460px]">

                <div className="rounded-xl border border-white/10 bg-white/5 p-4">

                  <p className="text-xs uppercase tracking-wide text-zinc-500">
                    Auto
                  </p>

                  <p className="mt-2 text-zinc-300">
                    Reservar cuando hay información suficiente.
                  </p>

                </div>


                <div className="rounded-xl border border-white/10 bg-white/5 p-4">

                  <p className="text-xs uppercase tracking-wide text-zinc-500">
                    Ask
                  </p>

                  <p className="mt-2 text-zinc-300">
                    Preguntar cuando falta un dato.
                  </p>

                </div>


                <div className="rounded-xl border border-white/10 bg-white/5 p-4">

                  <p className="text-xs uppercase tracking-wide text-zinc-500">
                    Escalate
                  </p>

                  <p className="mt-2 text-zinc-300">
                    Derivar decisiones clínicas.
                  </p>

                </div>

              </div>

            </div>

          </CardContent>

        </Card>

      </div>
    </AppShell>
  );
}