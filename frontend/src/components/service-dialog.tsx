"use client";

import {
  FormEvent,
  useEffect,
  useState,
} from "react";

import {
  createService,
  updateService,
} from "@/lib/api";

import type {
  Service,
} from "@/lib/api";

import { Button } from "@/components/ui/button";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";


type ServiceDialogProps = {
  open: boolean;

  onOpenChange: (
    open: boolean
  ) => void;

  token: string;

  service?: Service | null;

  onSaved: (
    service: Service
  ) => void;
};


export default function ServiceDialog({
  open,
  onOpenChange,
  token,
  service,
  onSaved,
}: ServiceDialogProps) {
  const [
    name,
    setName,
  ] = useState("");

  const [
    description,
    setDescription,
  ] = useState("");

  const [
    duration,
    setDuration,
  ] = useState("30");

  const [
    initialPrice,
    setInitialPrice,
  ] = useState("");

  const [
    saving,
    setSaving,
  ] = useState(false);

  const [
    error,
    setError,
  ] = useState("");


  const editing =
    Boolean(service);


  useEffect(() => {
    if (!open) {
      return;
    }

    setName(
      service?.name ?? ""
    );

    setDescription(
      service?.description ?? ""
    );

    setDuration(
      String(
        service?.estimated_duration_minutes ??
          30
      )
    );

    setInitialPrice("");

    setError("");
  }, [
    open,
    service,
  ]);


  async function handleSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!token) {
      return;
    }

    const durationNumber =
      Number(duration);

    if (
      !Number.isFinite(
        durationNumber
      ) ||
      durationNumber < 5 ||
      durationNumber % 5 !== 0
    ) {
      setError(
        "La duración debe ser un múltiplo de 5 minutos."
      );

      return;
    }

    setSaving(true);
    setError("");

    try {
      let savedService: Service;

      if (
        editing &&
        service
      ) {
        savedService =
          await updateService(
            token,
            service.id,
            {
              name,
              description:
                description.trim() ||
                null,

              estimated_duration_minutes:
                durationNumber,
            }
          );
      } else {
        const priceNumber =
          Number(initialPrice);

        if (
          !Number.isFinite(
            priceNumber
          ) ||
          priceNumber < 0
        ) {
          throw new Error(
            "Ingresá un precio inicial válido."
          );
        }

        savedService =
          await createService(
            token,
            {
              name,
              description:
                description.trim() ||
                null,

              estimated_duration_minutes:
                durationNumber,

              initial_price:
                priceNumber,
            }
          );
      }

      onSaved(
        savedService
      );

      onOpenChange(
        false
      );
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "No se pudo guardar el servicio"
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
              ? "Editar servicio"
              : "Nuevo servicio"}
          </DialogTitle>

          <DialogDescription>
            {editing
              ? "Actualizá la información del servicio."
              : "Creá un tratamiento o prestación para la agenda."}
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

            <Label htmlFor="service-name">
              Nombre
            </Label>

            <Input
              id="service-name"
              value={name}
              onChange={(
                event
              ) =>
                setName(
                  event.target.value
                )
              }
              placeholder="Limpieza"
              required
            />

          </div>


          <div className="space-y-2">

            <Label htmlFor="service-description">
              Descripción
            </Label>

            <Input
              id="service-description"
              value={description}
              onChange={(
                event
              ) =>
                setDescription(
                  event.target.value
                )
              }
              placeholder="Limpieza dental general"
            />

          </div>


          <div className="space-y-2">

            <Label htmlFor="service-duration">
              Duración estimada
            </Label>

            <Input
              id="service-duration"
              type="number"
              min="5"
              step="5"
              value={duration}
              onChange={(
                event
              ) =>
                setDuration(
                  event.target.value
                )
              }
              required
            />

            <p className="text-xs text-zinc-500">
              En minutos, de 5 en 5. Ej: 30, 45, 60, 90.
            </p>

          </div>


          {!editing && (
            <div className="space-y-2">

              <Label htmlFor="service-price">
                Precio inicial
              </Label>

              <Input
                id="service-price"
                type="number"
                min="0"
                step="0.01"
                value={
                  initialPrice
                }
                onChange={(
                  event
                ) =>
                  setInitialPrice(
                    event.target.value
                  )
                }
                placeholder="25000"
                required
              />

            </div>
          )}


          {editing && (
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-sm text-zinc-500">
              El precio se modifica por separado para conservar su historial.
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
                  : "Crear servicio"}
            </Button>

          </DialogFooter>

        </form>

      </DialogContent>
    </Dialog>
  );
}