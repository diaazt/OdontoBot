"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowRight,
  Sparkles,
} from "lucide-react";

import { login, getCurrentUser } from "@/lib/api";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function LoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    setError("");
    setLoading(true);

    try {
      const data = await login(email, password);

      sessionStorage.setItem(
        "odontobot_access_token",
        data.access_token
      );

      const user = await getCurrentUser(data.access_token);
      router.push(user.role==="patient" || user.role==="professional" ? "/consultorio" : "/dashboard");
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "No se pudo iniciar sesión"
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-zinc-50">
      <div className="grid min-h-screen lg:grid-cols-2">

        <section className="hidden flex-col justify-between bg-zinc-950 p-12 text-white lg:flex">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-white text-zinc-950">
              <Activity className="size-5" />
            </div>

            <span className="text-xl font-semibold tracking-tight">
              OdontoBot
            </span>
          </div>

          <div className="max-w-xl">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-sm text-zinc-300">
              <Sparkles className="size-4" />
              Gestión clínica + Inteligencia Artificial
            </div>

            <h1 className="text-5xl font-semibold tracking-tight">
              Una clínica más simple de administrar.
            </h1>

            <p className="mt-6 max-w-lg text-lg leading-8 text-zinc-400">
              Pacientes, agenda, disponibilidad y asistencia
              inteligente en un solo lugar.
            </p>
          </div>

          <p className="text-sm text-zinc-500">
            OdontoBot Clinical Platform
          </p>
        </section>

        <section className="flex items-center justify-center bg-zinc-50 p-6 text-zinc-950 sm:p-12">
          <div className="w-full max-w-md">

            <div className="mb-8 lg:hidden">
              <div className="flex items-center gap-3">
                <div className="flex size-10 items-center justify-center rounded-xl bg-zinc-950 text-white">
                  <Activity className="size-5" />
                </div>

                <span className="text-xl font-semibold">
                  OdontoBot
                </span>
              </div>
            </div>

            <div className="mb-8">
              <h2 className="text-3xl font-semibold tracking-tight text-zinc-950">
                Bienvenido
              </h2>

              <p className="mt-2 text-zinc-500">
                Ingresá a tu espacio de trabajo.
              </p>
            </div>

            <Card className="border-zinc-200 bg-white text-zinc-950 shadow-sm">
              <CardContent className="p-6">
                <form
                  onSubmit={handleSubmit}
                  className="space-y-5"
                >
                  <div className="space-y-2">
                    <Label
                      htmlFor="email"
                      className="text-zinc-700"
                    >
                      Email
                    </Label>

                    <Input
                      id="email"
                      type="email"
                      placeholder="admin@odontobot.com"
                      value={email}
                      onChange={(event) =>
                        setEmail(event.target.value)
                      }
                      className="bg-white text-zinc-950 placeholder:text-zinc-400"
                      required
                    />
                  </div>

                  <div className="space-y-2">
                    <Label
                      htmlFor="password"
                      className="text-zinc-700"
                    >
                      Contraseña
                    </Label>

                    <Input
                      id="password"
                      type="password"
                      value={password}
                      onChange={(event) =>
                        setPassword(event.target.value)
                      }
                      className="bg-white text-zinc-950"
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
                    className="w-full bg-zinc-950 text-white hover:bg-zinc-800"
                    disabled={loading}
                  >
                    {loading
                      ? "Ingresando..."
                      : "Ingresar"}

                    {!loading && (
                      <ArrowRight className="ml-2 size-4" />
                    )}
                  </Button>
                </form>
              </CardContent>
            </Card>

            <p className="mt-6 text-center text-xs text-zinc-400">
              Acceso exclusivo para personal autorizado.
            </p>
          </div>
        </section>

      </div>
    </main>
  );
}