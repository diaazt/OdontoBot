"use client";

import {
  FormEvent,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  CalendarOff,
  Clock3,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";

import {
  createTimeOff,
  createWorkingHours,
  deleteTimeOff,
  getTimeOff,
  getWorkingHours,
  updateWorkingHours,
} from "@/lib/api";

import type {
  Professional,
  TimeOff,
  WorkingHours,
} from "@/lib/api";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";


type ProfessionalScheduleDialogProps = {
  open: boolean;

  onOpenChange: (
    open: boolean
  ) => void;

  token: string;

  professional: Professional | null;
};


const WEEKDAYS = [
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
  "Domingo",
];


function getProfessionalName(
  professional: Professional
) {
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


function shortTime(
  value: string
) {
  return value.slice(0, 5);
}


function formatDateTime(
  value: string
) {
  return new Intl.DateTimeFormat(
    "es-AR",
    {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }
  ).format(new Date(value));
}


export default function ProfessionalScheduleDialog({
  open,
  onOpenChange,
  token,
  professional,
}: ProfessionalScheduleDialogProps) {
  const [
    workingHours,
    setWorkingHours,
  ] = useState<WorkingHours[]>([]);

  const [
    timeOff,
    setTimeOff,
  ] = useState<TimeOff[]>([]);

  const [
    loading,
    setLoading,
  ] = useState(false);

  const [
    error,
    setError,
  ] = useState("");

  const [
    actionError,
    setActionError,
  ] = useState("");


  // Working hours form
  const [
    weekday,
    setWeekday,
  ] = useState("0");

  const [
    startTime,
    setStartTime,
  ] = useState("09:00");

  const [
    endTime,
    setEndTime,
  ] = useState("13:00");

  const [
    editingWorkingHours,
    setEditingWorkingHours,
  ] =
    useState<WorkingHours | null>(
      null
    );

  const [
    savingWorkingHours,
    setSavingWorkingHours,
  ] = useState(false);


  // Time off form
  const [
    timeOffStart,
    setTimeOffStart,
  ] = useState("");

  const [
    timeOffEnd,
    setTimeOffEnd,
  ] = useState("");

  const [
    timeOffReason,
    setTimeOffReason,
  ] = useState("");

  const [
    savingTimeOff,
    setSavingTimeOff,
  ] = useState(false);


  async function refreshSchedule() {
    if (
      !token ||
      !professional
    ) {
      return;
    }

    const [
      workingHoursData,
      timeOffData,
    ] = await Promise.all([
      getWorkingHours(
        token,
        professional.id
      ),

      getTimeOff(
        token,
        professional.id
      ),
    ]);

    setWorkingHours(
      workingHoursData
    );

    setTimeOff(
      timeOffData
    );
  }


  useEffect(() => {
    if (
      !open ||
      !professional ||
      !token
    ) {
      return;
    }
  
    const selectedProfessional = professional;
  
    async function loadSchedule() {
      setLoading(true);
      setError("");
      setActionError("");
  
      try {
        const [
          workingHoursData,
          timeOffData,
        ] = await Promise.all([
          getWorkingHours(
            token,
            selectedProfessional.id
          ),
  
          getTimeOff(
            token,
            selectedProfessional.id
          ),
        ]);
  
        setWorkingHours(
          workingHoursData
        );
  
        setTimeOff(
          timeOffData
        );
      } catch (error) {
        setError(
          error instanceof Error
            ? error.message
            : "No se pudo cargar la agenda del profesional"
        );
      } finally {
        setLoading(false);
      }
    }
  
    loadSchedule();
  }, [
    open,
    professional,
    token,
  ]);


  const sortedWorkingHours =
    useMemo(
      () =>
        [...workingHours].sort(
          (a, b) => {
            if (
              a.weekday !==
              b.weekday
            ) {
              return (
                a.weekday -
                b.weekday
              );
            }

            return a.start_time.localeCompare(
              b.start_time
            );
          }
        ),
      [workingHours]
    );


  const sortedTimeOff =
    useMemo(
      () =>
        [...timeOff].sort(
          (a, b) =>
            new Date(
              a.start_at
            ).getTime() -
            new Date(
              b.start_at
            ).getTime()
        ),
      [timeOff]
    );


  function resetWorkingHoursForm() {
    setEditingWorkingHours(
      null
    );

    setWeekday("0");
    setStartTime("09:00");
    setEndTime("13:00");
  }


  function editWorkingHours(
    item: WorkingHours
  ) {
    setEditingWorkingHours(
      item
    );

    setWeekday(
      String(item.weekday)
    );

    setStartTime(
      shortTime(
        item.start_time
      )
    );

    setEndTime(
      shortTime(
        item.end_time
      )
    );
  }


  async function handleSaveWorkingHours(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (
      !professional ||
      !token
    ) {
      return;
    }

    setSavingWorkingHours(
      true
    );

    setActionError("");

    try {
      const data = {
        weekday:
          Number(weekday),

        start_time:
          `${startTime}:00`,

        end_time:
          `${endTime}:00`,
      };

      if (
        editingWorkingHours
      ) {
        await updateWorkingHours(
          token,
          editingWorkingHours.id,
          {
            ...data,
            active:
              editingWorkingHours.active,
          }
        );
      } else {
        await createWorkingHours(
          token,
          professional.id,
          {
            ...data,
            active: true,
          }
        );
      }

      await refreshSchedule();

      resetWorkingHoursForm();
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "No se pudo guardar el horario"
      );
    } finally {
      setSavingWorkingHours(
        false
      );
    }
  }


  async function handleToggleWorkingHours(
    item: WorkingHours
  ) {
    setActionError("");

    try {
      await updateWorkingHours(
        token,
        item.id,
        {
          active:
            !item.active,
        }
      );

      await refreshSchedule();
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "No se pudo actualizar el horario"
      );
    }
  }


  async function handleCreateTimeOff(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (
      !professional ||
      !token ||
      !timeOffStart ||
      !timeOffEnd
    ) {
      return;
    }

    setSavingTimeOff(true);
    setActionError("");

    try {
      await createTimeOff(
        token,
        professional.id,
        {
          start_at:
            new Date(
              timeOffStart
            ).toISOString(),

          end_at:
            new Date(
              timeOffEnd
            ).toISOString(),

          reason:
            timeOffReason.trim() ||
            null,
        }
      );

      setTimeOffStart("");
      setTimeOffEnd("");
      setTimeOffReason("");

      await refreshSchedule();
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "No se pudo crear la ausencia"
      );
    } finally {
      setSavingTimeOff(false);
    }
  }


  async function handleDeleteTimeOff(
    item: TimeOff
  ) {
    setActionError("");

    try {
      await deleteTimeOff(
        token,
        item.id
      );

      await refreshSchedule();
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "No se pudo eliminar la ausencia"
      );
    }
  }


  return (
    <Dialog
      open={open}
      onOpenChange={
        onOpenChange
      }
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto border-zinc-200 bg-white text-zinc-950 sm:max-w-4xl">

        <DialogHeader>

          <DialogTitle>
            Administrar agenda
          </DialogTitle>

          <DialogDescription>
            {professional
              ? `Configuración de disponibilidad de ${getProfessionalName(
                  professional
                )}.`
              : "Configuración de disponibilidad."}
          </DialogDescription>

        </DialogHeader>


        {actionError && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {actionError}
          </div>
        )}


        {loading && (
          <div className="flex min-h-48 items-center justify-center text-sm text-zinc-500">
            Cargando agenda...
          </div>
        )}


        {!loading &&
          error && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              {error}
            </div>
          )}


        {!loading &&
          !error && (
            <div className="space-y-8">

              {/* WORKING HOURS */}
              <section>

                <div className="mb-4">

                  <h3 className="font-semibold">
                    Horarios semanales
                  </h3>

                  <p className="mt-1 text-sm text-zinc-500">
                    Definen cuándo el profesional está disponible normalmente.
                  </p>

                </div>


                <form
                  onSubmit={
                    handleSaveWorkingHours
                  }
                  className="grid gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-4 md:grid-cols-[1.3fr_1fr_1fr_auto]"
                >

                  <div className="space-y-2">

                    <Label>
                      Día
                    </Label>

                    <select
                      value={weekday}
                      onChange={(
                        event
                      ) =>
                        setWeekday(
                          event.target.value
                        )
                      }
                      className="h-9 w-full rounded-md border border-zinc-200 bg-white px-3 text-sm outline-none focus:ring-2 focus:ring-zinc-950/10"
                    >
                      {WEEKDAYS.map(
                        (
                          day,
                          index
                        ) => (
                          <option
                            key={day}
                            value={index}
                          >
                            {day}
                          </option>
                        )
                      )}
                    </select>

                  </div>


                  <div className="space-y-2">

                    <Label>
                      Desde
                    </Label>

                    <Input
                      type="time"
                      value={startTime}
                      onChange={(
                        event
                      ) =>
                        setStartTime(
                          event.target.value
                        )
                      }
                      required
                    />

                  </div>


                  <div className="space-y-2">

                    <Label>
                      Hasta
                    </Label>

                    <Input
                      type="time"
                      value={endTime}
                      onChange={(
                        event
                      ) =>
                        setEndTime(
                          event.target.value
                        )
                      }
                      required
                    />

                  </div>


                  <div className="flex items-end gap-2">

                    <Button
                      type="submit"
                      disabled={
                        savingWorkingHours
                      }
                      className="bg-zinc-950 text-white hover:bg-zinc-800"
                    >
                      {editingWorkingHours
                        ? "Guardar"
                        : (
                          <>
                            <Plus className="mr-2 size-4" />
                            Agregar
                          </>
                        )}
                    </Button>


                    {editingWorkingHours && (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={
                          resetWorkingHoursForm
                        }
                      >
                        Cancelar
                      </Button>
                    )}

                  </div>

                </form>


                <div className="mt-4 space-y-2">

                  {sortedWorkingHours.length ===
                  0 ? (
                    <div className="rounded-xl border border-dashed border-zinc-200 p-6 text-center text-sm text-zinc-500">
                      Todavía no hay horarios configurados.
                    </div>
                  ) : (
                    sortedWorkingHours.map(
                      (item) => (
                        <div
                          key={
                            item.id
                          }
                          className="flex flex-col justify-between gap-3 rounded-xl border border-zinc-200 p-4 sm:flex-row sm:items-center"
                        >

                          <div className="flex items-center gap-4">

                            <div className="flex size-10 items-center justify-center rounded-lg bg-zinc-100">
                              <Clock3 className="size-4 text-zinc-500" />
                            </div>

                            <div>

                              <div className="flex flex-wrap items-center gap-2">

                                <p className="font-medium">
                                  {WEEKDAYS[
                                    item.weekday
                                  ]}
                                </p>

                                <Badge
                                  variant="outline"
                                  className={
                                    item.active
                                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                      : "border-zinc-200 bg-zinc-100 text-zinc-500"
                                  }
                                >
                                  {item.active
                                    ? "Activo"
                                    : "Inactivo"}
                                </Badge>

                              </div>

                              <p className="mt-1 text-sm text-zinc-500">
                                {shortTime(
                                  item.start_time
                                )}
                                {" – "}
                                {shortTime(
                                  item.end_time
                                )}
                              </p>

                            </div>

                          </div>


                          <div className="flex gap-2">

                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                editWorkingHours(
                                  item
                                )
                              }
                            >
                              <Pencil className="mr-2 size-3.5" />

                              Editar
                            </Button>


                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                handleToggleWorkingHours(
                                  item
                                )
                              }
                            >
                              {item.active
                                ? "Desactivar"
                                : "Activar"}
                            </Button>

                          </div>

                        </div>
                      )
                    )
                  )}

                </div>

              </section>


              <div className="border-t border-zinc-200" />


              {/* TIME OFF */}
              <section>

                <div className="mb-4">

                  <h3 className="font-semibold">
                    Ausencias y bloqueos
                  </h3>

                  <p className="mt-1 text-sm text-zinc-500">
                    Vacaciones, trámites, capacitaciones o cualquier período en el que no debe ofrecerse disponibilidad.
                  </p>

                </div>


                <form
                  onSubmit={
                    handleCreateTimeOff
                  }
                  className="grid gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-4 md:grid-cols-2"
                >

                  <div className="space-y-2">

                    <Label>
                      Desde
                    </Label>

                    <Input
                      type="datetime-local"
                      value={timeOffStart}
                      onChange={(
                        event
                      ) =>
                        setTimeOffStart(
                          event.target.value
                        )
                      }
                      required
                    />

                  </div>


                  <div className="space-y-2">

                    <Label>
                      Hasta
                    </Label>

                    <Input
                      type="datetime-local"
                      value={timeOffEnd}
                      onChange={(
                        event
                      ) =>
                        setTimeOffEnd(
                          event.target.value
                        )
                      }
                      required
                    />

                  </div>


                  <div className="space-y-2 md:col-span-2">

                    <Label>
                      Motivo
                    </Label>

                    <Input
                      value={timeOffReason}
                      onChange={(
                        event
                      ) =>
                        setTimeOffReason(
                          event.target.value
                        )
                      }
                      placeholder="Vacaciones, trámite personal, capacitación..."
                    />

                  </div>


                  <div className="md:col-span-2">

                    <Button
                      type="submit"
                      disabled={
                        savingTimeOff
                      }
                      className="bg-zinc-950 text-white hover:bg-zinc-800"
                    >
                      <CalendarOff className="mr-2 size-4" />

                      {savingTimeOff
                        ? "Guardando..."
                        : "Agregar ausencia"}
                    </Button>

                  </div>

                </form>


                <div className="mt-4 space-y-2">

                  {sortedTimeOff.length ===
                  0 ? (
                    <div className="rounded-xl border border-dashed border-zinc-200 p-6 text-center text-sm text-zinc-500">
                      No hay ausencias registradas.
                    </div>
                  ) : (
                    sortedTimeOff.map(
                      (item) => (
                        <div
                          key={
                            item.id
                          }
                          className="flex flex-col justify-between gap-4 rounded-xl border border-zinc-200 p-4 sm:flex-row sm:items-center"
                        >

                          <div className="flex gap-4">

                            <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-zinc-100">
                              <CalendarOff className="size-4 text-zinc-500" />
                            </div>

                            <div>

                              <p className="font-medium">
                                {item.reason ||
                                  "Ausencia"}
                              </p>

                              <p className="mt-1 text-sm text-zinc-500">
                                {formatDateTime(
                                  item.start_at
                                )}
                              </p>

                              <p className="text-sm text-zinc-500">
                                hasta{" "}
                                {formatDateTime(
                                  item.end_at
                                )}
                              </p>

                            </div>

                          </div>


                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              handleDeleteTimeOff(
                                item
                              )
                            }
                            className="text-red-600 hover:bg-red-50 hover:text-red-700"
                          >
                            <Trash2 className="mr-2 size-4" />

                            Eliminar
                          </Button>

                        </div>
                      )
                    )
                  )}

                </div>

              </section>

            </div>
          )}

      </DialogContent>
    </Dialog>
  );
}