import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { PaginaNueva, TituloPagina } from "@/components/nueva/MarcoNuevo";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";

const Login = () => {
  const navigate = useNavigate();
  // Quien llega desde una página que pide cuenta (p. ej. la votación) vuelve ahí.
  const volverA = (useLocation().state as { from?: string } | null)?.from;
  const { login, resendConfirmation } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [needsConfirm, setNeedsConfirm] = useState(false);
  const [resending, setResending] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const result = await login(email, password);
    if (!result.ok) {
      toast.error(result.error ?? "No se pudo iniciar sesión");
      setNeedsConfirm(!!result.needsEmailConfirmation);
      setSubmitting(false);
      return;
    }
    toast.success(`Hola ${result.user?.firstName}!`);
    navigate(volverA ?? (result.user?.role === "admin" ? "/admin" : "/"));
  };

  const handleResend = async () => {
    if (!email || resending) return;
    setResending(true);
    const result = await resendConfirmation(email);
    setResending(false);
    if (result.ok) toast.success("Te reenviamos el correo de confirmación");
    else toast.error(result.error ?? "No se pudo reenviar el correo");
  };

  return (
    <PaginaNueva>
        <div className="container-odisea max-w-md">
          <TituloPagina antes="Bienvenido de nuevo" titulo="Iniciar" resaltado="sesión" />

          <form onSubmit={handleSubmit} className="nv-form space-y-5">
            <label className="block">
              <span className="block text-xs tracking-[0.2em] uppercase text-muted-foreground mb-2">
                Email
              </span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="input-techno"
                placeholder="tu@email.com"
                autoComplete="email"
              />
            </label>

            <label className="block">
              <span className="block text-xs tracking-[0.2em] uppercase text-muted-foreground mb-2">
                Contraseña
              </span>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input-techno pr-10"
                  placeholder="Tu contraseña"
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground"
                  aria-label={showPassword ? "Ocultar" : "Mostrar"}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </label>

            <div className="flex justify-end">
              <Link
                to="/recuperar"
                className="text-xs tracking-wide uppercase text-muted-foreground hover:text-foreground"
              >
                ¿Olvidaste tu contraseña?
              </Link>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="nv-boton w-full disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? "Ingresando..." : "Ingresar"}
              {!submitting && <ArrowRight className="nv-flecha h-6 w-6" strokeWidth={2.5} />}
            </button>

            {needsConfirm && (
              <div className="border border-border bg-muted/40 p-3 text-center text-sm text-muted-foreground">
                Tu email todavía no está confirmado.{" "}
                <button
                  type="button"
                  onClick={handleResend}
                  disabled={resending}
                  className="text-foreground font-semibold hover:underline disabled:opacity-60"
                >
                  {resending ? "Reenviando..." : "Reenviar correo"}
                </button>
              </div>
            )}

            <p className="text-center text-sm text-muted-foreground">
              ¿No tenés cuenta?{" "}
              <Link to="/registro" className="text-foreground font-semibold hover:underline">
                Registrate
              </Link>
            </p>
          </form>

        </div>
    </PaginaNueva>
  );
};

export default Login;
