"use client";

import {
  FormEvent,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  BadgeDollarSign,
  History,
} from "lucide-react";

import {
  changeServicePrice,
} from "@/lib/api";

import type {
  Service,
  ServicePrice,
} from "@/lib/api";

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


type ServicePriceDialogProps = {
  open: boolean;

  onOpenChange: (
    open: boolean
  ) => void;

  token: string;

  service: Service | null;

  onChanged: (
    service: Service
  ) => void;
};


function formatPrice(
  amount: number | string
) {
  const value =
    Number(amount);

  if (
    !Number.isFinite(value)
  ) {
    return "—";
  }

  return new Intl.NumberFormat(
    "es-AR",
    {
      style: "currency",
      currency: "ARS",
      maximumFractionDigits: 0,
    }
  ).format(value);
}


function formatDate(
  value: string
) {
  return new Intl.DateTimeFormat(
    "es-AR",
    {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }
  ).format(
    new Date(value)
  );
}


function getCurrentPrice(
  prices?: ServicePrice[]
) {
  return prices?.find(
    (price) =>
      price.valid_until === null
  );
}


export default function ServicePriceDialog({
  open,
  onOpenChange,
  token,
  service,
  onChanged,
}: ServicePriceDialogProps) {
  const [
    amount,
    setAmount,
  ] = useState("");

  const [
    saving,
    setSaving,
  ] = useState(false);

  const [
    error,
    setError,
  ] = useState("");


  useEffect(() => {
    if (!open) {
      return;
    }

    setAmount("");
    setError("");
  }, [open, service]);


  const sortedPrices =
    useMemo(
      () =>
        [
          ...(service?.prices ??
            []),
        ].sort(
          (a, b) =>
            new Date(
              b.valid_from
            ).getTime() -
            new Date(
              a.valid_from
            ).getTime()
        ),
      [service]
    );


  const currentPrice =
    getCurrentPrice(
      service?.prices
    );


  async function handleSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (
      !service ||
      !token
    ) {
      return;
    }

    const numericAmount =
      Number(amount);

    if (
      !Number.isFinite(
        numericAmount
      ) ||
      numericAmount < 0
    ) {
      setError(
        "Ingresá un precio válido."
      );

      return;
    }

    setSaving(true);
    setError("");

    try {
      const updated =
        await changeServicePrice(
          token,
          service.id,
          numericAmount
        );

      onChanged(updated);

      setAmount("");
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "No se pudo cambiar el precio"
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
      <DialogContent className="max-h-[85vh] overflow-y-auto border-zinc-200 bg-white text-zinc-950 sm:max-w-xl">

        <DialogHeader>

          <DialogTitle>
            Precio del servicio
          </DialogTitle>

          <DialogDescription>
            {service
              ? `${service.name} · historial de precios`
              : "Historial de precios"}
          </DialogDescription>

        </DialogHeader>


        {service && (
          <div className="space-y-6">

            <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4">

              <p className="text-sm text-zinc-500">
                Precio actual
              </p>

              <p className="mt-1 text-2xl font-semibold tracking-tight">
                {currentPrice
                  ? formatPrice(
                      currentPrice.amount
                    )
                  : "Sin precio"}
              </p>

            </div>


            <form
              onSubmit={
                handleSubmit
              }
              className="space-y-3 rounded-xl border border-zinc-200 p-4"
            >

              <div className="space-y-2">

                <Label htmlFor="new-service-price">
                  Nuevo precio
                </Label>

                <Input
                  id="new-service-price"
                  type="number"
                  min="0"
                  step="0.01"
                  value={amount}
                  onChange={(
                    event
                  ) =>
                    setAmount(
                      event.target.value
                    )
                  }
                  placeholder="30000"
                  required
                />

              </div>


              {error && (
                <p className="text-sm text-red-600">
                  {error}
                </p>
              )}


              <Button
                type="submit"
                disabled={saving}
                className="bg-zinc-950 text-white hover:bg-zinc-800"
              >
                <BadgeDollarSign className="mr-2 size-4" />

                {saving
                  ? "Guardando..."
                  : "Actualizar precio"}
              </Button>

            </form>


            <div>

              <div className="mb-3 flex items-center gap-2">

                <History className="size-4 text-zinc-500" />

                <h3 className="font-medium">
                  Historial
                </h3>

              </div>


              {sortedPrices.length ===
              0 ? (
                <div className="rounded-xl border border-dashed border-zinc-200 p-6 text-center text-sm text-zinc-500">
                  No hay precios registrados.
                </div>
              ) : (
                <div className="space-y-2">

                  {sortedPrices.map(
                    (price) => {
                      const current =
                        price.valid_until ===
                        null;

                      return (
                        <div
                          key={
                            price.id
                          }
                          className="flex items-center justify-between rounded-xl border border-zinc-200 p-4"
                        >

                          <div>

                            <p className="font-medium">
                              {formatPrice(
                                price.amount
                              )}
                            </p>

                            <p className="mt-1 text-xs text-zinc-500">
                              Desde{" "}
                              {formatDate(
                                price.valid_from
                              )}
                            </p>

                          </div>


                          <div className="text-right">

                            {current ? (
                              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs text-emerald-700">
                                Actual
                              </span>
                            ) : (
                              <p className="text-xs text-zinc-400">
                                Hasta{" "}
                                {price.valid_until
                                  ? formatDate(
                                      price.valid_until
                                    )
                                  : "—"}
                              </p>
                            )}

                          </div>

                        </div>
                      );
                    }
                  )}

                </div>
              )}

            </div>

          </div>
        )}

      </DialogContent>
    </Dialog>
  );
}