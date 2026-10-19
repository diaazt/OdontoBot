"use client";

import {
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  CalendarDays,
  Check,
  Clock3,
  Search,
} from "lucide-react";

import {
  createAppointment,
  getAvailability,
} from "@/lib/api";

import type {
  AvailabilitySlot,
  Patient,
  Professional,
  Service,
} from "@/lib/api";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select";


type NewAppointmentDialogProps = {
  open: boolean;

  onOpenChange: (
    open: boolean
  ) => void;

  token: string;

  patients: Patient[];
  professionals: Professional[];
  services: Service[];

  defaultDate?: Date | null;

  onCreated: () => void;
};


function getPersonName(
  person: Patient | Professional
) {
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
    `Registro #${person.id}`
  );
}


function dateToInputValue(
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


function formatSlotTime(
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


export default function NewAppointmentDialog({
  open,
  onOpenChange,
  token,
  patients,
  professionals,
  services,
  defaultDate,
  onCreated,
}: NewAppointmentDialogProps) {
  const [
    patientId,
    setPatientId,
  ] = useState("");

  const [
    professionalId,
    setProfessionalId,
  ] = useState("");

  const [
    serviceId,
    setServiceId,
  ] = useState("none");

  const [
    date,
    setDate,
  ] = useState("");

  const [
    duration,
    setDuration,
  ] = useState("30");

  const [
    reason,
    setReason,
  ] = useState("");

  const [
    slots,
    setSlots,
  ] =
    useState<AvailabilitySlot[]>([]);

  const [
    selectedSlot,
    setSelectedSlot,
  ] =
    useState<AvailabilitySlot | null>(
      null
    );

  const [
    searching,
    setSearching,
  ] = useState(false);

  const [
    saving,
    setSaving,
  ] = useState(false);

  const [
    availabilitySearched,
    setAvailabilitySearched,
  ] = useState(false);

  const [
    error,
    setError,
  ] = useState("");


  const selectedPatient =
    useMemo(
      () =>
        patients.find(
          (patient) =>
            String(patient.id) ===
            patientId
        ),
      [
        patients,
        patientId,
      ]
    );


  const selectedProfessional =
    useMemo(
      () =>
        professionals.find(
          (professional) =>
            String(
              professional.id
            ) === professionalId
        ),
      [
        professionals,
        professionalId,
      ]
    );


  const selectedService =
    useMemo(
      () =>
        services.find(
          (service) =>
            String(service.id) ===
            serviceId
        ),
      [
        services,
        serviceId,
      ]
    );


  useEffect(() => {
    if (!open) {
      return;
    }

    if (defaultDate) {
      setDate(
        dateToInputValue(
          defaultDate
        )
      );
    }
  }, [
    open,
    defaultDate,
  ]);


  function resetAvailability() {
    setSlots([]);
    setSelectedSlot(null);
    setAvailabilitySearched(false);
    setError("");
  }


  function handleServiceChange(
    value: string | null
  ) {
    const nextServiceId =
      value ?? "none";

    setServiceId(
      nextServiceId
    );

    if (
      nextServiceId ===
      "none"
    ) {
      setDuration("30");

      resetAvailability();

      return;
    }

    const service =
      services.find(
        (item) =>
          String(item.id) ===
          nextServiceId
      );

    if (
      service?.estimated_duration_minutes
    ) {
      setDuration(
        String(
          service.estimated_duration_minutes
        )
      );
    } else {
      setDuration("30");
    }

    resetAvailability();
  }


  async function handleSearchAvailability() {
    if (
      !professionalId ||
      !date ||
      !duration
    ) {
      setError(
        "Elegí profesional, fecha y duración."
      );

      return;
    }

    setSearching(true);
    setError("");
    setSelectedSlot(null);
    setAvailabilitySearched(
      true
    );

    try {
      const availability =
        await getAvailability(
          token,
          {
            professionalId:
              Number(
                professionalId
              ),

            date,

            durationMinutes:
              Number(
                duration
              ),

            slotStepMinutes: 30,
          }
        );

      setSlots(
        availability.slots
      );
    } catch (error) {
      setSlots([]);

      setError(
        error instanceof Error
          ? error.message
          : "No se pudo consultar la disponibilidad"
      );
    } finally {
      setSearching(false);
    }
  }


  async function handleCreate() {
    if (
      !patientId ||
      !professionalId ||
      !selectedSlot
    ) {
      setError(
        "Seleccioná paciente, profesional y horario."
      );

      return;
    }

    setSaving(true);
    setError("");

    try {
      await createAppointment(
        token,
        {
          patient_id:
            Number(
              patientId
            ),

          professional_id:
            Number(
              professionalId
            ),

          service_id:
            serviceId ===
            "none"
              ? null
              : Number(
                  serviceId
                ),

          start_at:
            selectedSlot.start_at,

          end_at:
            selectedSlot.end_at,

          status:
            "scheduled",

          reason:
            reason.trim() ||
            null,

          notes: null,
        }
      );


      setPatientId("");
      setProfessionalId("");
      setServiceId("none");
      setDuration("30");
      setReason("");
      setSlots([]);
      setSelectedSlot(null);

      setAvailabilitySearched(
        false
      );

      setError("");

      onOpenChange(false);

      onCreated();
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "No se pudo crear el turno"
      );
    } finally {
      setSaving(false);
    }
  }


  return (
    <Dialog
      open={open}
      onOpenChange={
        onOpenChange
      }
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto border-zinc-200 bg-white text-zinc-950 shadow-xl sm:max-w-2xl">

        <DialogHeader>

          <DialogTitle>
            Nuevo turno
          </DialogTitle>

          <DialogDescription className="text-zinc-500">
            Seleccioná los datos del turno y consultá la disponibilidad real del profesional.
          </DialogDescription>

        </DialogHeader>


        <div className="grid gap-5 py-4">

          {/* PATIENT */}
          <div className="space-y-2">

            <Label>
              Paciente
            </Label>

            <Select
              value={
                patientId
              }
              onValueChange={(
                value
              ) => {
                setPatientId(
                  value ?? ""
                );
              }}
            >
              <SelectTrigger className="w-full border-zinc-200 bg-white text-zinc-950">

                <span
                  className={
                    selectedPatient
                      ? "truncate"
                      : "truncate text-zinc-400"
                  }
                >
                  {selectedPatient
                    ? getPersonName(
                        selectedPatient
                      )
                    : "Seleccionar paciente"}
                </span>

              </SelectTrigger>


              <SelectContent
                alignItemWithTrigger={
                  false
                }
                sideOffset={6}
              >
                {patients.map(
                  (patient) => (
                    <SelectItem
                      key={
                        patient.id
                      }
                      value={String(
                        patient.id
                      )}
                    >
                      {getPersonName(
                        patient
                      )}
                    </SelectItem>
                  )
                )}
              </SelectContent>

            </Select>

          </div>


          {/* SERVICE */}
          <div className="space-y-2">

            <Label>
              Servicio
            </Label>

            <Select
              value={
                serviceId
              }
              onValueChange={
                handleServiceChange
              }
            >
              <SelectTrigger className="w-full border-zinc-200 bg-white text-zinc-950">

                <span className="truncate">

                  {serviceId ===
                  "none"
                    ? "Sin servicio específico"
                    : selectedService
                      ? `${selectedService.name}${
                          selectedService.estimated_duration_minutes
                            ? ` · ${selectedService.estimated_duration_minutes} min`
                            : ""
                        }`
                      : "Seleccionar servicio"}

                </span>

              </SelectTrigger>


              <SelectContent
                alignItemWithTrigger={
                  false
                }
                sideOffset={6}
              >

                <SelectItem value="none">
                  Sin servicio específico
                </SelectItem>


                {services.map(
                  (service) => (
                    <SelectItem
                      key={
                        service.id
                      }
                      value={String(
                        service.id
                      )}
                    >
                      {service.name}

                      {service.estimated_duration_minutes
                        ? ` · ${service.estimated_duration_minutes} min`
                        : ""}
                    </SelectItem>
                  )
                )}

              </SelectContent>

            </Select>


            {selectedService?.estimated_duration_minutes && (
              <p className="text-xs text-zinc-500">
                La duración se toma automáticamente de la configuración del servicio.
              </p>
            )}

          </div>


          {/* PROFESSIONAL */}
          <div className="space-y-2">

            <Label>
              Profesional
            </Label>

            <Select
              value={
                professionalId
              }
              onValueChange={(
                value
              ) => {
                setProfessionalId(
                  value ?? ""
                );

                resetAvailability();
              }}
            >
              <SelectTrigger className="w-full border-zinc-200 bg-white text-zinc-950">

                <span
                  className={
                    selectedProfessional
                      ? "truncate"
                      : "truncate text-zinc-400"
                  }
                >
                  {selectedProfessional
                    ? getPersonName(
                        selectedProfessional
                      )
                    : "Seleccionar profesional"}
                </span>

              </SelectTrigger>


              <SelectContent
                alignItemWithTrigger={
                  false
                }
                sideOffset={6}
              >
                {professionals.map(
                  (
                    professional
                  ) => (
                    <SelectItem
                      key={
                        professional.id
                      }
                      value={String(
                        professional.id
                      )}
                    >
                      {getPersonName(
                        professional
                      )}
                    </SelectItem>
                  )
                )}
              </SelectContent>

            </Select>

          </div>


          {/* DATE + DURATION */}
          <div className="grid gap-4 sm:grid-cols-2">

            <div className="space-y-2">

              <Label htmlFor="appointment-date">
                Fecha
              </Label>

              <Input
                id="appointment-date"
                type="date"
                value={date}
                onChange={(
                  event
                ) => {
                  setDate(
                    event.target.value
                  );

                  resetAvailability();
                }}
                className="w-full border-zinc-200 bg-white text-zinc-950"
              />

            </div>


            <div className="space-y-2">

              <Label>
                Duración
              </Label>


              {selectedService?.estimated_duration_minutes ? (
                <>
                  <div className="flex h-9 w-full items-center rounded-md border border-zinc-200 bg-zinc-50 px-3 text-sm font-medium text-zinc-950">

                    <Clock3 className="mr-2 size-4 text-zinc-400" />

                    {
                      selectedService.estimated_duration_minutes
                    }{" "}
                    minutos

                  </div>

                  <p className="text-xs text-zinc-500">
                    Definida por{" "}
                    <span className="font-medium text-zinc-700">
                      {selectedService.name}
                    </span>
                    .
                  </p>
                </>
              ) : (
                <Select
                  value={
                    duration
                  }
                  onValueChange={(
                    value
                  ) => {
                    setDuration(
                      value ?? "30"
                    );

                    resetAvailability();
                  }}
                >
                  <SelectTrigger className="w-full border-zinc-200 bg-white text-zinc-950">

                    <span>
                      {duration} minutos
                    </span>

                  </SelectTrigger>


                  <SelectContent
                    alignItemWithTrigger={
                      false
                    }
                    sideOffset={6}
                  >

                    <SelectItem value="30">
                      30 minutos
                    </SelectItem>

                    <SelectItem value="45">
                      45 minutos
                    </SelectItem>

                    <SelectItem value="60">
                      60 minutos
                    </SelectItem>

                    <SelectItem value="90">
                      90 minutos
                    </SelectItem>

                    <SelectItem value="120">
                      120 minutos
                    </SelectItem>

                  </SelectContent>

                </Select>
              )}

            </div>

          </div>


          {/* REASON */}
          <div className="space-y-2">

            <Label htmlFor="reason">
              Motivo
            </Label>

            <Input
              id="reason"
              placeholder="Ej: control, dolor, limpieza..."
              value={reason}
              onChange={(
                event
              ) =>
                setReason(
                  event.target.value
                )
              }
              className="w-full border-zinc-200 bg-white text-zinc-950"
            />

          </div>


          {/* SEARCH */}
          <Button
            type="button"
            variant="outline"
            disabled={
              searching ||
              !professionalId ||
              !date
            }
            onClick={
              handleSearchAvailability
            }
            className="w-full border-zinc-200 bg-white text-zinc-950 hover:bg-zinc-100 hover:text-zinc-950"
          >
            <Search className="mr-2 size-4" />

            {searching
              ? "Buscando..."
              : "Buscar horarios disponibles"}
          </Button>


          {/* AVAILABLE SLOTS */}
          {slots.length > 0 && (
            <div className="space-y-3">

              <div className="flex items-center gap-2">

                <Clock3 className="size-4 text-zinc-500" />

                <p className="text-sm font-medium">
                  Horarios disponibles
                </p>

              </div>


              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">

                {slots.map(
                  (slot) => {
                    const selected =
                      selectedSlot
                        ?.start_at ===
                      slot.start_at;

                    return (
                      <button
                        key={
                          slot.start_at
                        }
                        type="button"
                        onClick={() =>
                          setSelectedSlot(
                            slot
                          )
                        }
                        className={
                          selected
                            ? "flex items-center justify-between rounded-lg border border-zinc-950 bg-zinc-950 px-4 py-3 text-sm text-white"
                            : "flex items-center justify-between rounded-lg border border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-700 transition hover:border-zinc-400 hover:bg-zinc-50"
                        }
                      >
                        <span>
                          {formatSlotTime(
                            slot.start_at
                          )}
                        </span>

                        {selected && (
                          <Check className="size-4" />
                        )}
                      </button>
                    );
                  }
                )}

              </div>

            </div>
          )}


          {/* BEFORE SEARCH */}
          {!searching &&
            !availabilitySearched &&
            professionalId &&
            date && (
              <div className="rounded-xl border border-dashed border-zinc-200 p-5 text-center">

                <CalendarDays className="mx-auto mb-2 size-5 text-zinc-400" />

                <p className="text-sm text-zinc-500">
                  Buscá disponibilidad para ver los horarios posibles.
                </p>

              </div>
            )}


          {/* NO AVAILABILITY */}
          {!searching &&
            availabilitySearched &&
            slots.length === 0 &&
            !error && (
              <div className="rounded-xl border border-dashed border-zinc-200 p-5 text-center">

                <CalendarDays className="mx-auto mb-2 size-5 text-zinc-400" />

                <p className="text-sm font-medium text-zinc-700">
                  No hay horarios disponibles
                </p>

                <p className="mt-1 text-sm text-zinc-500">
                  Probá con otra fecha, duración o profesional.
                </p>

              </div>
            )}


          {/* ERROR */}
          {error && (
            <p className="text-sm text-red-600">
              {error}
            </p>
          )}

        </div>


        <DialogFooter>

          <Button
            type="button"
            variant="outline"
            onClick={() =>
              onOpenChange(
                false
              )
            }
            className="border-zinc-200 bg-white text-zinc-950 hover:bg-zinc-100 hover:text-zinc-950"
          >
            Cancelar
          </Button>


          <Button
            type="button"
            disabled={
              saving ||
              !selectedSlot ||
              !patientId
            }
            onClick={
              handleCreate
            }
            className="bg-zinc-950 text-white hover:bg-zinc-800"
          >
            {saving
              ? "Creando..."
              : "Confirmar turno"}
          </Button>

        </DialogFooter>

      </DialogContent>
    </Dialog>
  );
}