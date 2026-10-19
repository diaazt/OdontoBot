"use client";

import {
  FormEvent,
  useEffect,
  useState,
} from "react";

import {
  createPatient,
  updatePatient,
} from "@/lib/api";

import type {
  Patient,
} from "@/lib/api";

import {
  Button,
} from "@/components/ui/button";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import {
  Input,
} from "@/components/ui/input";

import {
  Label,
} from "@/components/ui/label";


type PatientDialogProps = {
  open: boolean;
  onOpenChange: (
    open: boolean
  ) => void;

  token: string;

  patient?: Patient | null;

  onSaved: (
    patient: Patient
  ) => void;
};


export default function PatientDialog({
  open,
  onOpenChange,
  token,
  patient,
  onSaved,
}: PatientDialogProps) {
  const [
    firstName,
    setFirstName,
  ] = useState("");

  const [
    lastName,
    setLastName,
  ] = useState("");

  const [
    dni,
    setDni,
  ] = useState("");

  const [
    phone,
    setPhone,
  ] = useState("");

  const [
    email,
    setEmail,
  ] = useState("");

  const [
    saving,
    setSaving,
  ] = useState(false);

  const [
    error,
    setError,
  ] = useState("");


  const editing = Boolean(
    patient
  );


  useEffect(() => {
    if (!open) {
      return;
    }

    setFirstName(
      patient?.first_name ??
        ""
    );

    setLastName(
      patient?.last_name ??
        ""
    );

    setDni(
      patient?.dni ??
        ""
    );

    setPhone(
      patient?.phone ??
        ""
    );

    setEmail(
      patient?.email ??
        ""
    );

    setError("");
  }, [
    open,
    patient,
  ]);


  async function handleSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!token) {
      return;
    }

    setSaving(true);
    setError("");

    try {
      let savedPatient: Patient;

      if (
        editing &&
        patient
      ) {
        savedPatient =
          await updatePatient(
            token,
            patient.id,
            {
              first_name:
                firstName,
              last_name:
                lastName,
              dni:
                dni.trim() ||
                null,
              phone,
              email:
                email.trim() ||
                null,
            }
          );
      } else {
        savedPatient =
          await createPatient(
            token,
            {
              first_name:
                firstName,
              last_name:
                lastName,
              dni:
                dni.trim() ||
                null,
              phone,
              email:
                email.trim() ||
                null,
            }
          );
      }

      onSaved(
        savedPatient
      );

      onOpenChange(
        false
      );
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "No se pudo guardar el paciente"
      );
    } finally {
      setSaving(
        false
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
      <DialogContent className="border-zinc-200 bg-white text-zinc-950 sm:max-w-lg">

        <DialogHeader>
          <DialogTitle>
            {editing
              ? "Editar paciente"
              : "Nuevo paciente"}
          </DialogTitle>

          <DialogDescription>
            {editing
              ? "Actualizá los datos del paciente."
              : "Registrá un nuevo paciente en la clínica."}
          </DialogDescription>
        </DialogHeader>


        <form
          onSubmit={
            handleSubmit
          }
          className="space-y-5"
        >

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {error}
            </div>
          )}


          <div className="grid gap-4 sm:grid-cols-2">

            <div className="space-y-2">
              <Label htmlFor="patient-first-name">
                Nombre
              </Label>

              <Input
                id="patient-first-name"
                value={
                  firstName
                }
                onChange={(
                  event
                ) =>
                  setFirstName(
                    event.target.value
                  )
                }
                placeholder="Carlos"
                required
              />
            </div>


            <div className="space-y-2">
              <Label htmlFor="patient-last-name">
                Apellido
              </Label>

              <Input
                id="patient-last-name"
                value={
                  lastName
                }
                onChange={(
                  event
                ) =>
                  setLastName(
                    event.target.value
                  )
                }
                placeholder="Pérez"
                required
              />
            </div>

          </div>


          <div className="space-y-2">
            <Label htmlFor="patient-dni">
              DNI
            </Label>

            <Input
              id="patient-dni"
              value={dni}
              onChange={(
                event
              ) =>
                setDni(
                  event.target.value
                )
              }
              placeholder="40.123.456"
              inputMode="numeric"
            />

            <p className="text-xs text-zinc-500">
              Opcional. Puede escribirse con o sin puntos.
            </p>
          </div>


          <div className="space-y-2">
            <Label htmlFor="patient-phone">
              Teléfono
            </Label>

            <Input
              id="patient-phone"
              value={phone}
              onChange={(
                event
              ) =>
                setPhone(
                  event.target.value
                )
              }
              placeholder="+5491112345678"
              required
            />

            <p className="text-xs text-zinc-500">
              Usá formato internacional, por ejemplo +5491112345678.
            </p>
          </div>


          <div className="space-y-2">
            <Label htmlFor="patient-email">
              Email
            </Label>

            <Input
              id="patient-email"
              type="email"
              value={email}
              onChange={(
                event
              ) =>
                setEmail(
                  event.target.value
                )
              }
              placeholder="paciente@email.com"
            />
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
              disabled={
                saving
              }
            >
              Cancelar
            </Button>


            <Button
              type="submit"
              disabled={
                saving
              }
              className="bg-zinc-950 text-white hover:bg-zinc-800"
            >
              {saving
                ? "Guardando..."
                : editing
                  ? "Guardar cambios"
                  : "Crear paciente"}
            </Button>

          </DialogFooter>

        </form>

      </DialogContent>
    </Dialog>
  );
}