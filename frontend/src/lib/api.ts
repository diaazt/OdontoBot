const API_URL =
  process.env.NEXT_PUBLIC_API_URL ??
  "http://127.0.0.1:8000";


function getAuthHeaders(token: string) {
  return {
    Authorization: `Bearer ${token}`,
  };
}


async function getApiErrorMessage(
  response: Response,
  fallback: string
): Promise<string> {
  try {
    const error = await response.json();

    if (Array.isArray(error.detail)) {
      return error.detail
        .map(
          (item: {
            loc?: unknown[];
            msg?: string;
          }) => {
            const field =
              item.loc?.at(-1) ??
              "campo";

            return `${String(field)}: ${
              item.msg ??
              "valor inválido"
            }`;
          }
        )
        .join(" · ");
    }

    if (
      typeof error.detail === "string"
    ) {
      return error.detail;
    }

    return fallback;
  } catch {
    return fallback;
  }
}


function extractItems<T>(
  data: unknown
): T[] {
  if (Array.isArray(data)) {
    return data as T[];
  }

  if (
    typeof data === "object" &&
    data !== null &&
    "items" in data &&
    Array.isArray(
      (
        data as {
          items: unknown[];
        }
      ).items
    )
  ) {
    return (
      data as {
        items: T[];
      }
    ).items;
  }

  throw new Error(
    "El backend devolvió un formato inesperado"
  );
}


// --------------------
// AUTH
// --------------------

export async function login(
  email: string,
  password: string
) {
  const response = await fetch(
    `${API_URL}/auth/login`,
    {
      method: "POST",
      headers: {
        "Content-Type":
          "application/json",
      },
      body: JSON.stringify({
        email,
        password,
      }),
    }
  );

  if (!response.ok) {
    throw new Error(
      await getApiErrorMessage(
        response,
        "No se pudo iniciar sesión"
      )
    );
  }

  return response.json();
}


export async function getCurrentUser(
  token: string
) {
  const response = await fetch(
    `${API_URL}/auth/me`,
    {
      headers:
        getAuthHeaders(token),
    }
  );

  if (!response.ok) {
    throw new Error(
      "La sesión no es válida"
    );
  }

  return response.json();
}


// --------------------
// APPOINTMENTS
// --------------------

export type AppointmentStatus =
  | "scheduled"
  | "confirmed"
  | "completed"
  | "cancelled"
  | "no_show";


export type Appointment = {
  id: number;
  patient_id: number;
  professional_id: number;
  service_id: number | null;
  start_at: string;
  end_at: string;
  status: AppointmentStatus;
  reason: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};


type GetAppointmentsParams = {
  patientId?: number;
  professionalId?: number;
  status?: AppointmentStatus;
  startFrom?: string;
  startUntil?: string;
  includeDeleted?: boolean;
  page?: number;
  pageSize?: number;
};


export async function getAppointments(
  token: string,
  params: GetAppointmentsParams = {}
): Promise<Appointment[]> {
  const query =
    new URLSearchParams();

  if (params.patientId) {
    query.set(
      "patient_id",
      String(params.patientId)
    );
  }

  if (params.professionalId) {
    query.set(
      "professional_id",
      String(
        params.professionalId
      )
    );
  }

  if (params.status) {
    query.set(
      "status",
      params.status
    );
  }

  if (params.startFrom) {
    query.set(
      "start_from",
      params.startFrom
    );
  }

  if (params.startUntil) {
    query.set(
      "start_until",
      params.startUntil
    );
  }

  if (params.includeDeleted) {
    query.set(
      "include_deleted",
      "true"
    );
  }

  query.set(
    "page",
    String(params.page ?? 1)
  );

  query.set(
    "page_size",
    String(
      params.pageSize ?? 100
    )
  );

  const response = await fetch(
    `${API_URL}/appointments/?${query.toString()}`,
    {
      headers:
        getAuthHeaders(token),
    }
  );

  if (!response.ok) {
    throw new Error(
      await getApiErrorMessage(
        response,
        "No se pudieron cargar los turnos"
      )
    );
  }

  const data =
    await response.json();

  return extractItems<Appointment>(
    data
  );
}


