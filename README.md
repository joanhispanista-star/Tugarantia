# Tu Garantía

Crédito para personas en Colombia. **Cada peso de costo que alguien paga se le vuelve
garantía**, esa garantía le sube el cupo, y su historial es su garantía: sin fiador, sin
codeudor y sin empeñar nada. Es una marca de **NEXECO S.A.S.** y vive en
**https://tugarantia.net**.

Son páginas estáticas: sin compilar, sin dependencias y sin `npm install`. Se abren y
funcionan. Los datos están en Supabase (PostgreSQL) y todo lo que decide algo —quién eres,
qué puedes ver, qué se guarda— lo decide la base, no la pantalla.

---

## Las piezas

| Pieza | Dónde | Para quién |
|---|---|---|
| La web | `index.html`, `como-funciona.html`, `cuanto-cuesta.html`, `preguntas.html`, `instalar.html`, `legal/` | Todo el mundo |
| El registro y la cuenta | `play/` | Quien se registra, pide y acepta una propuesta |
| La app del cliente | `app/socio.html` | Quien ya es cliente. Es la única que se ofrece para instalar |
| PlataChat | `platachat/` | La misma cuenta, con cara de chat |
| El panel | `panel/crm.html` (computador) y `panel/espejo.html` (celular) | Joan y su equipo |
| La base | `base/*.sql` | — |
| Las funciones de la nube | `supabase/functions/` (`tumipay`, `painita-foto`) | — |
| El service worker | `sw.js`, uno solo para todo el sitio | — |

### Cómo entra cada quien

- **El cliente** se registra solo, en `play/`: su cédula, su celular, una contraseña que
  escoge él, la foto de su cara y sus datos. El registro es abierto; el código de quien lo
  invitó es opcional. Después entra con **su celular y su contraseña** en cualquiera de las
  tres apps. Si la olvida, la cambia con un código por mensaje de texto
  (`app/clave-por-sms.js`) o deja un recado y Joan le ayuda.
- **El equipo** (gerente y asesores) entra a `panel/crm.html` con su celular y la clave que
  le pone Joan. Ve lo suyo, y eso lo decide el servidor en cada pregunta. Su sesión dura 24
  horas desde que escribe la clave.
- **Joan** entra a `panel/crm.html` con el PIN de su computador, que escoge él la primera
  vez que hay clientes adentro, y a `panel/espejo.html` en su celular con su cuenta de dueño.

La cartera de Joan vive en el navegador de su computador y sube sola a la nube
(`panel/nube-crm.js`); lo que ve cada cliente en su app también sube solo
(`panel/historiales-auto.js`). El panel no se enlaza desde ninguna página del cliente.

---

## Correrlo en este computador

