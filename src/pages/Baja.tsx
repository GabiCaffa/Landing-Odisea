import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { supabase } from "@/lib/supabase";
import { decodificarEmail } from "../../api/_campana.js";

/**
 * /baja?e=…&t=…  — dejar de recibir los mails de ODÍSEA (v54).
 *
 * Funciona sin sesión: quien compró sin cuenta también recibe campañas. La
 * firma (`t`) la valida la base, así nadie puede dar de baja a otro.
 *
 * **Pide confirmar con un botón** y no da de baja al abrir la página: los
 * antivirus de los correos abren solos los links de los mails, y la persona se
 * daría de baja sin haber tocado nada. Fuera del píxel de Meta (`RUTAS_SIN_PIXEL`)
 * porque la URL lleva el email.
 */
const Baja = () => {
  const [params] = useSearchParams();
  const email = decodificarEmail(params.get("e") ?? "");
  const firma = params.get("t") ?? "";
  const valido = Boolean(email && firma);
  const [estado, setEstado] = useState<"inicio" | "enviando" | "listo" | "error">("inicio");

  const darDeBaja = async () => {
    setEstado("enviando");
    const { data, error } = await supabase.rpc("dar_de_baja", { p_email: email, p_token: firma });
    setEstado(!error && data === true ? "listo" : "error");
  };

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Header />
      <main className="flex-1 px-4 pb-16 pt-24 md:pt-32">
        <div className="mx-auto max-w-lg">
          <p className="eyebrow mb-2">Mails</p>
          <h1 className="title-sport mb-6 text-4xl text-tinta sm:text-5xl">
            DARME DE <span className="highlight-celeste">BAJA</span>
          </h1>

          {!valido ? (
            <p className="text-muted-foreground">
              Este link no está completo. Abrilo de nuevo desde el mail o escribinos por WhatsApp y te sacamos de la
              lista.
            </p>
          ) : estado === "listo" ? (
            <div className="space-y-4">
              <p>
                Listo: <b>{email}</b> no va a recibir más mails de novedades de ODÍSEA.
              </p>
              <p className="text-sm text-muted-foreground">
                Los mails de tu cuenta o de una compra (confirmaciones, tu pedido) te van a seguir llegando.
              </p>
              <Link to="/" className="btn-techno-outline inline-flex">
                Volver al inicio
              </Link>
            </div>
          ) : (
            <div className="space-y-5">
              <p>
                ¿No querés recibir más mails de novedades de ODÍSEA en <b>{email}</b>?
              </p>
              <button
                type="button"
                onClick={darDeBaja}
                disabled={estado === "enviando"}
                className="btn-celeste inline-flex min-h-[48px] items-center disabled:opacity-60"
              >
                {estado === "enviando" ? "Un segundo…" : "Sí, darme de baja"}
              </button>
              {estado === "error" && (
                <p className="text-sm text-charrua">
                  No pudimos darte de baja con este link. Probá de nuevo o escribinos por WhatsApp.
                </p>
              )}
            </div>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default Baja;