export async function getDayAppointments(
  token: string,
  day: Date,
  includeDeleted = false
): Promise<Appointment[]> {
  const start = new Date(day);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  const rows: Appointment[] = [];
  for (let page = 1; ; page++) {
    const batch = await getAppointments(token, {
      startFrom: start.toISOString(),
      startUntil: end.toISOString(),
      includeDeleted, page, pageSize: 100,
    });
    rows.push(...batch);
    if (batch.length < 100) return rows;
  }
}


type CreateAppointmentData = {
  patient_id: number;
  professional_id: number;
  service_id: number | null;
  start_at: string;
  end_at: string;
  status: "scheduled";
  reason?: string | null;
  notes?: string | null;
};


export async function createAppointment(
  token: string,
  data: CreateAppointmentData
): Promise<Appointment> {
  const response = await fetch(
    `${API_URL}/appointments/`,
    {
      method: "POST",

      headers: {
        ...getAuthHeaders(
          token
        ),

        "Content-Type":
          "application/json",
      },

      body: JSON.stringify(
        data
      ),
    }
  );

  if (!response.ok) {
    throw new Error(
      await getApiErrorMessage(
        response,
        "No se pudo crear el turno"
      )
    );
  }

  return response.json();
}


type UpdateAppointmentData = {
  patient_id?: number;
  professional_id?: number;
  service_id?: number | null;
  start_at?: string;
  end_at?: string;
  status?: AppointmentStatus;
  reason?: string | null;
  notes?: string | null;
};


export async function updateAppointment(
  token: string,
  appointmentId: number,
  data: UpdateAppointmentData
): Promise<Appointment> {
  const response = await fetch(
    `${API_URL}/appointments/${appointmentId}`,
    {
      method: "PATCH",

      headers: {
        ...getAuthHeaders(token),
        "Content-Type":
          "application/json",
      },

      body: JSON.stringify(
        data
      ),
    }
  );

  if (!response.ok) {
    throw new Error(
      await getApiErrorMessage(
        response,
        "No se pudo actualizar el turno"
      )
    );
  }

  return response.json();
}


export async function updateAppointmentStatus(
  token: string,
  appointmentId: number,
  status: AppointmentStatus
): Promise<Appointment> {
  return updateAppointment(
    token,
    appointmentId,
    {
      status,
    }
  );
}


export async function deleteAppointment(
  token: string,
  appointmentId: number
): Promise<Appointment> {
  const response = await fetch(
    `${API_URL}/appointments/${appointmentId}`,
    {
      method: "DELETE",
      headers:
        getAuthHeaders(token),
    }
  );

  if (!response.ok) {
    throw new Error(
      await getApiErrorMessage(
        response,
        "No se pudo eliminar el turno"
      )
    );
  }

  return response.json();
}


export async function restoreAppointment(
  token: string,
  appointmentId: number
): Promise<Appointment> {
  const response = await fetch(
    `${API_URL}/appointments/${appointmentId}/restore`,
    {
      method: "POST",
      headers:
        getAuthHeaders(token),
    }
  );

  if (!response.ok) {
    throw new Error(
      await getApiErrorMessage(
        response,
        "No se pudo restaurar el turno"
      )
    );
  }

  return response.json();
}


// --------------------
// PATIENTS
// --------------------

// --------------------
// PATIENTS
// --------------------

export type Patient = {
  id: number;
  first_name?: string;
  last_name?: string;
  name?: string;
  dni?: string | null;
  email?: string | null;
  phone?: string | null;
  active?: boolean;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
};


type GetPatientsParams = {
  q?: string;
  active?: boolean;
  includeDeleted?: boolean;
  page?: number;
  pageSize?: number;
};


export async function getPatients(
  token: string,
  params: GetPatientsParams = {}
): Promise<Patient[]> {
  const query = new URLSearchParams();

  if (params.q?.trim()) {
    query.set(
      "q",
      params.q.trim()
    );
  }

  if (params.active !== undefined) {
    query.set(
      "active",
      String(params.active)
    );
  }

  if (params.includeDeleted) {
    query.set(
      "include_deleted",
      "true"
    );
  }

  query.set(
    "page",
    String(params.page ?? 1)
  );

  query.set(
    "page_size",
    String(params.pageSize ?? 100)
  );

  const response = await fetch(
    `${API_URL}/patients/?${query.toString()}`,
    {
      headers: getAuthHeaders(token),
    }
  );

  if (!response.ok) {
    throw new Error(
      await getApiErrorMessage(
        response,
        "No se pudieron cargar los pacientes"
      )
    );
  }

  const data = await response.json();

  return extractItems<Patient>(data);
}


