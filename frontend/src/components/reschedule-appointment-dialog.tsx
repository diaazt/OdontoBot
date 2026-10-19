"use client";

import {
  useEffect,
  useState,
} from "react";

import {
  CalendarDays,
  Check,
  Clock3,
  Search,
} from "lucide-react";

import {
  getAvailability,
  updateAppointment,
} from "@/lib/api";

import type {
  Appointment,
  AvailabilitySlot,
  Professional,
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


type RescheduleAppointmentDialogProps = {
  open: boolean;

  onOpenChange: (
    open: boolean
  ) => void;

  token: string;

  appointment: Appointment | null;

  professional?: Professional;

  onUpdated: (
    appointment: Appointment
  ) => void;
};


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


function getProfessionalName(
  professional:
    | Professional
    | undefined,
  fallback: string
) {
  if (!professional) {
    return fallback;
  }

  if (professional.name) {
    return professional.name;
  }

  const fullName = [
    professional.first_name,
    professional.last_name,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    fullName ||
    fallback
  );
}


function getDurationMinutes(
  appointment: Appointment
) {
  const start =
    new Date(
      appointment.start_at
    ).getTime();

  const end =
    new Date(
      appointment.end_at
    ).getTime();

  return Math.round(
    (end - start) /
      60000
  );
}


export default function RescheduleAppointmentDialog({
  open,
  onOpenChange,
  token,
  appointment,
  professional,
  onUpdated,
}: RescheduleAppointmentDialogProps) {
  const [
    date,
    setDate,
  ] = useState("");

  const [
    slots,
    setSlots,
  ] =
    useState<
      AvailabilitySlot[]
    >([]);

  const [
    selectedSlot,
    setSelectedSlot,
  ] =
    useState<
      AvailabilitySlot | null
    >(null);

  const [
    searching,
    setSearching,
  ] =
    useState(false);

  const [
    saving,
    setSaving,
  ] =
    useState(false);

  const [
    searched,
    setSearched,
  ] =
    useState(false);

  const [
    error,
    setError,
  ] =
    useState("");


  const durationMinutes =
    appointment
      ? getDurationMinutes(
          appointment
        )
      : 0;


  useEffect(() => {
    if (
      !open ||
      !appointment
    ) {
      return;
    }

    setDate(
      dateToInputValue(
        new Date(
          appointment.start_at
        )
      )
    );

    setSlots([]);
    setSelectedSlot(null);
    setSearched(false);
    setError("");
  }, [
    open,
    appointment,
  ]);


  function resetAvailability() {
    setSlots([]);
    setSelectedSlot(null);
    setSearched(false);
    setError("");
  }


  async function handleSearch() {
    if (
      !appointment ||
      !date
    ) {
      return;
    }

    setSearching(true);
    setSelectedSlot(null);
    setSearched(true);
    setError("");

    try {
      const availability =
        await getAvailability(
          token,
          {
            professionalId:
              appointment.professional_id,

            date,

            durationMinutes,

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


  async function handleConfirm() {
    if (
      !appointment ||
      !selectedSlot
    ) {
      return;
    }

    setSaving(true);
    setError("");

    try {
      const updated =
        await updateAppointment(
          token,
          appointment.id,
          {
            start_at:
              selectedSlot.start_at,

            end_at:
              selectedSlot.end_at,

            status:
              "scheduled",
          }
        );

      onUpdated(
        updated
      );

      onOpenChange(
        false
      );
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "No se pudo reprogramar el turno"
      );
    } finally {
      setSaving(false);
    }
  }


  if (!appointment) {
    return null;
  }


  return (
    <Dialog
      open={open}
      onOpenChange={
        onOpenChange
      }
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto border-zinc-200 bg-white text-zinc-950 shadow-xl sm:max-w-xl">

        <DialogHeader>

          <DialogTitle>
            Reprogramar turno
          </DialogTitle>

          <DialogDescription className="text-zinc-500">
            Elegí una nueva fecha
            y seleccioná uno de los
            horarios realmente
            disponibles.
          </DialogDescription>

        </DialogHeader>


        <div className="grid gap-5 py-4">

          {/* CURRENT INFO */}
          <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4">

            <p className="text-xs font-medium uppercase tracking-wide text-zinc-400">
              Turno actual
            </p>

            <p className="mt-2 font-medium text-zinc-950">
              {getProfessionalName(
                professional,
                `Profesional #${appointment.professional_id}`
              )}
            </p>

            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-zinc-500">

              <span>
                {new Intl.DateTimeFormat(
                  "es-AR",
                  {
                    day: "2-digit",
                    month: "2-digit",
                    year: "numeric",
                  }
                ).format(
                  new Date(
                    appointment.start_at
                  )
                )}
              </span>

              <span>
                {formatSlotTime(
                  appointment.start_at
                )}
                {" — "}
                {formatSlotTime(
                  appointment.end_at
                )}
              </span>

              <span>
                {durationMinutes} min
              </span>

            </div>

          </div>


          {/* DATE */}
          <div className="space-y-2">

            <Label htmlFor="reschedule-date">
              Nueva fecha
            </Label>

            <Input
              id="reschedule-date"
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


          {/* SEARCH */}
          <Button
            type="button"
            variant="outline"
            disabled={
              searching ||
              !date
            }
            onClick={
              handleSearch
            }
            className="w-full border-zinc-200 bg-white text-zinc-950 hover:bg-zinc-100 hover:text-zinc-950"
          >
            <Search className="mr-2 size-4" />

            {searching
              ? "Buscando..."
              : "Buscar nuevos horarios"}
          </Button>


          {/* BEFORE SEARCH */}
          {!searched &&
            !searching && (
              <div className="rounded-xl border border-dashed border-zinc-200 p-5 text-center">

                <CalendarDays className="mx-auto mb-2 size-5 text-zinc-400" />

                <p className="text-sm text-zinc-500">
                  Consultá disponibilidad
                  para elegir el nuevo
                  horario.
                </p>

              </div>
            )}


          {/* SLOTS */}
          {slots.length >
            0 && (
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


          {/* NO SLOTS */}
          {searched &&
            !searching &&
            slots.length ===
              0 &&
            !error && (
              <div className="rounded-xl border border-dashed border-zinc-200 p-5 text-center">

                <CalendarDays className="mx-auto mb-2 size-5 text-zinc-400" />

                <p className="text-sm font-medium text-zinc-700">
                  No hay horarios disponibles
                </p>

                <p className="mt-1 text-sm text-zinc-500">
                  Probá con otra fecha.
                </p>

              </div>
            )}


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
              !selectedSlot
            }
            onClick={
              handleConfirm
            }
            className="bg-zinc-950 text-white hover:bg-zinc-800"
          >
            {saving
              ? "Reprogramando..."
              : "Confirmar reprogramación"}
          </Button>

        </DialogFooter>

      </DialogContent>
    </Dialog>
  );
}