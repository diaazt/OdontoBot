"use client";

import {
  FormEvent,
  useEffect,
  useState,
} from "react";

import {
  createUser,
  updateUser,
} from "@/lib/api";

import type {
  AppUser,
  UserRole,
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

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select";


type UserDialogProps = {
  open: boolean;

  onOpenChange: (
    open: boolean
  ) => void;

  token: string;

  user?: AppUser | null;

  onSaved: (
    user: AppUser
  ) => void;
};


function getRoleLabel(
  role: UserRole
) {
  const labels = {
    patient: "Paciente",
    admin:
      "Administrador",

    secretary:
      "Secretaría",

    professional:
      "Profesional",
  };

  return labels[role];
}


export default function UserDialog({
  open,
  onOpenChange,
  token,
  user,
  onSaved,
}: UserDialogProps) {
  const [
    email,
    setEmail,
  ] = useState("");

  const [
    password,
    setPassword,
  ] = useState("");

  const [
    role,
    setRole,
  ] =
    useState<UserRole>(
      "secretary"
    );

  const [
    saving,
    setSaving,
  ] = useState(false);

  const [
    error,
    setError,
  ] = useState("");


  const editing =
    Boolean(user);


  useEffect(() => {
    if (!open) {
      return;
    }

    setEmail(
      user?.email ?? ""
    );

    setPassword("");

    setRole(
      user?.role ??
        "secretary"
    );

    setError("");
  }, [
    open,
    user,
  ]);


  async function handleSubmit(
    event:
      FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!token) {
      return;
    }

    if (
      !editing &&
      password.length < 8
    ) {
      setError(
        "La contraseña debe tener al menos 8 caracteres."
      );

      return;
    }

    setSaving(true);
    setError("");

    try {
      let savedUser:
        AppUser;

      if (
        editing &&
        user
      ) {
        savedUser =
          await updateUser(
            token,
            user.id,
            {
              email,
              role,
            }
          );
      } else {
        savedUser =
          await createUser(
            token,
            {
              email,
              password,
              role,
            }
          );
      }

      onSaved(
        savedUser
      );

      onOpenChange(
        false
      );
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "No se pudo guardar el usuario"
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
              ? "Editar usuario"
              : "Nuevo usuario"}
          </DialogTitle>

          <DialogDescription>
            {editing
              ? "Modificá el email o el rol de acceso."
              : "Creá una cuenta para acceder a OdontoBot."}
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


          <div className="space-y-2">

            <Label htmlFor="user-email">
              Email
            </Label>

            <Input
              id="user-email"
              type="email"
              value={email}
              onChange={(
                event
              ) =>
                setEmail(
                  event.target.value
                )
              }
              placeholder="usuario@clinica.com"
              required
            />

          </div>


          {!editing && (
            <div className="space-y-2">

              <Label htmlFor="user-password">
                Contraseña
              </Label>

              <Input
                id="user-password"
                type="password"
                value={
                  password
                }
                onChange={(
                  event
                ) =>
                  setPassword(
                    event.target.value
                  )
                }
                placeholder="Mínimo 8 caracteres"
                minLength={8}
                required
              />

              <p className="text-xs text-zinc-500">
                Esta contraseña se utilizará para iniciar sesión.
              </p>

            </div>
          )}


          <div className="space-y-2">

            <Label>
              Rol
            </Label>

            <Select
              value={role}
              onValueChange={(
                value
              ) => {
                if (!value) {
                  return;
                }

                setRole(
                  value as UserRole
                );
              }}
            >
              <SelectTrigger className="w-full border-zinc-200 bg-white text-zinc-950">

                <span>
                  {getRoleLabel(
                    role
                  )}
                </span>

              </SelectTrigger>


              <SelectContent
                alignItemWithTrigger={
                  false
                }
                sideOffset={6}
              >

                <SelectItem value="admin">
                  Administrador
                </SelectItem>

                <SelectItem value="secretary">
                  Secretaría
                </SelectItem>

                <SelectItem value="patient">Paciente</SelectItem>
                <SelectItem value="professional">
                  Profesional
                </SelectItem>

              </SelectContent>

            </Select>


            <p className="text-xs text-zinc-500">
              El rol determina qué áreas del sistema puede utilizar la cuenta.
            </p>

          </div>


          {editing && (
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-sm text-zinc-500">
              El cambio de contraseña no está incluido en esta versión. La cuenta puede editarse o desactivarse sin eliminarla.
            </div>
          )}


          <DialogFooter>

            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() =>
                onOpenChange(
                  false
                )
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
                  : "Crear usuario"}
            </Button>

          </DialogFooter>

        </form>

      </DialogContent>
    </Dialog>
  );
}