"use client";

import {
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  ArchiveRestore,
  BadgeDollarSign,
  Clock3,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserCheck,
  UserX,
  Wrench,
} from "lucide-react";

import AppShell from "@/components/app-shell";
import ServiceDialog from "@/components/service-dialog";
import ServicePriceDialog from "@/components/service-price-dialog";

import {
  deleteService,
  getServices,
  restoreService,
  updateService,
} from "@/lib/api";

import type {
  Service,
  ServicePrice,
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import { Input } from "@/components/ui/input";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";


type ServiceFilter =
  | "all"
  | "active"
  | "inactive"
  | "trash";


function getCurrentPrice(
  prices?: ServicePrice[]
) {
  return prices?.find(
    (price) =>
      price.valid_until === null
  );
}


function formatPrice(
  amount?: number | string
) {
  if (
    amount === undefined
  ) {
    return "—";
  }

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


export default function ServicesPage() {
  const [
    token,
    setToken,
  ] = useState("");

  const [
    services,
    setServices,
  ] =
    useState<Service[]>([]);

  const [
    filter,
    setFilter,
  ] =
    useState<ServiceFilter>(
      "all"
    );

  const [
    search,
    setSearch,
  ] = useState("");

  const [
    debouncedSearch,
    setDebouncedSearch,
  ] = useState("");

  const [
    loading,
    setLoading,
  ] = useState(true);

  const [
    error,
    setError,
  ] = useState("");

  const [
    actionError,
    setActionError,
  ] = useState("");


  const [
    dialogOpen,
    setDialogOpen,
  ] = useState(false);

  const [
    serviceToEdit,
    setServiceToEdit,
  ] =
    useState<Service | null>(
      null
    );


  const [
    priceDialogOpen,
    setPriceDialogOpen,
  ] = useState(false);

  const [
    serviceForPrice,
    setServiceForPrice,
  ] =
    useState<Service | null>(
      null
    );


  const [
    deleteDialogOpen,
    setDeleteDialogOpen,
  ] = useState(false);

  const [
    serviceToDelete,
    setServiceToDelete,
  ] =
    useState<Service | null>(
      null
    );


  const [
    updatingServiceId,
    setUpdatingServiceId,
  ] =
    useState<number | null>(
      null
    );

  const [
    refreshKey,
    setRefreshKey,
  ] = useState(0);


  useEffect(() => {
    const storedToken =
      sessionStorage.getItem(
        "odontobot_access_token"
      );

    if (storedToken) {
      setToken(
        storedToken
      );
    }
  }, []);


  useEffect(() => {
    const timeout =
      window.setTimeout(
        () => {
          setDebouncedSearch(
            search
          );
        },
        300
      );

    return () =>
      window.clearTimeout(
        timeout
      );
  }, [search]);


  useEffect(() => {
    if (!token) {
      return;
    }

    async function loadServices() {
      setLoading(true);
      setError("");

      try {
        const data =
          await getServices(
            token,
            {
              q:
                debouncedSearch ||
                undefined,

              active:
                filter ===
                "active"
                  ? true
                  : filter ===
                      "inactive"
                    ? false
                    : undefined,

              includeDeleted:
                filter ===
                "trash",

              pageSize: 100,
            }
          );

        setServices(
          data
        );
      } catch (error) {
        setError(
          error instanceof Error
            ? error.message
            : "No se pudieron cargar los servicios"
        );
      } finally {
        setLoading(false);
      }
    }

    loadServices();
  }, [
    token,
    filter,
    debouncedSearch,
    refreshKey,
  ]);


  const visibleServices =
    useMemo(() => {
      if (
        filter ===
        "trash"
      ) {
        return services.filter(
          (service) =>
            Boolean(
              service.deleted_at
            )
        );
      }

      return services.filter(
        (service) =>
          !service.deleted_at
      );
    }, [
      services,
      filter,
    ]);


  async function handleActiveChange(
    service: Service,
    active: boolean
  ) {
    if (!token) {
      return;
    }

    setUpdatingServiceId(
      service.id
    );

    setActionError("");

    try {
      await updateService(
        token,
        service.id,
        {
          active,
        }
      );

      setRefreshKey(
        (value) =>
          value + 1
      );
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "No se pudo actualizar el servicio"
      );
    } finally {
      setUpdatingServiceId(
        null
      );
    }
  }


  async function handleDelete() {
    if (
      !token ||
      !serviceToDelete
    ) {
      return;
    }

    setUpdatingServiceId(
      serviceToDelete.id
    );

    setActionError("");

    try {
      await deleteService(
        token,
        serviceToDelete.id
      );

      setDeleteDialogOpen(
        false
      );

      setServiceToDelete(
        null
      );

      setRefreshKey(
        (value) =>
          value + 1
      );
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "No se pudo eliminar el servicio"
      );
    } finally {
      setUpdatingServiceId(
        null
      );
    }
  }


  async function handleRestore(
    service: Service
  ) {
    if (!token) {
      return;
    }

    setUpdatingServiceId(
      service.id
    );

    setActionError("");

    try {
      await restoreService(
        token,
        service.id
      );

      setRefreshKey(
        (value) =>
          value + 1
      );
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "No se pudo restaurar el servicio"
      );
    } finally {
      setUpdatingServiceId(
        null
      );
    }
  }


  function openCreateDialog() {
    setServiceToEdit(
      null
    );

    setDialogOpen(
      true
    );
  }


  function openEditDialog(
    service: Service
  ) {
    setServiceToEdit(
      service
    );

    setDialogOpen(
      true
    );
  }


  function openPriceDialog(
    service: Service
  ) {
    setServiceForPrice(
      service
    );

    setPriceDialogOpen(
      true
    );
  }


  return (
    <AppShell>
      <div className="p-6 lg:p-10">

        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">

          <div>

            <Badge
              variant="outline"
              className="mb-4 border-zinc-200 bg-white text-zinc-700"
            >
              Catálogo clínico
            </Badge>

            <h1 className="text-3xl font-semibold tracking-tight">
              Servicios
            </h1>

            <p className="mt-2 text-zinc-500">
              Administrá tratamientos, duración estimada y precios.
            </p>

          </div>


          <Button
            onClick={
              openCreateDialog
            }
            className="bg-zinc-950 text-white hover:bg-zinc-800"
          >
            <Plus className="mr-2 size-4" />

            Nuevo servicio
          </Button>

        </div>


        {actionError && (
          <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {actionError}
          </div>
        )}


        <Card className="mb-6 border-zinc-200 bg-white shadow-sm">

          <CardContent className="p-4">

            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">

              <div className="relative w-full lg:max-w-md">

                <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />

                <Input
                  value={search}
                  onChange={(
                    event
                  ) =>
                    setSearch(
                      event.target.value
                    )
                  }
                  placeholder="Buscar por nombre o descripción..."
                  className="pl-9"
                />

              </div>


              <div className="flex flex-wrap gap-2">

                {(
                  [
                    ["all", "Todos"],
                    ["active", "Activos"],
                    ["inactive", "Inactivos"],
                    ["trash", "Papelera"],
                  ] as const
                ).map(
                  ([
                    value,
                    label,
                  ]) => (
                    <Button
                      key={value}
                      variant={
                        filter ===
                        value
                          ? "default"
                          : "outline"
                      }
                      onClick={() =>
                        setFilter(
                          value
                        )
                      }
                      className={
                        filter ===
                        value
                          ? "bg-zinc-950 text-white hover:bg-zinc-800"
                          : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100"
                      }
                    >
                      {label}
                    </Button>
                  )
                )}

              </div>

            </div>

          </CardContent>

        </Card>


        <Card className="border-zinc-200 bg-white shadow-sm">

          <CardHeader className="border-b border-zinc-100">

            <div className="flex items-center justify-between">

              <div>

                <CardTitle>
                  Servicios
                </CardTitle>

                <p className="mt-1 text-sm text-zinc-500">
                  {visibleServices.length} resultados
                </p>

              </div>

              <Wrench className="size-5 text-zinc-400" />

            </div>

          </CardHeader>


          <CardContent className="p-0">

            {loading && (
              <div className="flex min-h-64 items-center justify-center text-sm text-zinc-500">
                Cargando servicios...
              </div>
            )}


            {!loading &&
              error && (
                <div className="flex min-h-64 items-center justify-center p-6 text-center">

                  <div>

                    <p className="font-medium">
                      No pudimos cargar los servicios
                    </p>

                    <p className="mt-2 text-sm text-red-600">
                      {error}
                    </p>

                  </div>

                </div>
              )}


            {!loading &&
              !error &&
              visibleServices.length ===
                0 && (
                <div className="flex min-h-64 items-center justify-center p-6">

                  <div className="max-w-sm text-center">

                    <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-xl bg-zinc-100">
                      <Wrench className="size-5 text-zinc-500" />
                    </div>

                    <p className="font-medium">
                      No encontramos servicios
                    </p>

                    <p className="mt-2 text-sm text-zinc-500">
                      {filter ===
                      "trash"
                        ? "La papelera está vacía."
                        : "Probá otra búsqueda o creá un nuevo servicio."}
                    </p>

                  </div>

                </div>
              )}


            {!loading &&
              !error &&
              visibleServices.length >
                0 && (
                <div className="overflow-x-auto">

                  <Table>

                    <TableHeader>

                      <TableRow>

                        <TableHead>
                          Servicio
                        </TableHead>

                        <TableHead>
                          Duración
                        </TableHead>

                        <TableHead>
                          Precio actual
                        </TableHead>

                        <TableHead>
                          Estado
                        </TableHead>

                        <TableHead className="w-16" />

                      </TableRow>

                    </TableHeader>


                    <TableBody>

                      {visibleServices.map(
                        (service) => {
                          const deleted =
                            Boolean(
                              service.deleted_at
                            );

                          const updating =
                            updatingServiceId ===
                            service.id;

                          const currentPrice =
                            getCurrentPrice(
                              service.prices
                            );

                          return (
                            <TableRow
                              key={
                                service.id
                              }
                              className={
                                deleted
                                  ? "bg-zinc-50 opacity-60"
                                  : ""
                              }
                            >

                              <TableCell>

                                <div className="font-medium text-zinc-950">
                                  {service.name}
                                </div>

                                <div className="mt-1 max-w-md text-xs text-zinc-400">
                                  {service.description ||
                                    "Sin descripción"}
                                </div>

                              </TableCell>


                              <TableCell>

                                <div className="flex items-center gap-2 text-sm text-zinc-700">
                                  <Clock3 className="size-4 text-zinc-400" />

                                  {service.estimated_duration_minutes ??
                                    "—"}{" "}
                                  min
                                </div>

                              </TableCell>


                              <TableCell className="font-medium">
                                {formatPrice(
                                  currentPrice?.amount
                                )}
                              </TableCell>


                              <TableCell>

                                {deleted ? (
                                  <Badge
                                    variant="outline"
                                    className="border-red-200 bg-red-50 text-red-600"
                                  >
                                    Eliminado
                                  </Badge>
                                ) : service.active ===
                                  false ? (
                                  <Badge
                                    variant="outline"
                                    className="border-zinc-200 bg-zinc-100 text-zinc-600"
                                  >
                                    Inactivo
                                  </Badge>
                                ) : (
                                  <Badge
                                    variant="outline"
                                    className="border-emerald-200 bg-emerald-50 text-emerald-700"
                                  >
                                    Activo
                                  </Badge>
                                )}

                              </TableCell>


                              <TableCell>

                                <DropdownMenu>

                                  <DropdownMenuTrigger
                                    render={
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        disabled={
                                          updating
                                        }
                                        className="text-zinc-500 hover:bg-zinc-100 hover:text-zinc-950"
                                      />
                                    }
                                  >
                                    <MoreHorizontal className="size-5" />
                                  </DropdownMenuTrigger>


                                  <DropdownMenuContent
                                    align="end"
                                    className="w-56 border-zinc-200 bg-white text-zinc-950"
                                  >

                                    {deleted ? (
                                      <DropdownMenuItem
                                        onClick={() =>
                                          handleRestore(
                                            service
                                          )
                                        }
                                      >
                                        <ArchiveRestore className="mr-2 size-4" />

                                        Restaurar
                                      </DropdownMenuItem>
                                    ) : (
                                      <>

                                        <DropdownMenuItem
                                          onClick={() =>
                                            openPriceDialog(
                                              service
                                            )
                                          }
                                        >
                                          <BadgeDollarSign className="mr-2 size-4" />

                                          Precio e historial
                                        </DropdownMenuItem>


                                        <DropdownMenuItem
                                          onClick={() =>
                                            openEditDialog(
                                              service
                                            )
                                          }
                                        >
                                          <Pencil className="mr-2 size-4" />

                                          Editar
                                        </DropdownMenuItem>


                                        {service.active ===
                                        false ? (
                                          <DropdownMenuItem
                                            onClick={() =>
                                              handleActiveChange(
                                                service,
                                                true
                                              )
                                            }
                                          >
                                            <UserCheck className="mr-2 size-4" />

                                            Activar servicio
                                          </DropdownMenuItem>
                                        ) : (
                                          <DropdownMenuItem
                                            onClick={() =>
                                              handleActiveChange(
                                                service,
                                                false
                                              )
                                            }
                                          >
                                            <UserX className="mr-2 size-4" />

                                            Desactivar servicio
                                          </DropdownMenuItem>
                                        )}


                                        <DropdownMenuSeparator />


                                        <DropdownMenuItem
                                          onClick={() => {
                                            setServiceToDelete(
                                              service
                                            );

                                            setDeleteDialogOpen(
                                              true
                                            );
                                          }}
                                          className="text-red-600 focus:bg-red-50 focus:text-red-700"
                                        >
                                          <Trash2 className="mr-2 size-4" />

                                          Eliminar por error
                                        </DropdownMenuItem>

                                      </>
                                    )}

                                  </DropdownMenuContent>

                                </DropdownMenu>

                              </TableCell>

                            </TableRow>
                          );
                        }
                      )}

                    </TableBody>

                  </Table>

                </div>
              )}

          </CardContent>

        </Card>


        <ServiceDialog
          open={dialogOpen}
          onOpenChange={(
            open
          ) => {
            setDialogOpen(open);

            if (!open) {
              setServiceToEdit(
                null
              );
            }
          }}
          token={token}
          service={
            serviceToEdit
          }
          onSaved={() => {
            setRefreshKey(
              (value) =>
                value + 1
            );
          }}
        />


        <ServicePriceDialog
          open={
            priceDialogOpen
          }
          onOpenChange={(
            open
          ) => {
            setPriceDialogOpen(
              open
            );

            if (!open) {
              setServiceForPrice(
                null
              );
            }
          }}
          token={token}
          service={
            serviceForPrice
          }
          onChanged={(
            updated
          ) => {
            setServiceForPrice(
              updated
            );

            setRefreshKey(
              (value) =>
                value + 1
            );
          }}
        />


        <Dialog
          open={
            deleteDialogOpen
          }
          onOpenChange={(
            open
          ) => {
            setDeleteDialogOpen(
              open
            );

            if (!open) {
              setServiceToDelete(
                null
              );
            }
          }}
        >

          <DialogContent className="border-zinc-200 bg-white text-zinc-950 sm:max-w-md">

            <DialogHeader>

              <DialogTitle>
                Eliminar servicio por error
              </DialogTitle>

              <DialogDescription>
                El servicio desaparecerá de la operación normal, pero quedará guardado en la Papelera.
              </DialogDescription>

            </DialogHeader>


            {serviceToDelete && (
              <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4">

                <p className="font-medium">
                  {serviceToDelete.name}
                </p>

                <p className="mt-1 text-sm text-zinc-500">
                  {serviceToDelete.estimated_duration_minutes} minutos
                </p>

              </div>
            )}


            <DialogFooter>

              <Button
                variant="outline"
                onClick={() =>
                  setDeleteDialogOpen(
                    false
                  )
                }
              >
                Volver
              </Button>


              <Button
                onClick={
                  handleDelete
                }
                disabled={
                  updatingServiceId !==
                  null
                }
                className="bg-red-600 text-white hover:bg-red-700"
              >
                <Trash2 className="mr-2 size-4" />

                Eliminar por error
              </Button>

            </DialogFooter>

          </DialogContent>

        </Dialog>

      </div>
    </AppShell>
  );
}