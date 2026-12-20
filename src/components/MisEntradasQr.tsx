import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { formatEventDate } from "@/contexts/AuthContext";
import type { MiEntrada } from "@/lib/misEntradas";

/**
 * Los QR de tus entradas (v65), agrupados por evento y pedido. Son los mismos
 * del mail: el QR lleva la URL de la entrada (`/entrada/<código>`), igual que
 * el del mail y el de la página de la entrada, así que la puerta lo lee igual.
 * Cada uno abre su página, donde está "Descargar QR".
 */

const horaUy = (iso: string) =>
  new Date(iso).toLocaleTimeString("es-UY", { hour: "2-digit", minute: "2-digit", timeZone: "America/Montevideo" });

const Qr = ({ codigo }: { codigo: string }) => {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    import("qrcode")
      .then((QR) =>
        QR.toDataURL(`${window.location.origin}/entrada/${codigo.toLowerCase()}`, {
          width: 480,
          margin: 2,
          errorCorrectionLevel: "M",
        }),
      )
      .then((url) => vivo && setSrc(url))
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [codigo]);
  return src ? (
    <img src={src} alt="QR de la entrada" width={200} height={200} className="mx-auto block h-[200px] w-[200px] bg-white" />
  ) : (
    <div className="mx-auto h-[200px] w-[200px] animate-pulse bg-white/80" aria-hidden="true" />
  );
};

const MisEntradasQr = ({ entradas }: { entradas: MiEntrada[] }) => {
  // Un grupo por evento + pedido (o invitación), en el orden que llegan (por fecha).
  const grupos: { clave: string; primera: MiEntrada; lista: MiEntrada[] }[] = [];
  for (const e of entradas) {
    const clave = `${e.slug ?? e.evento}|${e.pedido ?? e.origen}`;
    const g = grupos.find((x) => x.clave === clave);
    if (g) g.lista.push(e);
    else grupos.push({ clave, primera: e, lista: [e] });
  }

  return (
    <div className="space-y-5">
      <p className="text-xs text-muted-foreground">
        Son los mismos QR que te llegaron al mail. Sacales captura antes de ir: en la puerta puede no haber señal.
      </p>
      {grupos.map(({ clave, primera, lista }) => {
        const cancelado = primera.eventoEstado === "cancelado";
        return (
          <section key={clave} className="border border-border">
            <header className="border-b border-border px-4 py-3">
              <p className="font-bold">{primera.evento}</p>
              <p className="text-xs text-muted-foreground">
                {formatEventDate(primera.fecha)} ·{" "}
                {primera.pedido ? `Pedido #${primera.pedido}` : primera.origen === "invitacion" ? "Invitación" : "Entradas"}
              </p>
            </header>
            {cancelado ? (
              <p className="p-4 text-sm text-charrua">Este evento se canceló: estas entradas ya no sirven.</p>
            ) : (
              <ul className="grid gap-px bg-border sm:grid-cols-2">
                {lista.map((e) => (
                  <li key={e.codigo} className="bg-background p-4 text-center">
                    <p className="text-xs font-bold uppercase tracking-wider text-celeste-deep">
                      Entrada {e.numero} de {e.de}
                      {e.tipo ? ` · ${e.tipo}` : ""}
                    </p>
                    {e.usadaAt ? (
                      <p className="my-6 text-sm text-muted-foreground">Ya se usó ({horaUy(e.usadaAt)})</p>
                    ) : (
                      <div className="my-3">
                        <Qr codigo={e.codigo} />
                      </div>
                    )}
                    <Link
                      to={`/entrada/${e.codigo}`}
                      className="inline-flex min-h-[44px] items-center text-sm font-semibold underline"
                    >
                      Abrir esta entrada
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
};

export default MisEntradasQr;
