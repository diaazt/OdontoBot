"use client";

import {
  FormEvent,
  useEffect,
  useMemo,
  useState,
} from "react";

import Link from "next/link";

import {
  Bot,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock3,
  RotateCcw,
  Send,
  Sparkles,
  Stethoscope,
  UserRound,
} from "lucide-react";

import AppShell from "@/components/app-shell";

import {
  createAppointment,
  getAvailability,
  getPatients,
  getProfessionals,
  interpretAIReception,
} from "@/lib/api";

import type {
  AIReceptionResult,
  AITimePreference,
  AvailabilitySlot,
  Patient,
  Professional,
} from "@/lib/api";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select";


type ConversationTurn = {
  role: "user" | "assistant";
  content: string;
};


type AIAvailabilitySlot =
  AvailabilitySlot & {
    professional_id: number;
    professional_name: string;
  };


const EXAMPLES = [
  "Quiero sacar un turno",
  "Quiero una limpieza el lunes, me da igual con qué profesional",
  "Quiero una limpieza con Juan mañana por la mañana",
];


function getIntentLabel(
  intent: AIReceptionResult["intent"]
) {
  const labels = {
    book_appointment: "Reservar turno",
    reschedule_appointment: "Reprogramar turno",
    cancel_appointment: "Cancelar turno",
    general_question: "Consulta general",
    other: "Otra consulta",
  };

  return labels[intent];
}


function getPreferenceLabel(
  preference: AITimePreference
) {
  const labels = {
    morning: "Mañana",
    afternoon: "Tarde",
    evening: "Noche",
    any: "Sin preferencia",
  };

  return labels[preference];
}


function getPatientName(
  patient: Patient
) {
  if (patient.name) {
    return patient.name;
  }

  const fullName = [
    patient.first_name,
    patient.last_name,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    fullName ||
    `Paciente #${patient.id}`
  );
}


function getProfessionalName(
  professional: Professional
) {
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
    `Profesional #${professional.id}`
  );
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
  slot: AIAvailabilitySlot,
  preference: AITimePreference
) {
  if (preference === "any") {
    return true;
  }

  const hour =
    new Date(
      slot.start_at
    ).getHours();

  if (preference === "morning") {
    return hour < 12;
  }

  if (preference === "afternoon") {
    return (
      hour >= 12 &&
      hour < 18
    );
  }

  return hour >= 18;
}


function buildConversationInput(
  turns: ConversationTurn[],
  previousResult:
    AIReceptionResult | null
) {
  const conversation =
    turns
      .map((turn) => {
        const speaker =
          turn.role === "user"
            ? "Paciente"
            : "Recepción";

        return `${speaker}: ${turn.content}`;
      })
      .join("\n");


  const previousState =
    previousResult
      ? `
Estado interpretado previamente:
- intención: ${previousResult.intent}
- servicio: ${previousResult.service_name ?? "no definido"}
- service_id: ${previousResult.service_id ?? "null"}
- preferencia profesional: ${previousResult.professional_preference}
- profesional: ${previousResult.professional_name ?? "no definido"}
- professional_id: ${previousResult.professional_id ?? "null"}
- fecha: ${previousResult.target_date ?? "no definida"}
- franja: ${previousResult.time_preference}
`
      : "";


  return `
Interpretá la solicitud COMPLETA usando toda
la conversación.

Los mensajes nuevos complementan la información
anterior salvo que el paciente explícitamente
corrija algún dato.

${previousState}

Conversación:
${conversation}
`.trim();
}


function normalizeText(
  value: string
) {
  return value
    .normalize("NFD")
    .replace(
      /[\u0300-\u036f]/g,
      ""
    )
    .toLowerCase()
    .replace(
      /[^a-z0-9\s:]/g,
      " "
    )
    .replace(
      /\s+/g,
      " "
    )
    .trim();
}


function findPatientInMessage(
  message: string,
  patients: Patient[]
) {
  const normalizedMessage =
    normalizeText(message);

  return patients.find(
    (patient) => {
      const fullName =
        normalizeText(
          getPatientName(
            patient
          )
        );

      if (
        fullName &&
        normalizedMessage.includes(
          fullName
        )
      ) {
        return true;
      }


      const firstName =
        normalizeText(
          patient.first_name ??
            ""
        );

      const lastName =
        normalizeText(
          patient.last_name ??
            ""
        );


      return Boolean(
        firstName &&
          lastName &&
          normalizedMessage.includes(
            firstName
          ) &&
          normalizedMessage.includes(
            lastName
          )
      );
    }
  );
}


