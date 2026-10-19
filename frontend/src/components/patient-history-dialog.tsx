"use client";

import {
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  CalendarDays,
  Clock3,
  Stethoscope,
} from "lucide-react";

import {
  getAppointments,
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
  Badge,
} from "@/components/ui/badge";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";


type PatientHistoryDialogProps = {
  open: boolean;

  onOpenChange: (
    open: boolean
  ) => void;

  token: string;

  patient: Patient | null;
};


function getPatientName(
  patient: Patient
) {
  return (
    [
      patient.first_name,
      patient.last_name,
    ]
      .filter(Boolean)
      .join(" ") ||
    patient.name ||
    `Paciente #${patient.id}`
  );
}


function getProfessionalName(
  professional:
    | Professional
    | undefined
) {
  if (!professional) {
    return "Profesional no disponible";
  }

  return (
    [
      professional.first_name,
      professional.last_name,
    ]
      .filter(Boolean)
      .join(" ") ||
    professional.name ||
    `Profesional #${professional.id}`
  );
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


export default function PatientHistoryDialog({
  open,
  onOpenChange,
  token,
  patient,
}: PatientHistoryDialogProps) {
  const [
    appointments,
    setAppointments,
  ] =
    useState<Appointment[]>([]);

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
    loading,
    setLoading,
  ] = useState(false);

  const [
    error,
    setError,
  ] = useState("");


  useEffect(() => {
    if (
      !open ||
      !patient ||
      !token
    ) {
      return;
    }

    async function loadHistory() {
      if (!patient) {
        return;
      }

      setLoading(true);
      setError("");

      try {
        const [
          appointmentsData,
          professionalsData,
          servicesData,
        ] =
          await Promise.all([
            getAppointments(
              token,
              {
                patientId:
                  patient.id,
                pageSize: 100,
              }
            ),

            getProfessionals(
              token
            ),

            getServices(
              token
            ),
          ]);

        setAppointments(
          appointmentsData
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
            : "No se pudo cargar el historial"
        );
      } finally {
        setLoading(false);
      }
    }

    loadHistory();
  }, [
    open,
    patient,
    token,
  ]);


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


  const sortedAppointments =
    useMemo(
      () =>
        [...appointments].sort(
          (a, b) =>
            new Date(
              b.start_at
            ).getTime() -
            new Date(
              a.start_at
            ).getTime()
        ),
      [appointments]
    );


  return (
    <Dialog
      open={open}
      onOpenChange={
        onOpenChange
      }
    >
      <DialogContent className="max-h-[85vh] overflow-y-auto border-zinc-200 bg-white text-zinc-950 sm:max-w-3xl">

        <DialogHeader>

          <DialogTitle>
            Historial de turnos
          </DialogTitle>

          <DialogDescription>
            {patient
              ? `Historial completo de ${getPatientName(
                  patient
                )}.`
              : "Historial del paciente."}
          </DialogDescription>

        </DialogHeader>


        {loading && (
          <div className="flex min-h-48 items-center justify-center text-sm text-zinc-500">
            Cargando historial...
          </div>
        )}


        {!loading &&
          error && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              {error}
            </div>
          )}


        {!loading &&
          !error &&
          sortedAppointments.length ===
            0 && (
            <div className="flex min-h-56 items-center justify-center">

              <div className="max-w-sm text-center">

                <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-xl bg-zinc-100">
                  <CalendarDays className="size-5 text-zinc-500" />
                </div>

                <p className="font-medium">
                  Sin turnos registrados
                </p>

                <p className="mt-2 text-sm leading-6 text-zinc-500">
                  Este paciente todavía no tiene turnos en su historial.
                </p>

              </div>

            </div>
          )}


        {!loading &&
          !error &&
          sortedAppointments.length >
            0 && (
            <div className="space-y-3">

              {sortedAppointments.map(
                (
                  appointment
                ) => {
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
                      className="rounded-xl border border-zinc-200 p-4"
                    >

                      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">

                        <div>

                          <div className="flex flex-wrap items-center gap-2">

                            <p className="font-medium text-zinc-950">
                              {service?.name ??
                                "Turno sin servicio"}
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


                          <div className="mt-3 flex items-center gap-2 text-sm text-zinc-500">

                            <Stethoscope className="size-4" />

                            {getProfessionalName(
                              professional
                            )}

                          </div>


                          {appointment.reason && (
                            <p className="mt-3 text-sm text-zinc-500">
                              Motivo:{" "}
                              {
                                appointment.reason
                              }
                            </p>
                          )}


                          {appointment.notes && (
                            <p className="mt-1 text-sm text-zinc-400">
                              Notas:{" "}
                              {
                                appointment.notes
                              }
                            </p>
                          )}

                        </div>


                        <div className="shrink-0 text-sm text-zinc-500">

                          <div className="flex items-center gap-2">
                            <CalendarDays className="size-4" />

                            {formatDate(
                              appointment.start_at
                            )}
                          </div>

                          <div className="mt-2 flex items-center gap-2">
                            <Clock3 className="size-4" />

                            {formatTime(
                              appointment.start_at
                            )}

                            {" – "}

                            {formatTime(
                              appointment.end_at
                            )}
                          </div>

                        </div>

                      </div>

                    </div>
                  );
                }
              )}

            </div>
          )}

      </DialogContent>
    </Dialog>
  );
}