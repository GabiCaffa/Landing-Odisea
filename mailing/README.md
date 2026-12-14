# Mailing (Resend)

Campañas por mail a la base de compradores, por ciudad. Las imágenes viven en
`public/mails/` (se publican con el sitio en `https://www.odiseaoficial.com/mails/`).
**Las listas tienen datos personales y no se suben al repo** (`listas/`, `*.csv`, `dist/`
están en `.gitignore`).

## 1. Armar las listas

    node mailing/armar-listas.mjs "C:/Users/gabri/Downloads/Base de datos ODISEA .xlsx"

Deja en `mailing/listas/`: `colonia.csv`, `paysandu.csv`, `nueva-helvecia.csv` (columnas
`email, first_name`, sin repetidos) y `descartados.csv` (mails rotos o mal escritos, que se
dejan afuera: adivinar la dirección es mandarle a otra persona). Nueva Helvecia sale sin
los que ya están en Colonia, porque recibe el mismo mail.

## 2. Exportar el mail (el mismo día que se manda)

    node mailing/enviar.mjs navidad-colonia --exportar
    node mailing/enviar.mjs navidad-paysandu --exportar

Deja `mailing/dist/<campaña>.html` e imprime el asunto. El "Faltan X días" se calcula con
la fecha de hoy: si se exporta un día y se manda otro, el número queda mal.

## 3. Mandar desde Resend (Broadcasts)

1. **Audiences → crear una por ciudad** (Colonia, Paysandú, Nueva Helvecia) e **Import CSV**
   con la lista de esa ciudad.
2. **Broadcasts → New**:
   - From: `ODÍSEA <hola@odiseaoficial.com>` · Reply-to: `odiseaoficialcolonia@gmail.com`
   - Asunto: el que imprimió el paso 2.
   - Contenido: pegar el HTML de `dist/` (editor → HTML).
   - Audiencia: Colonia y Nueva Helvecia → `navidad-colonia`; Paysandú → `navidad-paysandu`.
3. **Mandarse una prueba** y mirarla en Gmail y en el celular antes de mandar a todos.

La baja la maneja Resend sola (el link "Darte de baja" del pie): quien se da de baja queda
marcado en la audiencia y no recibe los próximos.

## Plan B: por la API, sin Broadcasts

    npm i resend --no-save
    $env:RESEND_API_KEY = "re_..."
    node mailing/enviar.mjs navidad-colonia --test tu@mail.com
    node mailing/enviar.mjs navidad-colonia --lista mailing/listas/colonia.csv           # simulacro
    node mailing/enviar.mjs navidad-colonia --lista mailing/listas/colonia.csv --enviar  # de verdad

Por este camino la baja es un `mailto:` y las bajas se anotan a mano en `mailing/bajas.txt`
(una por línea). Los que fallen quedan en `fallidos-<campaña>.txt`.
