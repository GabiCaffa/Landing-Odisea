import { useEffect, useState } from "react";
import { Download } from "lucide-react";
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
 * - "Descargar QR" guarda una imagen con el evento y "Entrada N de M" escritos,
 *   así en la galería se sabe qué es cada una.
 */

/** La imagen que se guarda: el QR que ya está dibujado, con los datos de la entrada. */
async function imagenParaGuardar(qr: string, e: EntradaPublica): Promise<Blob> {
  const img = new Image();
  img.src = qr;
  await img.decode();
  const W = 720;
  const H = 960;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("Sin canvas");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#F25C26";
  ctx.fillRect(0, 0, W, 14);
  ctx.textAlign = "center";
  // El nombre del evento se achica hasta entrar en el ancho.
  const titulo = e.evento.toUpperCase();
  let tam = 52;
  ctx.font = `900 ${tam}px Helvetica, Arial, sans-serif`;
  while (ctx.measureText(titulo).width > W - 80 && tam > 24) {
    tam -= 2;
    ctx.font = `900 ${tam}px Helvetica, Arial, sans-serif`;
  }
  ctx.fillStyle = "#141414";
  ctx.fillText(titulo, W / 2, 98);
  ctx.font = "500 26px Helvetica, Arial, sans-serif";
  ctx.fillStyle = "#6a6a6a";
  ctx.fillText([formatEventDate(e.fecha), e.lugar].filter(Boolean).join(" · "), W / 2, 142);
  ctx.drawImage(img, 80, 180, 560, 560);
  ctx.fillStyle = "#141414";
  ctx.font = "800 34px Helvetica, Arial, sans-serif";
  ctx.fillText(`ENTRADA ${e.numero} DE ${e.de}${e.tipo ? ` · ${e.tipo.toUpperCase()}` : ""}`, W / 2, 800);
  ctx.font = "500 24px Helvetica, Arial, sans-serif";
  ctx.fillStyle = "#6a6a6a";
  ctx.fillText("Una persona · un solo uso", W / 2, 846);
  ctx.fillStyle = "#F25C26";
  ctx.font = "800 24px Helvetica, Arial, sans-serif";
  ctx.fillText("ODÍSEA", W / 2, 912);
  return new Promise((ok, mal) => c.toBlob((b) => (b ? ok(b) : mal(new Error("toBlob"))), "image/png"));
}

const nombreArchivo = (t: string) =>
  t
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const Entrada = () => {
  const { codigo = "" } = useParams();
  const [estado, setEstado] = useState<"cargando" | "no-existe" | "error" | "ok">("cargando");
  const [entrada, setEntrada] = useState<EntradaPublica | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  /**
   * En el celular abre el menú de compartir, que tiene "Guardar imagen" (en
   * iPhone va derecho a Fotos; una descarga común iría a Archivos, donde nadie
   * la encuentra en la puerta). En la compu, o si no se puede compartir, baja el PNG.
   */
  const descargar = async () => {
    if (!qr || !entrada) return;
    setGuardando(true);
    try {
      const blob = await imagenParaGuardar(qr, entrada);
      const nombre = `odisea-${nombreArchivo(entrada.evento)}-entrada-${entrada.numero}.png`;
      const archivo = new File([blob], nombre, { type: "image/png" });
      const tactil = window.matchMedia("(pointer: coarse)").matches;
      if (tactil && navigator.canShare?.({ files: [archivo] })) {
        try {
          await navigator.share({ files: [archivo], title: `Entrada ${entrada.numero} · ${entrada.evento}` });
          return;
        } catch (err) {
          if (err instanceof DOMException && err.name === "AbortError") return; // cerró el menú
        }
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = nombre;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch {
      // Si algo falla queda mantener apretado el QR → "Guardar imagen".
    } finally {
      setGuardando(false);
    }
  };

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
                    <button
                      type="button"
                      onClick={descargar}
                      disabled={!qr || guardando}
                      className="btn-celeste mx-auto mt-4 inline-flex min-h-[48px] w-full max-w-[320px] items-center justify-center gap-2 disabled:opacity-60"
                    >
                      <Download className="h-5 w-5" aria-hidden="true" />
                      {guardando ? "Preparando…" : "Descargar QR"}
                    </button>
                    <p className="mt-4 text-sm text-muted-foreground">
                      Guardalo antes de ir: en la puerta puede no haber señal. Mostrá este QR con el brillo del
                      celular alto. Deja pasar a una persona y sirve una sola vez.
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