Hace falta [Node](https://nodejs.org) 22 o más nuevo, y nada más:

```bash
node herramientas/servir.js
```

La web queda en `http://127.0.0.1:8124/`, el registro en `/play/`, la app en
`/app/socio.html` y el panel en `/panel/crm.html`. Con doble clic al archivo no funcionan el
service worker, la cámara ni el GPS: por eso el servidor. Solo contesta a este computador y no
lista carpetas.

**Ojo: las páginas hablan con la base de verdad.** Para probar algo que escribe, están los
bancos de `pruebas/` (abajo), que corren las páginas reales contra una nube de mentira.

### Las pruebas

```bash
cd pruebas && node --test
```

Son unas 9.500, con el corredor propio de Node. Las que terminan en `-postgres.test.js`
corren las migraciones y los permisos en un PostgreSQL de verdad, en este computador y sin
tocar la nube; se saltan solas si no se les dice dónde está:

```bash
cd pruebas && TG_PG_BIN="C:/Program Files/PostgreSQL/17/bin" node --test nadie-ve-lo-de-otro-postgres.test.js
```

(En PowerShell, antes: `$env:TG_PG_BIN = "C:\Program Files\PostgreSQL\17\bin"`.) Cada una
levanta su propia base: conviene correrlas de a pocas. En GitHub,
`.github/workflows/vigilar.yml` corre las pruebas en cada subida. La tabla de usura de
`app/creditos.js` se vence cada mes y su fila nueva se pone a mano, el último día, con
`node herramientas/traer-usura.js --escribir`: no hay ningún trabajo automático que lo haga.

Todo lo que arregla o cierra algo trae su prueba. Si una prueba estorba, se entiende qué
defendía antes de tocarla.

---

## Dónde está cada cosa

Cada archivo cuenta arriba, en su cabecera, para qué existe y qué decisiones lleva adentro.
Esto es solo el mapa.

### `app/` — lo que comparten las apps

- **La plata:** `motor.js` (las reglas, puro: sin pantalla ni red) y `puente.js` (traduce la
  cartera del panel a lo que ve el cliente). **Los comparten el panel y las apps a
  propósito**: es lo que evita que dos pantallas le muestren números distintos a la misma
  persona. `creditos.js` es el catálogo a cuotas y la tabla de usura; `calculadora-solicitud.js`,
  la calculadora del pedido y las condiciones de la propuesta; `platachat-reglas.js`, las de
  PlataChat; `comisiones.js`, las del equipo.
- **La cuenta:** `sesion-socio.js`, `cuenta.js`, `cuenta-abierta.js` (la casilla «Dejar mi
  cuenta abierta en este teléfono»), `clave-por-sms.js`, `ver-como.js` (el pase de un uso con
  que Joan mira la app como la ve un cliente), `aparato.js`, `ubicacion-ip.js`.
- **El registro:** `escaner-cedula.js` y `escaner-captura.js` (la cámara y el código de barras
  de la cédula), `ocr-cedula.js` (lo impreso), `rostro-en-vivo.js` (la selfie),
  `cuentas-pago.js` y `bancos-colombia.js` (dónde recibe la plata), `historia-laboral.js`,
  `fondos-pension.js` y `extractos.js` (papeles opcionales, cada uno con su autorización),
  `falta-la-cedula.js`.
- **La app por dentro:** `chat.js` y `chat-vivo.js`, `propuesta-en-la-app.js`,
  `respuesta-sola.js`, `sin-respuesta.js`, `pagar.js`, `invitar.js`, `pista-niveles.js`,
  `misiones.js`, `inicio-vivo.js`, `temporada.js`, `instalar.js`.
- **Para el panel:** `ficha.js`, `etapas.js`, `bases.js`, `gente.js`, `gestion-asesor.js`,
  `asesor-textos.js`, `cobranza-envio.js`, `revision-registro.js`, `revision-fotos.js`.
- `actualizar.js` busca la versión nueva y recarga solo cuando nadie pierde nada.
- Aparte: `cumplimiento.js` (de ahí sale `PLAY-FICHA.md`), `pagos-proveedor.js` (los pagos de
  PlataChat, todavía sin conectar) y `ruleta.js` (guardada: ninguna página la carga).
- `lib/` son las librerías de otros, guardadas aquí y sin llamar a nadie: cada carpeta dice de
  dónde salió (`ORIGEN.md`).

### `panel/` — lo de Joan y su equipo

- `crm.html` es el panel entero; `crm-movil.js`, su barra en un teléfono; `crm-remoto.js`, el
  panel de Joan en su celular **solo para mirar** (nunca escribe la cartera).
- `espejo.html` es el panel del bolsillo; `subir.html`, `traer.html` y `revision.html`, las
  tres herramientas de Joan: juntar carteras, estrenar un computador y revisar registros.
- La nube: `nube.js`, `nube-crm.js`, `historiales-auto.js`, `una-puerta.js` (juntar la cuenta
  de un cliente con su ficha), `chat-de-sesion.js`.
- Las pestañas y piezas: `cartera-painita.js`, `pagos-tumipay-crm.js`, `invitaciones-crm.js`,
  `extractos-crm.js`, `historia-laboral-crm.js`, `mapa-clientes.js`, `mapa-lugares.js` y
  `mapa/`, `agregar-prospectos.js`, `gerente-vende.js`, `lo-que-falta.js`, `sms-a-uno.js`,
  `tanda.js`, `mi-clave.js`, `laboratorio-chat.js`.
- `index.html` es la puerta corta (`/panel`), y `equipo.html` manda a `crm.html`.
- `pin-propio.js` (las reglas del PIN de cada aparato) y `cuadro-propio.js` (pedir un dato o
  copiar un texto con un cuadro de la página).

### Lo demás

- `base/` — `supabase.sql` es el comienzo; después van las migraciones, **en orden
  alfabético**, que es el orden en que se corren. Las de ahora se pueden correr dos veces, se
  paran solas si les falta lo de antes y terminan en una tabla que dice si quedaron. Las `comprobar_…`
  solo miran: `comprobar_20261224_una_fila_una_persona.sql` sirve cualquier día para ver
  cómo están los permisos.
- `supabase/functions/` — cada función tiene su `index.ts` (la puerta) y su `nucleo.mjs` (lo
  que hace, con pruebas). `supabase/una-pieza.mjs` las junta en un solo archivo.
- `herramientas/` — `servir.js`; `rejas.js` (la política de seguridad de cada página);
  `sitio-comun.js` (la cabecera y el pie de las cinco páginas de la web, que se cambian en
  `index.html` y se copian); `reloj-falso.js`; `traer-usura.js`; y los que
  arman los mapas, la marca y `PLAY-FICHA.md`, que no se edita a mano.
- `entrar/` es el enlace corto al cliente. `descargas/` explica cómo instalar y guarda el APK
  de quien ya lo tenía. `android/LEEME.md` cuenta cómo se arma. `medios/` es la moneda de la
  portada.
- `pruebas/` — además de las pruebas, los bancos que corren las páginas de verdad sin
  navegador: `banco-panel.js`, `banco-play.js`, `banco-registro.js`, `banco-socio.js`,
  `banco-platachat.js`, `banco-espejo.js`, `tumipay-de-mentira.js`; `pg-entero.js` levanta una base con todas
  las migraciones, y `sonda-de-permisos.sql` llama cada función como un extraño y anota qué
  alcanza a ver. Toda la gente de las pruebas es inventada.

---

## Lo que no se negocia

**Con la plata**

- Las cuentas las hacen `motor.js` y `puente.js`, y nadie más. Los números no se copian aquí:
  `REGLAS_VIGENTES_DESDE`, en `motor.js`, dice de cuándo son las reglas, y la app muestra esa
  fecha al pie. Si dos pantallas dan números distintos, lo primero que se mira es esa fecha.
- Al cliente se le habla en pesos y fechas, antes de que acepte.
- *Aunque te atrases, sigues siendo socio*: el nivel no baja y la garantía ganada no se borra.
- Tu Garantía no guarda plata de nadie: lo que se cobra desde la app pasa por una pasarela.

**Con los datos de la gente**

- Toda tabla lleva RLS y ninguna abre sus filas: se entra solo por funciones, y cada una mira
  la clave, la sesión o la firma antes de contestar. Las que corren con permiso de dueño fijan
  su `search_path`. Un cliente ve lo suyo; un asesor, su base; Painita va en su propio
  esquema.
- Lo que escribe una persona pasa por el escape de cinco caracteres antes de entrar al HTML, y
  los botones llevan un número o un identificador, nunca un nombre.
- **Las fotos tienen una sola puerta**, `fotoSegura()`: lo que no es una imagen no se pinta, y
  se dice que llegó algo que no es una foto.
- Un enlace a otro sitio lleva `rel="noopener noreferrer"` y una dirección armada con dígitos y
  `encodeURIComponent`. Nada se escribe en una ventana en blanco.
- Cada página lleva su política de seguridad, escrita por `node herramientas/rejas.js`. Los
  guiones van en archivos o con su huella: si se cambia uno de una página estricta, se vuelve
  a correr.
- En pantalla no sale nada técnico: qué pasó y qué puede hacer la persona. Para pedir un dato
  se usa `cuadro-propio.js`, no la ventanita del navegador.
- El service worker no guarda respuestas de la nube, fotos ni sesiones.
- La llave que va en las páginas es la pública de Supabase. Las demás viven solo en los
  secretos de Supabase.

---

## Publicar

GitHub Pages sirve la rama `main` en `tugarantia.net`: **lo que llega a `main` sale en vivo
en un minuto**. Se trabaja en una rama y Joan dice cuándo se publica.

1. **Si hay algo nuevo en `base/`, se corre antes**, y su tabla final tiene que salir toda en
   `true`. Si cambió una función de `supabase/functions/`, se sube también.
2. **Se sube la versión.** El número de `CACHE` en `sw.js`, y el mismo en `VERSION_SITIO` de
   las cinco páginas que se actualizan solas: `play/index.html`, `app/socio.html`,
   `platachat/index.html`, `panel/crm.html` y `panel/espejo.html`. Si cambió lo que ve el
   cliente, también `VERSION_APP` (o `VERSION_PLAY`); si cambió una regla de plata,
   `REGLAS_VIGENTES_DESDE`.
3. **Cada `.js` propio que cambió sube su `?v=` a ese número** en todas las páginas que lo
   piden y en `ARCHIVOS` de `sw.js`, y conserva su firma de llegada (`TG_LLEGARON`). Lo que no
   cambió se queda con su dirección. Así una página nueva nunca corre con un archivo viejo de
   alguna caché; `pruebas/la-pagina-nueva-no-corre-con-un-js-viejo.test.js` compara contra lo
   publicado y dice exactamente qué falta.
4. **`node herramientas/rejas.js`**, y después las pruebas completas en una copia limpia de lo
   que se va a subir.

Y dos cuidados de siempre:

- **Una sola copia publicada.** Dos copias no son un respaldo: son dos apps que se contradicen
  delante de un cliente.
- **Los `id` de los `.webmanifest` no se tocan**: si cambian, el teléfono cree que es otra app
  y las instaladas se rompen.

---

## Lo que nunca se sube

Este repositorio es público, y el sitio sirve todo lo que hay en él. Se quedan en el
computador, y `.gitignore` lo ayuda:

- los respaldos del panel (`respaldo-*.json`): son los datos de los clientes;
- cualquier llave o clave: `.env`, la de servicio de Supabase, las de la pasarela, la de firma
  de la app;
- los papeles de trabajo: notas, planes, recetas, estados y revisiones;
- datos de personas de verdad en pruebas, comentarios, fotos o mensajes de los commits.

En la raíz solo van dos documentos: este y `PLAY-FICHA.md`. Lo vigila
`pruebas/superficie-publica.test.js`.