function extractPatientNameCandidate(
  message: string
) {
  const normalized =
    normalizeText(message);


  const patterns = [
    /\ba nombre de\s+([a-z0-9 ]+)/,
    /\bme llamo\s+([a-z0-9 ]+)/,
    /\bsoy\s+([a-z0-9 ]+)/,
  ];


  for (const pattern of patterns) {
    const match =
      normalized.match(
        pattern
      );

    if (match?.[1]?.trim()) {
      return match[1]
        .trim()
        .replace(
          /\b(?:a las|a la)\s+\d{1,2}(?::\d{2})?.*$/,
          ""
        )
        .trim();
    }
  }


  return null;
}


function findSlotInMessage(
  message: string,
  slots: AIAvailabilitySlot[]
) {
  const normalized =
    normalizeText(message);

  let hour: string | null =
    null;

  let minute = "00";


  const exactTimeMatch =
    normalized.match(
      /\b([01]?\d|2[0-3])[:.]([0-5]\d)\b/
    );


  if (exactTimeMatch) {
    hour =
      exactTimeMatch[1];

    minute =
      exactTimeMatch[2];
  }


  if (!hour) {
    const hourMatch =
      normalized.match(
        /\b([01]?\d|2[0-3])\s*(?:hs|h|hora|horas)\b/
      );

    if (hourMatch) {
      hour =
        hourMatch[1];
    }
  }


  if (!hour) {
    const naturalMatch =
      normalized.match(
        /\ba\s+la(?:s)?\s+([01]?\d|2[0-3])\b/
      );

    if (naturalMatch) {
      hour =
        naturalMatch[1];
    }
  }


  if (!hour) {
    const plainMatch =
      normalized.match(
        /^([01]?\d|2[0-3])$/
      );

    if (plainMatch) {
      hour =
        plainMatch[1];
    }
  }


  if (!hour) {
    return null;
  }


  const requestedTime =
    `${hour.padStart(
      2,
      "0"
    )}:${minute}`;


  return (
    slots.find(
      (slot) =>
        formatTime(
          slot.start_at
        ) === requestedTime
    ) ?? null
  );
}


function isConfirmationMessage(
  message: string
) {
  const normalized =
    normalizeText(message);

  const confirmations = [
    "si",
    "si confirmo",
    "si confirma",
    "si confirmalo",
    "confirmo",
    "confirmar",
    "confirmalo",
    "dale",
    "dale confirmalo",
    "ok",
    "esta bien",
    "reservalo",
    "reservala",
  ];


  return confirmations.some(
    (confirmation) =>
      normalized ===
      confirmation
  );
}


