import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { formatEventDate } from "@/contexts/AuthContext";
import { urlDeEvento } from "@/lib/rutas";
import { verEntrada, type EntradaPublica } from "@/lib/ticketera";

/**
 * Una entrada de la ticketera (v59), vista por quien tiene el link: el mismo
 * que lleva el QR del mail. Sirve si el correo no muestra las imágenes y para
 * pasarle su entrada a un amigo (se le manda este link).
 *
 * - Sin sesión: el código (32 caracteres al azar) ES la entrada. La base sólo
 *   devuelve evento, tipo y el primer nombre del comprador; nada de email,
 *   teléfono ni documento.
 * - El QR se dibuja acá (`qrcode`, en su propio chunk) con la misma URL que el
 *   del mail, así se escanea igual.
 * - Fuera del píxel y de los buscadores (la URL es la entrada).
 */
const Entrada = () => {
  const { codigo = "" } = useParams();
  const [estado, setEstado] = useState<"cargando" | "no-existe" | "error" | "ok">("cargando");
  const [entrada, setEntrada] = useState<EntradaPublica | null>(null);
  const [qr, setQr] = useState<string | null>(null);

  useEffect(() => {
    document.title = "Tu entrada · ODÍSEA";
    let vigente = true;
    verEntrada(codigo)
      .then((e) => {
        if (!vigente) return;
        setEntrada(e);
        setEstado(e ? "ok" : "no-existe");
      })
      .catch(() => vigente && setEstado("error"));
    return () => {
      vigente = false;
    };
  }, [codigo]);

  useEffect(() => {
    if (!entrada || entrada.estado !== "valida") return;
    let vigente = true;
    import("qrcode")
      .then((QR) =>
        QR.toDataURL(`${window.location.origin}/entrada/${codigo.toLowerCase()}`, {
          width: 640,
          margin: 2,
          errorCorrectionLevel: "M",
        }),
      )
      .then((url) => vigente && setQr(url))
      .catch(() => undefined);
    return () => {
      vigente = false;
    };
  }, [entrada, codigo]);

  const aviso =
    entrada?.estado === "usada"
      ? "Esta entrada ya se usó: alguien entró con este QR."
      : entrada?.estado === "anulada"
        ? "Esta entrada está anulada (la compra se devolvió o se dio de baja). Si creés que es un error, escribinos."
        : entrada?.estado === "evento_cancelado"
          ? "Este evento se canceló. Te vamos a escribir para devolverte el dinero."
          : null;

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Header />
      <main className="flex-1 px-4 pb-16 pt-24 md:pt-32">
        <div className="mx-auto max-w-md text-center">
          <p className="eyebrow mb-2">Tu entrada</p>

          {estado === "cargando" && (
            <p className="text-sm text-muted-foreground" role="status">
              Buscando tu entrada…
            </p>
          )}
          {(estado === "no-existe" || estado === "error") && (
            <p className="rounded-lg border border-border p-5 text-sm text-muted-foreground">
              {estado === "error"
                ? "No pudimos cargar la entrada. Revisá tu conexión y volvé a intentar."
                : "No encontramos esta entrada. Revisá que el link esté completo (como llegó en el mail)."}
            </p>
          )}

          {estado === "ok" && entrada && (
            <>
              <h1 className="title-sport mb-2 text-3xl text-tinta sm:text-4xl">{entrada.evento}</h1>
              <p className="mb-6 text-sm text-muted-foreground">
                {formatEventDate(entrada.fecha)}
                {entrada.lugar ? ` · ${entrada.lugar}` : ""}
              </p>

              <div className="rounded-2xl border border-border bg-papel p-5">
                <p className="mb-3 text-xs font-bold uppercase tracking-widest">
                  Entrada {entrada.numero} de {entrada.de}
                  {entrada.tipo ? ` · ${entrada.tipo}` : ""}
                </p>
                {aviso ? (
                  <p className="rounded-lg bg-destructive/10 p-4 text-sm font-semibold text-destructive">{aviso}</p>
                ) : (
                  <>
                    <div className="mx-auto aspect-square w-full max-w-[320px] rounded-xl bg-white p-2">
                      {qr && <img src={qr} alt="QR de la entrada" className="h-full w-full" />}
                    </div>
                    <p className="mt-4 text-sm text-muted-foreground">
                      Mostrá este QR en la puerta, con el brillo del celular alto. Deja pasar a una persona y sirve
                      una sola vez.
                    </p>
                  </>
                )}
                {entrada.nombre && (
                  <p className="mt-3 text-xs text-muted-foreground">Compra a nombre de {entrada.nombre}</p>
                )}
              </div>

              {entrada.slug && (
                <Link to={urlDeEvento(entrada.slug)} className="mt-6 inline-block text-sm font-semibold text-celeste">
                  Ver la página del evento
                </Link>
              )}
            </>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default Entrada;