export type CreatePatientData = {
  first_name: string;
  last_name: string;
  dni?: string | null;
  phone: string;
  email?: string | null;
};


export async function createPatient(
  token: string,
  data: CreatePatientData
): Promise<Patient> {
  const response = await fetch(
    `${API_URL}/patients/`,
    {
      method: "POST",
      headers: {
        ...getAuthHeaders(token),
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
    }
  );

  if (!response.ok) {
    throw new Error(
      await getApiErrorMessage(
        response,
        "No se pudo crear el paciente"
      )
    );
  }

  return response.json();
}


export type UpdatePatientData = {
  first_name?: string;
  last_name?: string;
  dni?: string | null;
  phone?: string;
  email?: string | null;
  active?: boolean;
};


export async function updatePatient(
  token: string,
  patientId: number,
  data: UpdatePatientData
): Promise<Patient> {
  const response = await fetch(
    `${API_URL}/patients/${patientId}`,
    {
      method: "PATCH",
      headers: {
        ...getAuthHeaders(token),
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
    }
  );

  if (!response.ok) {
    throw new Error(
      await getApiErrorMessage(
        response,
        "No se pudo actualizar el paciente"
      )
    );
  }

  return response.json();
}


export async function deletePatient(
  token: string,
  patientId: number
): Promise<Patient> {
  const response = await fetch(
    `${API_URL}/patients/${patientId}`,
    {
      method: "DELETE",
      headers: getAuthHeaders(token),
    }
  );

  if (!response.ok) {
    throw new Error(
      await getApiErrorMessage(
        response,
        "No se pudo eliminar el paciente"
      )
    );
  }

  return response.json();
}


export async function restorePatient(
  token: string,
  patientId: number
): Promise<Patient> {
  const response = await fetch(
    `${API_URL}/patients/${patientId}/restore`,
    {
      method: "POST",
      headers: getAuthHeaders(token),
    }
  );

  if (!response.ok) {
    throw new Error(
      await getApiErrorMessage(
        response,
        "No se pudo restaurar el paciente"
      )
    );
  }

  return response.json();
}


// --------------------
// PROFESSIONALS
// --------------------

export type Professional = {
  id: number;
  first_name?: string;
  last_name?: string;
  name?: string;
  specialty?: string | null;
  license_number?: string | null;
  phone?: string | null;
  email?: string | null;
  active?: boolean;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
};


type GetProfessionalsParams = {
  q?: string;
  active?: boolean;
  specialty?: string;
  includeDeleted?: boolean;
  page?: number;
  pageSize?: number;
};


export async function getProfessionals(
  token: string,
  params: GetProfessionalsParams = {}
): Promise<Professional[]> {
  const query = new URLSearchParams();

  if (params.q?.trim()) {
    query.set(
      "q",
      params.q.trim()
    );
  }

  if (params.active !== undefined) {
    query.set(
      "active",
      String(params.active)
    );
  }

  if (params.specialty?.trim()) {
    query.set(
      "specialty",
      params.specialty.trim()
    );
  }

  if (params.includeDeleted) {
    query.set(
      "include_deleted",
      "true"
    );
  }

  query.set(
    "page",
    String(params.page ?? 1)
  );

  query.set(
    "page_size",
    String(params.pageSize ?? 100)
  );

  const response = await fetch(
    `${API_URL}/professionals/?${query.toString()}`,
    {
      headers: getAuthHeaders(token),
    }
  );

  if (!response.ok) {
    throw new Error(
      await getApiErrorMessage(
        response,
        "No se pudieron cargar los profesionales"
      )
    );
  }

  const data = await response.json();

  return extractItems<Professional>(data);
}


export type CreateProfessionalData = {
  first_name: string;
  last_name: string;
  specialty?: string | null;
  license_number?: string | null;
  phone?: string | null;
  email?: string | null;
};


export async function createProfessional(
  token: string,
  data: CreateProfessionalData
): Promise<Professional> {
  const response = await fetch(
    `${API_URL}/professionals/`,
    {
      method: "POST",

      headers: {
        ...getAuthHeaders(token),
        "Content-Type": "application/json",
      },

      body: JSON.stringify(data),
    }
  );

  if (!response.ok) {
    throw new Error(
      await getApiErrorMessage(
        response,
        "No se pudo crear el profesional"
      )
    );
  }

  return response.json();
}


export type UpdateProfessionalData = {
  first_name?: string;
  last_name?: string;
  specialty?: string | null;
  license_number?: string | null;
  phone?: string | null;
  email?: string | null;
  active?: boolean;
};


export async function updateProfessional(
  token: string,
  professionalId: number,
  data: UpdateProfessionalData
): Promise<Professional> {
  const response = await fetch(
    `${API_URL}/professionals/${professionalId}`,
    {
      method: "PATCH",

      headers: {
        ...getAuthHeaders(token),
        "Content-Type": "application/json",
      },

      body: JSON.stringify(data),
    }
  );

  if (!response.ok) {
    throw new Error(
      await getApiErrorMessage(
        response,
        "No se pudo actualizar el profesional"
      )
    );
  }

  return response.json();
}


export async function deleteProfessional(
  token: string,
  professionalId: number
): Promise<Professional> {
  const response = await fetch(
    `${API_URL}/professionals/${professionalId}`,
    {
      method: "DELETE",
      headers: getAuthHeaders(token),
    }
  );

  if (!response.ok) {
    throw new Error(
      await getApiErrorMessage(
        response,
        "No se pudo eliminar el profesional"
      )
    );
  }

  return response.json();
}


export async function restoreProfessional(
  token: string,
  professionalId: number
): Promise<Professional> {
  const response = await fetch(
    `${API_URL}/professionals/${professionalId}/restore`,
    {
      method: "POST",
      headers: getAuthHeaders(token),
    }
  );

  if (!response.ok) {
    throw new Error(
      await getApiErrorMessage(
        response,
        "No se pudo restaurar el profesional"
      )
    );
  }

  return response.json();
}


// --------------------
// SERVICES
// --------------------

export type ServicePrice = {
  id: number;
  service_id: number;
  amount: number | string;
  valid_from: string;
  valid_until: string | null;
  created_at: string;
};


export type Service = {
  id: number;
  name: string;
  description?: string | null;
  estimated_duration_minutes?: number;
  active?: boolean;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
  prices?: ServicePrice[];
};


type GetServicesParams = {
  q?: string;
  active?: boolean;
  includeDeleted?: boolean;
  page?: number;
  pageSize?: number;
};


export async function getServices(
  token: string,
  params: GetServicesParams = {}
): Promise<Service[]> {
  const query = new URLSearchParams();

  if (params.q?.trim()) {
    query.set(
      "q",
      params.q.trim()
    );
  }

  if (params.active !== undefined) {
    query.set(
      "active",
      String(params.active)
    );
  }

  if (params.includeDeleted) {
    query.set(
      "include_deleted",
      "true"
    );
  }

  query.set(
    "page",
    String(params.page ?? 1)
  );

  query.set(
    "page_size",
    String(params.pageSize ?? 100)
  );

  const response = await fetch(
    `${API_URL}/services/?${query.toString()}`,
    {
      headers: getAuthHeaders(token),
    }
  );

  if (!response.ok) {
    throw new Error(
      await getApiErrorMessage(
        response,
        "No se pudieron cargar los servicios"
      )
    );
  }

  const data = await response.json();

  return extractItems<Service>(data);
}


export type CreateServiceData = {
  name: string;
  description?: string | null;
  estimated_duration_minutes: number;
  initial_price: number;
};


export async function createService(
  token: string,
  data: CreateServiceData
): Promise<Service> {
  const response = await fetch(
    `${API_URL}/services/`,
    {
      method: "POST",

      headers: {
        ...getAuthHeaders(token),
        "Content-Type": "application/json",
      },

      body: JSON.stringify(data),
    }
  );

  if (!response.ok) {
    throw new Error(
      await getApiErrorMessage(
        response,
        "No se pudo crear el servicio"
      )
    );
  }

  return response.json();
}


export type UpdateServiceData = {
  name?: string;
  description?: string | null;
  estimated_duration_minutes?: number;
  active?: boolean;
};


export async function updateService(
  token: string,
  serviceId: number,
  data: UpdateServiceData
): Promise<Service> {
  const response = await fetch(
    `${API_URL}/services/${serviceId}`,
    {
      method: "PATCH",

      headers: {
        ...getAuthHeaders(token),
        "Content-Type": "application/json",
      },

      body: JSON.stringify(data),
    }
  );

  if (!response.ok) {
    throw new Error(
      await getApiErrorMessage(
        response,
        "No se pudo actualizar el servicio"
      )
    );
  }

  return response.json();
}


export async function deleteService(
  token: string,
  serviceId: number
): Promise<Service> {
  const response = await fetch(
    `${API_URL}/services/${serviceId}`,
    {
      method: "DELETE",
      headers: getAuthHeaders(token),
    }
  );

  if (!response.ok) {
    throw new Error(
      await getApiErrorMessage(
        response,
        "No se pudo eliminar el servicio"
      )
    );
  }

  return response.json();
}


export async function restoreService(
  token: string,
  serviceId: number
): Promise<Service> {
  const response = await fetch(
    `${API_URL}/services/${serviceId}/restore`,
    {
      method: "POST",
      headers: getAuthHeaders(token),
    }
  );

  if (!response.ok) {
    throw new Error(
      await getApiErrorMessage(
        response,
        "No se pudo restaurar el servicio"
      )
    );
  }

  return response.json();
}


export async function changeServicePrice(
  token: string,
  serviceId: number,
  amount: number
): Promise<Service> {
  const response = await fetch(
    `${API_URL}/services/${serviceId}/prices`,
    {
      method: "POST",

      headers: {
        ...getAuthHeaders(token),
        "Content-Type": "application/json",
      },

      body: JSON.stringify({
        amount,
      }),
    }
  );

  if (!response.ok) {
    throw new Error(
      await getApiErrorMessage(
        response,
        "No se pudo cambiar el precio"
      )
    );
  }

  return response.json();
}


// --------------------
// AVAILABILITY
// --------------------

export type AvailabilitySlot = {
  start_at: string;
  end_at: string;
};


export type AvailabilityResponse = {
  professional_id: number;
  date: string;
  duration_minutes: number;
  slot_step_minutes: number;
  slots: AvailabilitySlot[];
};


type GetAvailabilityParams = {
  professionalId: number;
  date: string;
  durationMinutes: number;
  slotStepMinutes?: number;
};


export async function getAvailability(
  token: string,
  params: GetAvailabilityParams
): Promise<AvailabilityResponse> {
  const query =
    new URLSearchParams({
      target_date:
        params.date,

      duration_minutes:
        String(
          params.durationMinutes
        ),

      slot_step_minutes:
        String(
          params.slotStepMinutes ??
            30
        ),
    });

  const response = await fetch(
    `${API_URL}/availability/professionals/${params.professionalId}/slots?${query.toString()}`,
    {
      headers:
        getAuthHeaders(token),
    }
  );

  if (!response.ok) {
    throw new Error(
      await getApiErrorMessage(
        response,
        "No se pudo consultar la disponibilidad"
      )
    );
  }

  return response.json();
}

// --------------------
// PROFESSIONAL SCHEDULE
// --------------------

export type WorkingHours = {
  id: number;
  professional_id: number;
  weekday: number;
  start_time: string;
  end_time: string;
  active: boolean;
  created_at: string;
  updated_at: string;
};


export type CreateWorkingHoursData = {
  weekday: number;
  start_time: string;
  end_time: string;
  active?: boolean;
};


export type UpdateWorkingHoursData = {
  weekday?: number;
  start_time?: string;
  end_time?: string;
  active?: boolean;
};


export async function getWorkingHours(
  token: string,
  professionalId: number
): Promise<WorkingHours[]> {
  const response = await fetch(
    `${API_URL}/availability/professionals/${professionalId}/working-hours`,
    {
      headers: getAuthHeaders(token),
    }
  );

  if (!response.ok) {
    throw new Error(
      await getApiErrorMessage(
        response,
        "No se pudieron cargar los horarios"
      )
    );
  }

  return response.json();
}


export async function createWorkingHours(
  token: string,
  professionalId: number,
  data: CreateWorkingHoursData
): Promise<WorkingHours> {
  const response = await fetch(
    `${API_URL}/availability/professionals/${professionalId}/working-hours`,
    {
      method: "POST",

      headers: {
        ...getAuthHeaders(token),
        "Content-Type": "application/json",
      },

      body: JSON.stringify(data),
    }
  );

  if (!response.ok) {
    throw new Error(
      await getApiErrorMessage(
        response,
        "No se pudo crear el horario"
      )
    );
  }

  return response.json();
}


export async function updateWorkingHours(
  token: string,
  workingHoursId: number,
  data: UpdateWorkingHoursData
): Promise<WorkingHours> {
  const response = await fetch(
    `${API_URL}/availability/working-hours/${workingHoursId}`,
    {
      method: "PATCH",

      headers: {
        ...getAuthHeaders(token),
        "Content-Type": "application/json",
      },

      body: JSON.stringify(data),
    }
  );

  if (!response.ok) {
    throw new Error(
      await getApiErrorMessage(
        response,
        "No se pudo actualizar el horario"
      )
    );
  }

  return response.json();
}


export type TimeOff = {
  id: number;
  professional_id: number;
  start_at: string;
  end_at: string;
  reason: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};


export type CreateTimeOffData = {
  start_at: string;
  end_at: string;
  reason?: string | null;
};


export async function getTimeOff(
  token: string,
  professionalId: number
): Promise<TimeOff[]> {
  const response = await fetch(
    `${API_URL}/availability/professionals/${professionalId}/time-off`,
    {
      headers: getAuthHeaders(token),
    }
  );

  if (!response.ok) {
    throw new Error(
      await getApiErrorMessage(
        response,
        "No se pudieron cargar las ausencias"
      )
    );
  }

  return response.json();
}


export async function createTimeOff(
  token: string,
  professionalId: number,
  data: CreateTimeOffData
): Promise<TimeOff> {
  const response = await fetch(
    `${API_URL}/availability/professionals/${professionalId}/time-off`,
    {
      method: "POST",

      headers: {
        ...getAuthHeaders(token),
        "Content-Type": "application/json",
      },

      body: JSON.stringify(data),
    }
  );

  if (!response.ok) {
    throw new Error(
      await getApiErrorMessage(
        response,
        "No se pudo crear la ausencia"
      )
    );
  }

  return response.json();
}


export async function deleteTimeOff(
  token: string,
  timeOffId: number
): Promise<TimeOff> {
  const response = await fetch(
    `${API_URL}/availability/time-off/${timeOffId}`,
    {
      method: "DELETE",
      headers: getAuthHeaders(token),
    }
  );

  if (!response.ok) {
    throw new Error(
      await getApiErrorMessage(
        response,
        "No se pudo eliminar la ausencia"
      )
    );
  }

  return response.json();
}

// --------------------
// USERS
// --------------------

export type UserRole =
  | "admin"
  | "secretary"
  | "professional"
  | "patient";


export type AppUser = {
  id: number;
  email: string;
  role: UserRole;
  active: boolean;
  created_at: string;
  updated_at: string;
};


type GetUsersParams = {
  q?: string;
  role?: UserRole;
  active?: boolean;
  page?: number;
  pageSize?: number;
};


export async function getUsers(
  token: string,
  params: GetUsersParams = {}
): Promise<AppUser[]> {
  const query =
    new URLSearchParams();

  if (params.q?.trim()) {
    query.set(
      "q",
      params.q.trim()
    );
  }

  if (params.role) {
    query.set(
      "role",
      params.role
    );
  }

  if (
    params.active !==
    undefined
  ) {
    query.set(
      "active",
      String(
        params.active
      )
    );
  }

  query.set(
    "page",
    String(
      params.page ?? 1
    )
  );

  query.set(
    "page_size",
    String(
      params.pageSize ?? 100
    )
  );

  const response =
    await fetch(
      `${API_URL}/users/?${query.toString()}`,
      {
        headers:
          getAuthHeaders(
            token
          ),
      }
    );

  if (!response.ok) {
    throw new Error(
      await getApiErrorMessage(
        response,
        "No se pudieron cargar los usuarios"
      )
    );
  }

  const data =
    await response.json();

  return data.items ?? [];
}


export type CreateUserData = {
  email: string;
  password: string;
  role: UserRole;
};


export async function createUser(
  token: string,
  data: CreateUserData
): Promise<AppUser> {
  const response =
    await fetch(
      `${API_URL}/users/`,
      {
        method: "POST",

        headers: {
          ...getAuthHeaders(
            token
          ),

          "Content-Type":
            "application/json",
        },

        body:
          JSON.stringify(
            data
          ),
      }
    );

  if (!response.ok) {
    throw new Error(
      await getApiErrorMessage(
        response,
        "No se pudo crear el usuario"
      )
    );
  }

  return response.json();
}


export type UpdateUserData = {
  email?: string;
  role?: UserRole;
  active?: boolean;
};


export async function updateUser(
  token: string,
  userId: number,
  data: UpdateUserData
): Promise<AppUser> {
  const response =
    await fetch(
      `${API_URL}/users/${userId}`,
      {
        method: "PATCH",

        headers: {
          ...getAuthHeaders(
            token
          ),

          "Content-Type":
            "application/json",
        },

        body:
          JSON.stringify(
            data
          ),
      }
    );

  if (!response.ok) {
    throw new Error(
      await getApiErrorMessage(
        response,
        "No se pudo actualizar el usuario"
      )
    );
  }

  return response.json();
}

// --------------------
// AI RECEPTION
// --------------------

export type AIReceptionIntent =
  | "book_appointment"
  | "reschedule_appointment"
  | "cancel_appointment"
  | "general_question"
  | "other";


export type AITimePreference =
  | "morning"
  | "afternoon"
  | "evening"
  | "any";


export type AIReceptionResult = {
  intent: AIReceptionIntent;

  service_id: number | null;
  professional_id: number | null;

  target_date: string | null;

  time_preference: AITimePreference;

  needs_clarification: boolean;

  clarification_question:
    string | null;

  summary: string;

  confidence: number;

  service_name:
    string | null;

  professional_name:
    string | null;

  duration_minutes:
    number | null; 
 
  professional_preference:
    | "specific"
    | "any"
    | "unknown";
};


export async function interpretAIReception(
  token: string,
  message: string,
  history: string[] = []
): Promise<AIReceptionResult> {
  const response =
    await fetch(
      `${API_URL}/ai-reception/interpret`,
      {
        method: "POST",

        headers: {
          ...getAuthHeaders(
            token
          ),

          "Content-Type":
            "application/json",
        },

        body:
          JSON.stringify({
            message, history,
          }),
      }
    );

  if (!response.ok) {
    throw new Error(
      await getApiErrorMessage(
        response,
        "No se pudo interpretar el mensaje"
      )
    );
  }

  return response.json();
}
export type ActivityDay = {date:string;recovered:number;recovered_attended:number} & Record<AppointmentStatus,number>;

export async function getActivityReport(token:string,start:string,end:string): Promise<{timezone:string;days:ActivityDay[]}> {
  const query = new URLSearchParams({start,end});
  const response = await fetch(API_URL + "/reports/activity?" + query, {headers:getAuthHeaders(token), cache:"no-store"});
  if (!response.ok) throw new Error(await getApiErrorMessage(response,"No se pudo cargar el informe."));
  return response.json();
}

export async function receptionRequest<T>(path:string, body?:unknown):Promise<T> {
  return staffRequest<T>("/reception"+path,body);
}

export async function staffRequest<T>(path:string, body?:unknown):Promise<T> {
  const token=sessionStorage.getItem("odontobot_access_token");
  if (!token) throw new Error("Ingresá nuevamente al consultorio.");
  const response=await fetch(API_URL+path,{
    method:body===undefined?"GET":"POST",cache:"no-store",
    headers:{...getAuthHeaders(token),"Content-Type":"application/json"},
    body:body===undefined?undefined:JSON.stringify(body),
  });
  if (!response.ok) throw new Error(await getApiErrorMessage(response,"No se pudo completar la operación."));
  return response.json();
}

export type PatientAnswer="confirm"|"change"|"cancel";
export type PatientPreview={start:string;professional:string;timezone:string;answer:PatientAnswer|null;cancelled:boolean};

export async function patientReminder<T>(token:string,action?:PatientAnswer):Promise<T>{
  const response=await fetch(API_URL+"/patient-reminder",{
    method:action?"POST":"GET",cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer",
    headers:{"X-Reminder":token,...(action?{"Content-Type":"application/json"}:{})},
    body:action?JSON.stringify({action}):undefined,
  });
  if(!response.ok)throw new Error(await getApiErrorMessage(response,"No se pudo consultar el turno."));
  return response.json();
}

export async function clinicalFile(path:string,file?:File):Promise<Blob> {
  const token=sessionStorage.getItem("odontobot_access_token");
  if (!token) throw new Error("Ingresá nuevamente.");
  const response=await fetch(API_URL+path,{method:file?"POST":"GET",headers:getAuthHeaders(token),
    body:file,cache:"no-store"});
  if(!response.ok) throw new Error(await getApiErrorMessage(response,"Estudio no disponible."));
  return response.blob();
}