export default function AIReceptionPage() {
  const [
    token,
    setToken,
  ] = useState("");

  const [
    message,
    setMessage,
  ] = useState("");

  const [
    conversation,
    setConversation,
  ] =
    useState<ConversationTurn[]>(
      []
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
    useState<AIAvailabilitySlot[]>(
      []
    );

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
    patientId,
    setPatientId,
  ] = useState("");

  const [
    selectedSlot,
    setSelectedSlot,
  ] =
    useState<AIAvailabilitySlot | null>(
      null
    );

  const [
    analyzing,
    setAnalyzing,
  ] = useState(false);

  const [
    saving,
    setSaving,
  ] = useState(false);

  const [
    availabilityChecked,
    setAvailabilityChecked,
  ] = useState(false);

  const [
    error,
    setError,
  ] = useState("");

  const [
    bookingSuccess,
    setBookingSuccess,
  ] = useState(false);


  useEffect(() => {
    const storedToken =
      sessionStorage.getItem(
        "odontobot_access_token"
      );

    if (!storedToken) {
      return;
    }

    const activeToken: string =
      storedToken;

    setToken(
      activeToken
    );


    async function loadBaseData() {
      try {
        const [
          patientData,
          professionalData,
        ] = await Promise.all([
          getPatients(
            activeToken,
            {
              active: true,
              pageSize: 100,
            }
          ),

          getProfessionals(
            activeToken,
            {
              active: true,
              pageSize: 100,
            }
          ),
        ]);


        setPatients(
          patientData
        );

        setProfessionals(
          professionalData
        );

      } catch {
        setPatients([]);
        setProfessionals([]);
      }
    }


    loadBaseData();
  }, []);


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


  const selectedPatient =
    useMemo(
      () =>
        patients.find(
          (patient) =>
            String(
              patient.id
            ) === patientId
        ),
      [
        patients,
        patientId,
      ]
    );


  function resetConversation() {
    setMessage("");
    setConversation([]);
    setResult(null);
    setSlots([]);
    setPatientId("");
    setSelectedSlot(null);

    setAvailabilityChecked(
      false
    );

    setBookingSuccess(
      false
    );

    setError("");
  }


  async function searchAvailability(
    interpretation:
      AIReceptionResult
  ) {
    if (
      !interpretation.target_date ||
      !interpretation.duration_minutes
    ) {
      return [];
    }


    // -----------------------------
    // SPECIFIC PROFESSIONAL
    // -----------------------------

    if (
      interpretation
        .professional_preference
        === "specific"
    ) {
      if (
        interpretation.professional_id ===
        null
      ) {
        return [];
      }


      const professional =
        professionals.find(
          (item) =>
            item.id ===
            interpretation
              .professional_id
        );


      const availability =
        await getAvailability(
          token,
          {
            professionalId:
              interpretation
                .professional_id,

            date:
              interpretation
                .target_date,

            durationMinutes:
              interpretation
                .duration_minutes,

            slotStepMinutes: 30,
          }
        );


      const professionalName =
        professional
          ? getProfessionalName(
              professional
            )
          : interpretation
              .professional_name ??
            `Profesional #${interpretation.professional_id}`;


      return availability.slots.map(
        (slot) => ({
          ...slot,

          professional_id:
            interpretation
              .professional_id!,

          professional_name:
            professionalName,
        })
      );
    }


    // -----------------------------
    // ANY PROFESSIONAL
    // -----------------------------

    if (
      interpretation
        .professional_preference
        === "any"
    ) {
      const activeProfessionals =
        professionals.filter(
          (professional) =>
            professional.active !==
              false &&
            !professional.deleted_at
        );


      const availabilityResults =
        await Promise.all(
          activeProfessionals.map(
            async (
              professional
            ) => {
              const availability =
                await getAvailability(
                  token,
                  {
                    professionalId:
                      professional.id,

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


              return availability.slots.map(
                (slot) => ({
                  ...slot,

                  professional_id:
                    professional.id,

                  professional_name:
                    getProfessionalName(
                      professional
                    ),
                })
              );
            }
          )
        );


      return availabilityResults
        .flat()
        .sort(
          (a, b) =>
            new Date(
              a.start_at
            ).getTime() -
            new Date(
              b.start_at
            ).getTime()
        );
    }


    return [];
  }


  async function createAppointmentFromConversation(
    patient: Patient,
    slot: AIAvailabilitySlot
  ) {
    if (
      !token ||
      !result
    ) {
      setError(
        "No se pudo preparar la reserva."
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
            patient.id,

          professional_id:
            slot.professional_id,

          service_id:
            result.service_id,

          start_at:
            slot.start_at,

          end_at:
            slot.end_at,

          status:
            "scheduled",

          reason:
            result.service_name
              ? `Solicitud recibida por AI Reception: ${result.service_name}`
              : "Solicitud recibida por AI Reception",

          notes:
            "Turno generado desde AI Reception con confirmación conversacional.",
        }
      );


      setConversation(
        (
          currentConversation
        ) => [
          ...currentConversation,

          {
            role: "assistant",

            content:
              `Listo. El turno quedó reservado para ${getPatientName(
                patient
              )} con ${slot.professional_name} a las ${formatTime(
                slot.start_at
              )}.`,
          },
        ]
      );


      setBookingSuccess(
        true
      );

      setSlots([]);
      setSelectedSlot(null);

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


  async function processMessage(
    cleanMessage: string
  ) {
    if (!token) {
      setError(
        "No encontramos una sesión activa."
      );

      return;
    }


    const newUserTurn:
      ConversationTurn = {
        role: "user",
        content: cleanMessage,
      };


    const nextConversation = [
      ...conversation,
      newUserTurn,
    ];


    setConversation(
      nextConversation
    );

    setMessage("");
    setError("");


    // -----------------------------
    // CONFIRMATION
    // -----------------------------

    if (
      result?.intent ===
        "book_appointment" &&
      selectedPatient &&
      selectedSlot &&
      !bookingSuccess &&
      isConfirmationMessage(
        cleanMessage
      )
    ) {
      await createAppointmentFromConversation(
        selectedPatient,
        selectedSlot
      );

      return;
    }


    // -----------------------------
    // AVAILABILITY ALREADY EXISTS
    // -----------------------------

    if (
      result?.intent ===
        "book_appointment" &&
      availabilityChecked &&
      slots.length > 0 &&
      !bookingSuccess
    ) {
      const patientFromMessage =
        findPatientInMessage(
          cleanMessage,
          patients
        );


      const patientNameCandidate =
        extractPatientNameCandidate(
          cleanMessage
        );


      const slotFromMessage =
        findSlotInMessage(
          cleanMessage,
          slots
        );


      const nextPatient =
        patientFromMessage ??
        selectedPatient;


      const nextSlot =
        slotFromMessage ??
        selectedSlot;


      if (patientFromMessage) {
        setPatientId(
          String(
            patientFromMessage.id
          )
        );
      }


      if (slotFromMessage) {
        setSelectedSlot(
          slotFromMessage
        );
      }


      if (
        patientNameCandidate &&
        !patientFromMessage
      ) {
        let response =
          `No encontré un paciente registrado como ${patientNameCandidate}.`;


        if (nextSlot) {
          response +=
            ` El horario de las ${formatTime(
              nextSlot.start_at
            )} con ${nextSlot.professional_name} está disponible. ¿A nombre de qué paciente registrado hago la reserva?`;
        } else {
          response +=
            " ¿A nombre de qué paciente registrado hago la reserva?";
        }


        setConversation(
          (
            currentConversation
          ) => [
            ...currentConversation,

            {
              role:
                "assistant",

              content:
                response,
            },
          ]
        );

        return;
      }


      if (
        nextPatient &&
        nextSlot
      ) {
        setConversation(
          (
            currentConversation
          ) => [
            ...currentConversation,

            {
              role:
                "assistant",

              content:
                `Perfecto. Tengo a ${getPatientName(
                  nextPatient
                )} para ${
                  result.service_name ??
                  "el turno"
                } con ${
                  nextSlot
                    .professional_name
                } ${
                  result.target_date
                    ? `el ${formatDate(
                        result.target_date
                      )}`
                    : ""
                } a las ${formatTime(
                  nextSlot.start_at
                )}. ¿Confirmo el turno?`,
            },
          ]
        );

        return;
      }


      if (
        nextSlot &&
        !nextPatient
      ) {
        setConversation(
          (
            currentConversation
          ) => [
            ...currentConversation,

            {
              role:
                "assistant",

              content:
                `Perfecto, las ${formatTime(
                  nextSlot.start_at
                )} con ${nextSlot.professional_name} están disponibles. ¿A nombre de qué paciente registrado hago la reserva?`,
            },
          ]
        );

        return;
      }


      if (
        nextPatient &&
        !nextSlot
      ) {
        setConversation(
          (
            currentConversation
          ) => [
            ...currentConversation,

            {
              role:
                "assistant",

              content:
                `Perfecto, ya tengo a ${getPatientName(
                  nextPatient
                )}. ¿Qué horario de los disponibles preferís?`,
            },
          ]
        );

        return;
      }


      setConversation(
        (
          currentConversation
        ) => [
          ...currentConversation,

          {
            role:
              "assistant",

            content:
              "¿Qué horario de los disponibles preferís y a nombre de qué paciente registrado hago la reserva?",
          },
        ]
      );

      return;
    }


    // -----------------------------
    // NORMAL AI INTERPRETATION
    // -----------------------------

    setAnalyzing(true);

    setSlots([]);
    setSelectedSlot(null);

    setAvailabilityChecked(
      false
    );

    setBookingSuccess(
      false
    );


    try {
      const aiInput =
        buildConversationInput(
          nextConversation,
          result
        );


      const interpretation =
        await interpretAIReception(
          token,
          aiInput
        );


      setResult(
        interpretation
      );


      if (
        interpretation
          .needs_clarification
      ) {
        const question =
          interpretation
            .clarification_question ||
          "¿Podés darme un poco más de información?";


        setConversation(
          (
            currentConversation
          ) => [
            ...currentConversation,

            {
              role:
                "assistant",

              content:
                question,
            },
          ]
        );

        return;
      }


      const professionalReady =
        interpretation
          .professional_preference ===
          "any" ||
        (
          interpretation
            .professional_preference ===
            "specific" &&
          interpretation
            .professional_id !==
            null
        );


      const canSearch =
        interpretation.intent ===
          "book_appointment" &&
        interpretation
          .service_id !== null &&
        interpretation
          .target_date !== null &&
        interpretation
          .duration_minutes !== null &&
        professionalReady;


      if (!canSearch) {
        return;
      }


      const availability =
        await searchAvailability(
          interpretation
        );


      setSlots(
        availability
      );

      setAvailabilityChecked(
        true
      );


      const matchingSlots =
        availability.filter(
          (slot) =>
            matchesPreference(
              slot,
              interpretation
                .time_preference
            )
        );


      if (
        matchingSlots.length > 0
      ) {
        const professionalText =
          interpretation
            .professional_preference ===
            "any"
            ? " entre los profesionales disponibles"
            : "";


        setConversation(
          (
            currentConversation
          ) => [
            ...currentConversation,

            {
              role:
                "assistant",

              content:
                `Encontré ${matchingSlots.length} horarios disponibles${professionalText}. ¿Qué horario preferís y a nombre de qué paciente hago la reserva?`,
            },
          ]
        );

      } else if (
        availability.length > 0
      ) {
        setConversation(
          (
            currentConversation
          ) => [
            ...currentConversation,

            {
              role:
                "assistant",

              content:
                "No encontré horarios en esa franja, pero hay otras opciones disponibles ese día. ¿Cuál preferís y a nombre de qué paciente hago la reserva?",
            },
          ]
        );

      } else {
        setConversation(
          (
            currentConversation
          ) => [
            ...currentConversation,

            {
              role:
                "assistant",

              content:
                "No encontré disponibilidad para esa fecha.",
            },
          ]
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

    await processMessage(
      cleanMessage
    );
  }


  async function handleCreateAppointment() {
    if (
      !selectedPatient ||
      !selectedSlot
    ) {
      setError(
        "Seleccioná paciente y horario antes de confirmar."
      );

      return;
    }


    await createAppointmentFromConversation(
      selectedPatient,
      selectedSlot
    );
  }


  return (
    <AppShell>

      <div className="p-6 lg:p-10">

        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">

          <div>

            <Badge
              variant="outline"
              className="mb-4 border-violet-200 bg-violet-50 text-violet-700"
            >
              <Sparkles className="mr-1.5 size-3.5" />
              AI Reception
            </Badge>


            <h1 className="text-3xl font-semibold tracking-tight">
              Recepción inteligente
            </h1>


            <p className="mt-2 max-w-2xl text-zinc-500">
              Conversá como lo haría un paciente.
              OdontoBot completa los datos y consulta
              la agenda real antes de reservar.
            </p>

          </div>


          <Button
            type="button"
            variant="outline"
            onClick={
              resetConversation
            }
            className="border-zinc-200 bg-white text-zinc-700"
          >
            <RotateCcw className="mr-2 size-4" />
            Nueva conversación
          </Button>

        </div>


        {error && (
          <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}


        {bookingSuccess && (
          <div className="mb-6 rounded-xl border border-emerald-200 bg-emerald-50 p-5">

            <div className="flex items-start gap-3">

              <CheckCircle2 className="mt-0.5 size-5 text-emerald-600" />

              <div>

                <p className="font-medium text-emerald-950">
                  Turno creado correctamente
                </p>

                <p className="mt-1 text-sm text-emerald-700">
                  El turno ya está guardado y ocupa ese horario en la agenda.
                </p>


                <Button
                  render={
                    <Link href="/agenda" />
                  }
                  variant="outline"
                  className="mt-4 border-emerald-200 bg-white text-emerald-800 hover:bg-emerald-100"
                >
                  Ver en Agenda
                </Button>

              </div>

            </div>

          </div>
        )}


        <div className="grid gap-6 xl:grid-cols-[1.3fr_1fr]">

          <div className="space-y-6">

            <Card className="border-zinc-200 bg-white shadow-sm">

              <CardHeader>

                <div className="flex items-center gap-3">

                  <div className="flex size-10 items-center justify-center rounded-xl bg-zinc-950 text-white">
                    <Bot className="size-5" />
                  </div>

                  <div>

                    <CardTitle>
                      Conversación
                    </CardTitle>

                    <p className="mt-1 text-sm text-zinc-500">
                      Simula una conversación de WhatsApp.
                    </p>

                  </div>

                </div>

              </CardHeader>


              <CardContent>

                {conversation.length === 0 ? (
                  <div className="mb-6">

                    <div className="rounded-xl border border-dashed border-zinc-200 p-6 text-center">

                      <Bot className="mx-auto mb-3 size-6 text-zinc-400" />

                      <p className="font-medium">
                        Iniciá una conversación
                      </p>

                      <p className="mt-1 text-sm text-zinc-500">
                        Probá incluso con información incompleta.
                      </p>

                    </div>


                    <div className="mt-4 space-y-2">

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
                ) : (
                  <div className="mb-6 space-y-4">

                    {conversation.map(
                      (
                        turn,
                        index
                      ) => (
                        <div
                          key={
                            `${turn.role}-${index}`
                          }
                          className={
                            turn.role === "user"
                              ? "flex justify-end"
                              : "flex justify-start"
                          }
                        >

                          <div
                            className={
                              turn.role === "user"
                                ? "max-w-[85%] rounded-2xl rounded-br-md bg-zinc-950 px-4 py-3 text-sm leading-6 text-white"
                                : "max-w-[85%] rounded-2xl rounded-bl-md bg-zinc-100 px-4 py-3 text-sm leading-6 text-zinc-800"
                            }
                          >
                            {turn.content}
                          </div>

                        </div>
                      )
                    )}


                    {analyzing && (
                      <div className="flex justify-start">

                        <div className="rounded-2xl rounded-bl-md bg-zinc-100 px-4 py-3 text-sm text-zinc-500">

                          <div className="flex items-center gap-2">

                            <Sparkles className="size-4 animate-pulse" />
                            Analizando...

                          </div>

                        </div>

                      </div>
                    )}

                  </div>
                )}


                <form
                  onSubmit={
                    handleSubmit
                  }
                  className="flex gap-2 border-t border-zinc-100 pt-4"
                >

                  <textarea
                    value={
                      message
                    }
                    onChange={(
                      event
                    ) =>
                      setMessage(
                        event.target.value
                      )
                    }
                    rows={2}
                    disabled={
                      analyzing ||
                      saving ||
                      bookingSuccess
                    }
                    placeholder={
                      result?.needs_clarification
                        ? result
                            .clarification_question ??
                          "Respondé..."
                        : "Escribí como paciente..."
                    }
                    className="min-h-14 flex-1 resize-none rounded-xl border border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-950 outline-none transition placeholder:text-zinc-400 focus:border-zinc-400 focus:ring-2 focus:ring-zinc-100 disabled:bg-zinc-50"
                  />


                  <Button
                    type="submit"
                    disabled={
                      analyzing ||
                      saving ||
                      bookingSuccess ||
                      !message.trim()
                    }
                    size="icon"
                    className="size-14 shrink-0 bg-zinc-950 text-white hover:bg-zinc-800"
                  >
                    <Send className="size-4" />
                  </Button>

                </form>

              </CardContent>

            </Card>


            {result &&
              !result.needs_clarification &&
              result.intent ===
                "book_appointment" &&
              availabilityChecked &&
              !bookingSuccess && (
                <Card className="border-zinc-200 bg-white shadow-sm">

                  <CardHeader>

                    <CardTitle>
                      Preparar reserva
                    </CardTitle>

                    <p className="text-sm text-zinc-500">
                      Podés continuar por chat o elegir paciente y horario manualmente.
                    </p>

                  </CardHeader>


                  <CardContent className="space-y-6">

                    <div className="space-y-2">

                      <div className="flex items-center gap-2">

                        <UserRound className="size-4 text-zinc-500" />

                        <p className="text-sm font-medium">
                          Paciente
                        </p>

                      </div>


                      <Select
                        value={
                          patientId
                        }
                        onValueChange={(
                          value
                        ) =>
                          setPatientId(
                            value ?? ""
                          )
                        }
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
                              ? getPatientName(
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
                                {getPatientName(
                                  patient
                                )}
                              </SelectItem>
                            )
                          )}

                        </SelectContent>

                      </Select>

                    </div>


                    <div>

                      <div className="mb-3 flex items-center justify-between gap-3">

                        <div className="flex items-center gap-2">

                          <Clock3 className="size-4 text-zinc-500" />

                          <p className="text-sm font-medium">
                            Horarios disponibles
                          </p>

                        </div>


                        {result.time_preference !==
                          "any" && (
                          <Badge
                            variant="outline"
                            className="border-zinc-200 bg-zinc-50 text-zinc-700"
                          >
                            {getPreferenceLabel(
                              result.time_preference
                            )}
                          </Badge>
                        )}

                      </div>


                      {preferredSlots.length > 0 ? (
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">

                          {preferredSlots.map(
                            (slot) => {
                              const selected =
                                selectedSlot
                                  ?.start_at ===
                                  slot.start_at &&
                                selectedSlot
                                  ?.professional_id ===
                                  slot.professional_id;


                              return (
                                <button
                                  key={
                                    `${slot.professional_id}-${slot.start_at}`
                                  }
                                  type="button"
                                  onClick={() =>
                                    setSelectedSlot(
                                      slot
                                    )
                                  }
                                  className={
                                    selected
                                      ? "rounded-xl border border-zinc-950 bg-zinc-950 px-4 py-3 text-left text-white"
                                      : "rounded-xl border border-zinc-200 bg-white px-4 py-3 text-left text-zinc-700 transition hover:border-zinc-400 hover:bg-zinc-50"
                                  }
                                >

                                  <div className="flex items-center justify-between gap-3">

                                    <span className="font-semibold">
                                      {formatTime(
                                        slot.start_at
                                      )}
                                    </span>

                                    {selected && (
                                      <Check className="size-4" />
                                    )}

                                  </div>


                                  <p
                                    className={
                                      selected
                                        ? "mt-1 text-xs text-zinc-300"
                                        : "mt-1 text-xs text-zinc-500"
                                    }
                                  >
                                    {slot.professional_name}
                                  </p>

                                </button>
                              );
                            }
                          )}

                        </div>
                      ) : (
                        <div className="rounded-xl border border-dashed border-zinc-200 p-5 text-center">

                          <p className="text-sm font-medium">
                            No hay horarios en esa franja
                          </p>

                          <p className="mt-1 text-sm text-zinc-500">
                            Revisá las otras opciones disponibles del mismo día.
                          </p>

                        </div>
                      )}

                    </div>


                    {alternateSlots.length >
                      0 && (
                      <div>

                        <p className="mb-3 text-sm font-medium text-zinc-700">
                          Otras opciones del día
                        </p>

                        <div className="grid gap-2 sm:grid-cols-2">

                          {alternateSlots
                            .slice(
                              0,
                              10
                            )
                            .map(
                              (slot) => {
                                const selected =
                                  selectedSlot
                                    ?.start_at ===
                                    slot.start_at &&
                                  selectedSlot
                                    ?.professional_id ===
                                    slot.professional_id;


                                return (
                                  <button
                                    key={
                                      `${slot.professional_id}-${slot.start_at}`
                                    }
                                    type="button"
                                    onClick={() =>
                                      setSelectedSlot(
                                        slot
                                      )
                                    }
                                    className={
                                      selected
                                        ? "rounded-lg bg-zinc-950 px-3 py-2 text-left text-sm text-white"
                                        : "rounded-lg border border-zinc-200 bg-white px-3 py-2 text-left text-sm text-zinc-700 hover:bg-zinc-50"
                                    }
                                  >
                                    <span className="font-medium">
                                      {formatTime(
                                        slot.start_at
                                      )}
                                    </span>

                                    <span className="ml-2 text-xs opacity-70">
                                      {slot.professional_name}
                                    </span>

                                  </button>
                                );
                              }
                            )}

                        </div>

                      </div>
                    )}


                    {slots.length === 0 && (
                      <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-5 text-center">

                        <CalendarDays className="mx-auto mb-2 size-5 text-zinc-400" />

                        <p className="font-medium">
                          Sin disponibilidad
                        </p>

                        <p className="mt-1 text-sm text-zinc-500">
                          No hay horarios libres para esa fecha.
                        </p>

                      </div>
                    )}


                    {selectedSlot && (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">

                        <p className="text-sm font-medium text-emerald-950">
                          Reserva lista para confirmar
                        </p>

                        <p className="mt-1 text-sm text-emerald-700">
                          {result.service_name ??
                            "Turno"}{" "}
                          ·{" "}
                          {selectedSlot.professional_name}
                          {" · "}
                          {formatTime(
                            selectedSlot.start_at
                          )}
                        </p>

                      </div>
                    )}


                    <Button
                      type="button"
                      onClick={
                        handleCreateAppointment
                      }
                      disabled={
                        saving ||
                        !patientId ||
                        !selectedSlot
                      }
                      className="w-full bg-zinc-950 text-white hover:bg-zinc-800"
                    >
                      {saving
                        ? "Confirmando..."
                        : "Confirmar turno"}
                    </Button>

                  </CardContent>

                </Card>
              )}

          </div>


          <div className="space-y-6">

            <Card className="border-zinc-200 bg-zinc-950 text-white shadow-sm">

              <CardHeader>

                <div className="flex items-center gap-2">

                  <Sparkles className="size-5" />

                  <CardTitle>
                    Estado interpretado
                  </CardTitle>

                </div>

              </CardHeader>


              <CardContent>

                {!result ? (
                  <div className="flex min-h-80 items-center justify-center">

                    <div className="max-w-xs text-center">

                      <Bot className="mx-auto mb-4 size-8 text-zinc-600" />

                      <p className="text-sm leading-6 text-zinc-400">
                        Los datos que la IA vaya reuniendo aparecerán acá.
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
                            "Falta definir"}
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

                        <p className="text-xs uppercase tracking-wide text-zinc-500">
                          Profesional
                        </p>

                        <p className="mt-2 text-sm font-medium text-zinc-100">
                          {result.professional_name ??
                            "Falta definir"}
                        </p>

                      </div>


                      <div className="rounded-xl border border-white/10 bg-white/5 p-4">

                        <p className="text-xs uppercase tracking-wide text-zinc-500">
                          Fecha
                        </p>

                        <p className="mt-2 text-sm font-medium text-zinc-100">
                          {result.target_date
                            ? formatDate(
                                result.target_date
                              )
                            : "Falta definir"}
                        </p>

                      </div>


                      <div className="rounded-xl border border-white/10 bg-white/5 p-4">

                        <p className="text-xs uppercase tracking-wide text-zinc-500">
                          Franja
                        </p>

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


            <Card className="border-zinc-200 bg-white shadow-sm">

              <CardHeader>

                <CardTitle className="text-base">
                  Política actual
                </CardTitle>

              </CardHeader>


              <CardContent className="space-y-3">

                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">

                  <p className="text-xs font-medium uppercase tracking-wide text-emerald-700">
                    AUTO
                  </p>

                  <p className="mt-2 text-sm text-emerald-900">
                    Consulta una o varias agendas según la preferencia del paciente.
                  </p>

                </div>


                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">

                  <p className="text-xs font-medium uppercase tracking-wide text-amber-700">
                    ASK
                  </p>

                  <p className="mt-2 text-sm text-amber-900">
                    Pregunta únicamente cuando realmente falta información.
                  </p>

                </div>


                <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4">

                  <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                    HUMAN CONFIRMATION
                  </p>

                  <p className="mt-2 text-sm text-zinc-700">
                    La reserva se persiste solo después de una confirmación explícita.
                  </p>

                </div>

              </CardContent>

            </Card>

          </div>

        </div>

      </div>

    </AppShell>
  );
}