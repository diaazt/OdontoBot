"use client";

import {
  FormEvent,
  useEffect,
  useState,
} from "react";

import {
  createProfessional,
  updateProfessional,
} from "@/lib/api";

import type {
  Professional,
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


type ProfessionalDialogProps = {
  open: boolean;

  onOpenChange: (
    open: boolean
  ) => void;

  token: string;

  professional?: Professional | null;

  onSaved: (
    professional: Professional
  ) => void;
};


export default function ProfessionalDialog({
  open,
  onOpenChange,
  token,
  professional,
  onSaved,
}: ProfessionalDialogProps) {
  const [
    firstName,
    setFirstName,
  ] = useState("");

  const [
    lastName,
    setLastName,
  ] = useState("");

  const [
    specialty,
    setSpecialty,
  ] = useState("");

  const [
    licenseNumber,
    setLicenseNumber,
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
    professional
  );


  useEffect(() => {
    if (!open) {
      return;
    }

    setFirstName(
      professional?.first_name ??
        ""
    );

    setLastName(
      professional?.last_name ??
        ""
    );

    setSpecialty(
      professional?.specialty ??
        ""
    );

    setLicenseNumber(
      professional?.license_number ??
        ""
    );

    setPhone(
      professional?.phone ??
        ""
    );

    setEmail(
      professional?.email ??
        ""
    );

    setError("");
  }, [
    open,
    professional,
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
      let savedProfessional: Professional;

      const data = {
        first_name: firstName,
        last_name: lastName,

        specialty:
          specialty.trim() ||
          null,

        license_number:
          licenseNumber.trim() ||
          null,

        phone:
          phone.trim() ||
          null,

        email:
          email.trim() ||
          null,
      };

      if (
        editing &&
        professional
      ) {
        savedProfessional =
          await updateProfessional(
            token,
            professional.id,
            data
          );
      } else {
        savedProfessional =
          await createProfessional(
            token,
            data
          );
      }

      onSaved(
        savedProfessional
      );

      onOpenChange(
        false
      );
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "No se pudo guardar el profesional"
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
      <DialogContent className="border-zinc-200 bg-white text-zinc-950 sm:max-w-lg">

        <DialogHeader>

          <DialogTitle>
            {editing
              ? "Editar profesional"
              : "Nuevo profesional"}
          </DialogTitle>

          <DialogDescription>
            {editing
              ? "Actualizá los datos del profesional."
              : "Registrá un profesional de la clínica."}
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

              <Label htmlFor="professional-first-name">
                Nombre
              </Label>

              <Input
                id="professional-first-name"
                value={firstName}
                onChange={(
                  event
                ) =>
                  setFirstName(
                    event.target.value
                  )
                }
                placeholder="Juan"
                required
              />

            </div>


            <div className="space-y-2">

              <Label htmlFor="professional-last-name">
                Apellido
              </Label>

              <Input
                id="professional-last-name"
                value={lastName}
                onChange={(
                  event
                ) =>
                  setLastName(
                    event.target.value
                  )
                }
                placeholder="Loccisano"
                required
              />

            </div>

          </div>


          <div className="space-y-2">

            <Label htmlFor="professional-specialty">
              Especialidad
            </Label>

            <Input
              id="professional-specialty"
              value={specialty}
              onChange={(
                event
              ) =>
                setSpecialty(
                  event.target.value
                )
              }
              placeholder="Odontología general"
            />

          </div>


          <div className="space-y-2">

            <Label htmlFor="professional-license">
              Matrícula
            </Label>

            <Input
              id="professional-license"
              value={licenseNumber}
              onChange={(
                event
              ) =>
                setLicenseNumber(
                  event.target.value
                )
              }
              placeholder="MN 12345"
            />

          </div>


          <div className="space-y-2">

            <Label htmlFor="professional-phone">
              Teléfono
            </Label>

            <Input
              id="professional-phone"
              value={phone}
              onChange={(
                event
              ) =>
                setPhone(
                  event.target.value
                )
              }
              placeholder="+5491112345678"
            />

            <p className="text-xs text-zinc-500">
              Si cargás teléfono, usá formato internacional.
            </p>

          </div>


          <div className="space-y-2">

            <Label htmlFor="professional-email">
              Email
            </Label>

            <Input
              id="professional-email"
              type="email"
              value={email}
              onChange={(
                event
              ) =>
                setEmail(
                  event.target.value
                )
              }
              placeholder="profesional@clinica.com"
            />

          </div>


          <DialogFooter>

            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() =>
                onOpenChange(false)
              }
            >
              Cancelar
            </Button>


            <Button
              type="submit"
              disabled={saving}
              className="bg-zinc-950 text-white hover:bg-zinc-800"
            >
              {saving
                ? "Guardando..."
                : editing
                  ? "Guardar cambios"
                  : "Crear profesional"}
            </Button>

          </DialogFooter>

        </form>

      </DialogContent>
    </Dialog>
  );
}