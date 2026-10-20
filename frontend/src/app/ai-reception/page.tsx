"use client";

import {
  FormEvent,
  useMemo,
  useState,
} from "react";

import {
  Bot,
  CalendarDays,
  Clock3,
  Send,
  Sparkles,
  Stethoscope,
} from "lucide-react";

import AppShell from "@/components/app-shell";

import {
  getAvailability,
  interpretAIReception,
} from "@/lib/api";

import type {
  AIReceptionResult,
  AITimePreference,
  AvailabilitySlot,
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


const EXAMPLES = [
  "Quiero un turno para una limpieza con Juan mañana por la mañana",
  "Necesito una limpieza con Juan el martes a la tarde",
  "Quiero sacar un turno para una consulta con Juan",
];


function getIntentLabel(
  intent: AIReceptionResult["intent"]
) {
  const labels = {
    book_appointment:
      "Reservar turno",

    reschedule_appointment:
      "Reprogramar turno",

    cancel_appointment:
      "Cancelar turno",

    general_question:
      "Consulta general",

    other:
      "Otra consulta",
  };

  return labels[intent];
}


function getPreferenceLabel(
  preference:
    AITimePreference
) {
  const labels = {
    morning:
      "Mañana",

    afternoon:
      "Tarde",

    evening:
      "Noche",

    any:
      "Sin preferencia",
  };

  return labels[
    preference
  ];
}


function formatDate(
  value: string
) {
  return new Intl.DateTimeFormat(
    "es-AR",
    {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }
  ).format(
    new Date(
      `${value}T12:00:00`
    )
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


function matchesPreference(
  slot: AvailabilitySlot,
  preference:
    AITimePreference
) {
  if (
    preference === "any"
  ) {
    return true;
  }

  const hour =
    new Date(
      slot.start_at
    ).getHours();

  if (
    preference ===
    "morning"
  ) {
    return hour < 12;
  }

  if (
    preference ===
    "afternoon"
  ) {
    return (
      hour >= 12 &&
      hour < 18
    );
  }

  return hour >= 18;
}


export default function AIReceptionPage() {
  const [
    message,
    setMessage,
  ] = useState(
    "Quiero un turno para una limpieza con Juan mañana por la mañana"
  );

  const [
    result,
    setResult,
  ] =
    useState<AIReceptionResult | null>(
      null
    );

  const [
    slots,
    setSlots,
  ] =
    useState<
      AvailabilitySlot[]
    >([]);

  const [
    analyzing,
    setAnalyzing,
  ] = useState(false);

  const [
    availabilityChecked,
    setAvailabilityChecked,
  ] = useState(false);

  const [
    error,
    setError,
  ] = useState("");


  const preferredSlots =
    useMemo(() => {
      if (!result) {
        return [];
      }

      return slots.filter(
        (slot) =>
          matchesPreference(
            slot,
            result.time_preference
          )
      );
    }, [
      slots,
      result,
    ]);


  const alternateSlots =
    useMemo(() => {
      if (
        !result ||
        result.time_preference ===
          "any"
      ) {
        return [];
      }

      return slots.filter(
        (slot) =>
          !matchesPreference(
            slot,
            result.time_preference
          )
      );
    }, [
      slots,
      result,
    ]);


  async function handleSubmit(
    event:
      FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    const cleanMessage =
      message.trim();

    if (!cleanMessage) {
      return;
    }


    const token =
      sessionStorage.getItem(
        "odontobot_access_token"
      );

    if (!token) {
      setError(
        "No encontramos una sesión activa."
      );

      return;
    }


    setAnalyzing(true);
    setError("");
    setResult(null);
    setSlots([]);
    setAvailabilityChecked(
      false
    );


    try {
      const interpretation =
        await interpretAIReception(
          token,
          cleanMessage
        );

      setResult(
        interpretation
      );


      const canSearchAvailability =
        interpretation.intent ===
          "book_appointment" &&
        !interpretation
          .needs_clarification &&
        interpretation
          .professional_id !==
          null &&
        interpretation
          .target_date !==
          null &&
        interpretation
          .duration_minutes !==
          null;


      if (
        canSearchAvailability
      ) {
        const availability =
          await getAvailability(
            token,
            {
              professionalId:
                interpretation
                  .professional_id!,

              date:
                interpretation
                  .target_date!,

              durationMinutes:
                interpretation
                  .duration_minutes!,

              slotStepMinutes:
                30,
            }
          );

        setSlots(
          availability.slots
        );

        setAvailabilityChecked(
          true
        );
      }

    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "No se pudo procesar el mensaje"
      );
    } finally {
      setAnalyzing(false);
    }
  }


  return (
    <AppShell>

      <div className="p-6 lg:p-10">

        {/* HEADER */}
        <div className="mb-8">

          <Badge
            variant="outline"
            className="mb-4 border-violet-200 bg-violet-50 text-violet-700"
          >
            <Sparkles className="mr-1.5 size-3.5" />

            AI Reception v0
          </Badge>


          <h1 className="text-3xl font-semibold tracking-tight">
            Recepción inteligente
          </h1>


          <p className="mt-2 max-w-2xl text-zinc-500">
            Escribí como lo haría un paciente.
            La IA interpreta la solicitud y
            OdontoBot consulta las reglas reales
            del consultorio.
          </p>

        </div>


        <div className="grid gap-6 xl:grid-cols-[1.25fr_1fr]">

          {/* LEFT */}
          <div className="space-y-6">

            {/* INPUT */}
            <Card className="border-zinc-200 bg-white shadow-sm">

              <CardHeader>

                <div className="flex items-center gap-3">

                  <div className="flex size-10 items-center justify-center rounded-xl bg-zinc-950 text-white">
                    <Bot className="size-5" />
                  </div>

                  <div>

                    <CardTitle>
                      Mensaje del paciente
                    </CardTitle>

                    <p className="mt-1 text-sm text-zinc-500">
                      Lenguaje natural, igual que en WhatsApp.
                    </p>

                  </div>

                </div>

              </CardHeader>


              <CardContent>

                <form
                  onSubmit={
                    handleSubmit
                  }
                  className="space-y-4"
                >

                  <textarea
                    value={
                      message
                    }
                    onChange={(
                      event
                    ) =>
                      setMessage(
                        event.target
                          .value
                      )
                    }
                    rows={5}
                    placeholder="Ej: Quiero un turno para una limpieza con Juan mañana por la mañana"
                    className="w-full resize-none rounded-xl border border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-950 outline-none transition placeholder:text-zinc-400 focus:border-zinc-400 focus:ring-2 focus:ring-zinc-100"
                  />


                  <Button
                    type="submit"
                    disabled={
                      analyzing ||
                      !message.trim()
                    }
                    className="w-full bg-zinc-950 text-white hover:bg-zinc-800"
                  >
                    {analyzing ? (
                      <>
                        <Sparkles className="mr-2 size-4 animate-pulse" />

                        Interpretando...
                      </>
                    ) : (
                      <>
                        <Send className="mr-2 size-4" />

                        Interpretar y buscar disponibilidad
                      </>
                    )}
                  </Button>

                </form>


                {/* EXAMPLES */}
                <div className="mt-6 border-t border-zinc-100 pt-5">

                  <p className="mb-3 text-xs font-medium uppercase tracking-wide text-zinc-400">
                    Ejemplos
                  </p>

                  <div className="space-y-2">

                    {EXAMPLES.map(
                      (example) => (
                        <button
                          key={
                            example
                          }
                          type="button"
                          onClick={() =>
                            setMessage(
                              example
                            )
                          }
                          className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-left text-sm text-zinc-600 transition hover:border-zinc-300 hover:bg-zinc-50 hover:text-zinc-950"
                        >
                          “{example}”
                        </button>
                      )
                    )}

                  </div>

                </div>

              </CardContent>

            </Card>


            {/* ERROR */}
            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                {error}
              </div>
            )}


            {/* CLARIFICATION */}
            {result?.needs_clarification && (
              <Card className="border-amber-200 bg-amber-50 shadow-sm">

                <CardContent className="p-5">

                  <Badge
                    variant="outline"
                    className="border-amber-300 bg-white text-amber-700"
                  >
                    ASK
                  </Badge>

                  <p className="mt-4 font-medium text-amber-950">
                    Falta información
                  </p>

                  <p className="mt-2 text-sm text-amber-800">
                    {
                      result
                        .clarification_question
                    }
                  </p>

                </CardContent>

              </Card>
            )}


            {/* SLOTS */}
            {result &&
              !result
                .needs_clarification &&
              result.intent ===
                "book_appointment" &&
              availabilityChecked && (
                <Card className="border-zinc-200 bg-white shadow-sm">

                  <CardHeader>

                    <div className="flex items-center justify-between gap-3">

                      <div>

                        <CardTitle>
                          Horarios disponibles
                        </CardTitle>

                        <p className="mt-1 text-sm text-zinc-500">
                          Disponibilidad calculada por el backend.
                        </p>

                      </div>

                      <CalendarDays className="size-5 text-zinc-400" />

                    </div>

                  </CardHeader>


                  <CardContent>

                    {result.time_preference !==
                      "any" && (
                      <div className="mb-4 flex items-center gap-2 text-sm text-zinc-500">

                        <Clock3 className="size-4" />

                        Preferencia:
                        <span className="font-medium text-zinc-950">
                          {getPreferenceLabel(
                            result.time_preference
                          )}
                        </span>

                      </div>
                    )}


                    {preferredSlots.length >
                    0 ? (
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">

                        {preferredSlots.map(
                          (slot) => (
                            <div
                              key={
                                slot.start_at
                              }
                              className="rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-center"
                            >
                              <p className="text-lg font-semibold text-zinc-950">
                                {formatTime(
                                  slot.start_at
                                )}
                              </p>

                              <p className="mt-1 text-xs text-zinc-400">
                                Disponible
                              </p>
                            </div>
                          )
                        )}

                      </div>
                    ) : (
                      <div className="rounded-xl border border-dashed border-zinc-200 p-6 text-center">

                        <Clock3 className="mx-auto mb-3 size-5 text-zinc-400" />

                        <p className="font-medium">
                          No hay horarios en esa franja
                        </p>

                        <p className="mt-1 text-sm text-zinc-500">
                          La agenda no tiene espacios que coincidan con la preferencia indicada.
                        </p>

                      </div>
                    )}


                    {alternateSlots.length >
                      0 &&
                      preferredSlots.length ===
                        0 && (
                        <div className="mt-6">

                          <p className="mb-3 text-sm font-medium text-zinc-700">
                            Otras opciones del día
                          </p>

                          <div className="flex flex-wrap gap-2">

                            {alternateSlots
                              .slice(
                                0,
                                6
                              )
                              .map(
                                (
                                  slot
                                ) => (
                                  <Badge
                                    key={
                                      slot.start_at
                                    }
                                    variant="outline"
                                    className="border-zinc-200 bg-white px-3 py-1.5 text-zinc-700"
                                  >
                                    {formatTime(
                                      slot.start_at
                                    )}
                                  </Badge>
                                )
                              )}

                          </div>

                        </div>
                      )}


                    {slots.length ===
                      0 && (
                      <p className="mt-4 text-center text-sm text-zinc-500">
                        No hay disponibilidad para ese día.
                      </p>
                    )}

                  </CardContent>

                </Card>
              )}


            {/* NON BOOKING */}
            {result &&
              result.intent !==
                "book_appointment" && (
                <Card className="border-zinc-200 bg-white shadow-sm">

                  <CardContent className="p-5">

                    <Badge
                      variant="outline"
                      className="border-zinc-200 bg-zinc-50 text-zinc-700"
                    >
                      ESCALATE
                    </Badge>

                    <p className="mt-4 font-medium">
                      La solicitud requiere otro flujo
                    </p>

                    <p className="mt-2 text-sm leading-6 text-zinc-500">
                      Esta primera versión automatiza la interpretación y consulta de disponibilidad para nuevos turnos. Reprogramaciones, cancelaciones y consultas clínicas quedan para la siguiente capa.
                    </p>

                  </CardContent>

                </Card>
              )}

          </div>


          {/* RIGHT */}
          <div className="space-y-6">

            {/* INTERPRETATION */}
            <Card className="border-zinc-200 bg-zinc-950 text-white shadow-sm">

              <CardHeader>

                <div className="flex items-center gap-2">

                  <Sparkles className="size-5" />

                  <CardTitle>
                    Interpretación
                  </CardTitle>

                </div>

              </CardHeader>


              <CardContent>

                {!result ? (
                  <div className="flex min-h-80 items-center justify-center">

                    <div className="max-w-xs text-center">

                      <Bot className="mx-auto mb-4 size-8 text-zinc-600" />

                      <p className="text-sm leading-6 text-zinc-400">
                        Escribí un mensaje para ver cómo OdontoBot transforma lenguaje natural en datos estructurados.
                      </p>

                    </div>

                  </div>
                ) : (
                  <div className="space-y-5">

                    <div>

                      <p className="text-xs uppercase tracking-wide text-zinc-500">
                        Intención
                      </p>

                      <p className="mt-1 font-medium">
                        {getIntentLabel(
                          result.intent
                        )}
                      </p>

                    </div>


                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">

                      <div className="rounded-xl border border-white/10 bg-white/5 p-4">

                        <div className="flex items-center gap-2 text-zinc-500">
                          <Stethoscope className="size-4" />
                          <span className="text-xs uppercase tracking-wide">
                            Servicio
                          </span>
                        </div>

                        <p className="mt-2 text-sm font-medium text-zinc-100">
                          {result.service_name ??
                            "No definido"}
                        </p>

                        {result.duration_minutes !==
                          null && (
                          <p className="mt-1 text-xs text-zinc-500">
                            {
                              result.duration_minutes
                            }{" "}
                            minutos
                          </p>
                        )}

                      </div>


                      <div className="rounded-xl border border-white/10 bg-white/5 p-4">

                        <div className="flex items-center gap-2 text-zinc-500">
                          <Bot className="size-4" />

                          <span className="text-xs uppercase tracking-wide">
                            Profesional
                          </span>
                        </div>

                        <p className="mt-2 text-sm font-medium text-zinc-100">
                          {result.professional_name ??
                            "No definido"}
                        </p>

                      </div>


                      <div className="rounded-xl border border-white/10 bg-white/5 p-4">

                        <div className="flex items-center gap-2 text-zinc-500">
                          <CalendarDays className="size-4" />

                          <span className="text-xs uppercase tracking-wide">
                            Fecha
                          </span>
                        </div>

                        <p className="mt-2 text-sm font-medium text-zinc-100">
                          {result.target_date
                            ? formatDate(
                                result.target_date
                              )
                            : "No definida"}
                        </p>

                      </div>


                      <div className="rounded-xl border border-white/10 bg-white/5 p-4">

                        <div className="flex items-center gap-2 text-zinc-500">
                          <Clock3 className="size-4" />

                          <span className="text-xs uppercase tracking-wide">
                            Franja
                          </span>
                        </div>

                        <p className="mt-2 text-sm font-medium text-zinc-100">
                          {getPreferenceLabel(
                            result.time_preference
                          )}
                        </p>

                      </div>

                    </div>


                    <div className="border-t border-white/10 pt-5">

                      <p className="text-xs uppercase tracking-wide text-zinc-500">
                        Resumen
                      </p>

                      <p className="mt-2 text-sm leading-6 text-zinc-300">
                        {result.summary}
                      </p>

                    </div>


                    <div className="flex items-center justify-between border-t border-white/10 pt-5">

                      <span className="text-sm text-zinc-500">
                        Confianza
                      </span>

                      <span className="text-sm font-medium">
                        {Math.round(
                          result.confidence *
                            100
                        )}
                        %
                      </span>

                    </div>

                  </div>
                )}

              </CardContent>

            </Card>


            {/* ARCHITECTURE */}
            <Card className="border-zinc-200 bg-white shadow-sm">

              <CardHeader>
                <CardTitle className="text-base">
                  Qué está pasando
                </CardTitle>
              </CardHeader>

              <CardContent>

                <div className="space-y-4">

                  {[
                    [
                      "1",
                      "IA interpreta",
                      "Detecta intención, servicio, profesional y fecha.",
                    ],
                    [
                      "2",
                      "Backend valida",
                      "Los IDs y la duración se verifican contra PostgreSQL.",
                    ],
                    [
                      "3",
                      "Agenda calcula",
                      "Availability considera horarios, ausencias y turnos existentes.",
                    ],
                    [
                      "4",
                      "Recepción responde",
                      "Solo se muestran horarios que realmente pueden reservarse.",
                    ],
                  ].map(
                    ([
                      number,
                      title,
                      description,
                    ]) => (
                      <div
                        key={
                          number
                        }
                        className="flex gap-3"
                      >

                        <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-zinc-950 text-xs font-medium text-white">
                          {number}
                        </div>

                        <div>

                          <p className="text-sm font-medium">
                            {title}
                          </p>

                          <p className="mt-1 text-sm leading-5 text-zinc-500">
                            {description}
                          </p>

                        </div>

                      </div>
                    )
                  )}

                </div>

              </CardContent>

            </Card>

          </div>

        </div>

      </div>

    </AppShell>
  );
}