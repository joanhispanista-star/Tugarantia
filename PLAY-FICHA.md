# La ficha de Google Play — textos y respuestas

> **18-ago-2026 — Play está descartado como canal** (12 probadores × 14 días
> más los huecos de `legal/`): el APK se reparte directo por enlace — ver
> `android/LEEME.md`. Esta ficha se conserva LISTA por si la tienda se retoma;
> hoy no hay nada de esto que pegar en ninguna consola.

**Generado desde el código para el 2026-12-01.** No lo edites a mano: sale de
`app/cumplimiento.js`, que a su vez lee los campos de `app/cuenta.js` y las cifras de
`app/creditos.js`. Para regenerarlo:

```bash
node herramientas/ficha-play.js
```

> Se genera y no se escribe por una razón concreta: una declaración de Data Safety que
> no coincide con lo que la app hace es motivo de **suspensión**, y es de las pocas cosas
> que Google verifica de oficio. Si alguien agrega un campo al formulario y este archivo
> no se regenera, la prueba de `pruebas/cumplimiento.test.js` se cae.

---

## Datos de la ficha

| | |
|---|---|
| Nombre | Tu Garantía |
| Categoría | Finanzas |
| Tipo | Aplicación · Gratuita |
| Clasificación de contenido | Para todos |
| URL de política de privacidad | https://tugarantia.net/legal/privacidad.html |
| URL para borrar la cuenta | https://tugarantia.net/play/borrar-cuenta.html |

## Descripción corta

```
Crédito a 6 meses en cuotas. El costo total se ve antes de pedir.
```

65 de 80 caracteres.

## Descripción larga

```
Tu Garantía es un crédito de libre inversión a 6 meses, pensado para gente asalariada en Colombia.

LO QUE VES ES LO QUE PAGAS
Antes de pedir nada ves el costo completo: cuánto es cada cuota, en qué fecha cae y cuánto pagas en total. Sin cuotas de manejo, sin seguros y sin cargos aparte.

CÓMO FUNCIONA
1. Abres tu cuenta con tu celular. Te pedimos los datos con los que evaluamos el crédito.
2. Simulas el monto que necesitas y ves las 6 cuotas con su fecha.
3. Dejas tu solicitud. La revisamos y te respondemos por WhatsApp.

DIVULGACIÓN DEL CRÉDITO
Crédito de libre inversión en cuotas mensuales. Plazo mínimo: 3 meses. Plazo máximo: 6 meses. Tasa efectiva anual máxima: 23,99%. Ejemplo: por $500.000 a 6 meses pagas 6 cuotas de $88.683, para un total de $532.100 ($500.000 de capital y $32.100 de costo). Sin cuotas de manejo, sin seguros y sin cargos adicionales: el costo mostrado es el costo total. Tasa máxima legal vigente en Colombia: 29,27%.

LO QUE ESTA APP NO TE PIDE
No accede a tus mensajes, ni a tus llamadas, ni a tus contactos, ni a las fotos de tu galería. Solo usa la cámara en el momento de tomar una foto, tu ubicación una sola vez si la autorizas, y los archivos que tú mismo escojas si nos das tu historia laboral del fondo de pensiones. Con tus extractos, igual: solo los que tú escojas, y nunca la clave de tu cuenta.

TUS DATOS SON TUYOS
Puedes pedirnos que te digamos qué tenemos tuyo, que lo corrijamos o que lo borremos, cuando quieras y desde la misma app. Ley 1581 de 2012.
```

---

## Divulgación del crédito

Va en la ficha **y** dentro de la app, en la pantalla donde se pide. Los dos textos
salen de la misma función, así que no pueden decir números distintos.

| | |
|---|---|
| Plazo mínimo | 3 meses |
| Plazo máximo | 6 meses |
| TAE máxima | **23,99%** |
| Ejemplo · capital | $500.000 |
| Ejemplo · cuota | $88.683 × 6 |
| Ejemplo · costo | $32.100 |
| Ejemplo · total | **$532.100** |
| Techo legal del mes | 29,27% (Resolución 1908 de 2026) |

⚠️ **La TAE cambia cuando cambia el techo de usura**, que la Superfinanciera certifica
cada mes. Al agregar una fila a `TOPES` hay que regenerar este archivo y actualizar la
ficha en la consola. Julio fue 28,79% y agosto 29,66%: se mueve de verdad.

---

## Seguridad de los datos (Data Safety)

**Ningún dato se comparte con terceros.** No hay analítica, no hay publicidad, no hay
SDK de medición. **Todos se recogen del propio usuario**: ninguno se infiere ni se toma
del dispositivo.

### Archivos y documentos · Archivos y documentos

| Dato | ¿Obligatorio? | Para qué |
|---|---|---|
| Tu historia laboral del fondo de pensiones (el PDF) | No | Mirar dónde trabajas y cuánto cotizas cuando evaluamos tus solicitudes. *Opcional y con su propia autorización, aparte de la general. Solo el archivo que la persona escoge con el selector del teléfono: la app no pide permiso de almacenamiento ni abre la galería por su cuenta. La ve solo quien dirige el negocio, se guarda mientras la persona tenga cuenta y la puede quitar desde la app.* |

### Fotos y videos · Fotos

| Dato | ¿Obligatorio? | Para qué |
|---|---|---|
| Foto de tu rostro | No | Confirmar que la cédula es tuya. *Se guarda la FOTO y nada más. En el teléfono no se genera ninguna plantilla biométrica: el óvalo es un asistente de encuadre, y para tomarla sola un detector de caras corre dentro del teléfono; dónde ve la cara no se guarda ni sale de él. Después, en el computador de quien revisa el registro, se saca de la foto una plantilla para medir el parecido con la cédula, y se descarta al terminar: no se guarda en ningún lado.* |
| Pantallazos de tu historia laboral del fondo de pensiones | No | Mirar dónde trabajas y cuánto cotizas cuando evaluamos tus solicitudes. *Lo mismo que el PDF, si la persona prefiere pantallazos (hasta cinco) o pegarlos: solo los que escoge. Si pesan mucho, el teléfono los achica antes de enviarlos.* |
| Pantallazos de los movimientos de tus cuentas | No | Lo mismo que el extracto en PDF, si la persona prefiere pantallazos. *Hasta cinco, o pegados: solo los que escoge. Si pesan mucho, el teléfono los achica antes de enviarlos, y salen sin los datos ocultos de la imagen.* |

### Información de la app y rendimiento · Otros datos de la app

| Dato | ¿Obligatorio? | Para qué |
|---|---|---|
| Tu dirección IP y tu aparato | Sí | Reconocer un registro hecho desde el mismo aparato que otro, y detectar suplantación. *La IP y lo que anuncia el navegador los lee el servidor de la propia conexión. El modelo del celular, la versión del sistema y si entraste por la app los informa el navegador de tu teléfono al registrarte, al pedir y al aceptar (en iPhone el modelo no se puede saber). Todo esto se puede falsificar, así que no se usa solo para decidir nada. La IP dice la ciudad aproximada de la red, no tu casa. Para saber esa ciudad, la herramienta del equipo (no el teléfono) consulta la IP en ipwho.is, un proveedor de servicio de geolocalización fuera de Colombia que solo recibe la IP; solo con quien aceptó la política del 8-oct-2026 o posterior.* |

### Información financiera · Historial de compras

| Dato | ¿Obligatorio? | Para qué |
|---|---|---|
| Tus créditos y tus pagos | Sí | Es tu historial: lo que pediste, lo que pagaste y cuándo. *Lo genera el uso del servicio, no lo escribe el socio.* |

### Información financiera · Información de pago del usuario

| Dato | ¿Obligatorio? | Para qué |
|---|---|---|
| Dónde recibes la plata: Nequi, Daviplata, llave Bre-B o cuenta de banco (banco, tipo y número) | Sí | Enviarte el dinero de cada crédito, solo a cuentas a tu nombre. *Al menos una al registrarte; al aceptar cada crédito te preguntamos a qué cuenta se consigna. No se publica en el acompañamiento del registro ni viaja dentro de la sesión guardada en el teléfono.* |

### Información financiera · Otra información financiera

| Dato | ¿Obligatorio? | Para qué |
|---|---|---|
| Tu vivienda es | Sí | Vivienda propia y arriendo pesan distinto al evaluar cuánto te queda libre al mes. |
| A qué te dedicas | Sí | Decide qué más te preguntamos y cómo se mira la estabilidad de tu ingreso. |
| Cuánto llevas ahí | No | La antigüedad es lo que separa un ingreso estable de uno que puede parar el mes que viene. |
| Cuánto ganas al mes | Sí | Es la mitad de la cuenta de cuánto puedes pagar sin ahogarte. |
| Cuánto se te va fijo al mes | Sí | La otra mitad. Sin esto, el ingreso solo no dice nada. |
| Qué día te pagan | Sí | Para que la fecha de tu cuota caiga después de que te paguen, y no antes. |
| Los extractos de tus cuentas (Nequi, Daviplata o banco), en PDF | No | Medir el riesgo de prestarte y saber hasta cuánto proponerte cuando evaluamos tus solicitudes: miramos cuánto te entra y con qué regularidad. *Opcional y con su propia autorización, aparte de la general. Solo los archivos que la persona escoge con el selector del teléfono: la app no pide permiso de almacenamiento, no lee los mensajes del banco y nunca pide la clave de ninguna cuenta. Los ve solo quien dirige el negocio, se guardan mientras la persona tenga cuenta y los puede quitar desde la app.* |
| Cuáles plataformas marcas que usas (Nequi, Daviplata, bancos) | No | Lo mismo que los extractos: medir el riesgo de prestarte y saber hasta cuánto proponerte. *Con la misma autorización aparte de los extractos. Son casillas de una lista: no se escribe nada, no se confirma con ningún banco, y se borra al retirar la autorización.* |
| Lo que te pagamos por invitar | No | Pagarte lo que ganes invitando, y nuestra contabilidad. *Lo genera el uso del servicio, no lo escribe el socio: cuánto, por quién, qué día y a qué Nequi. Solo si invitas a alguien con tu código.* |

### Información personal · Credenciales de usuario

| Dato | ¿Obligatorio? | Para qué |
|---|---|---|
| Tu contraseña | Sí | Para que solo tú puedas entrar a tu cuenta. *No la guarda la app: la guarda el servicio de autenticación, cifrada. Nadie la puede leer, tampoco nosotros.* |

### Información personal · Dirección

| Dato | ¿Obligatorio? | Para qué |
|---|---|---|
| Ciudad | Sí | Define a qué corte y a qué gestión perteneces. |
| Barrio | Sí | Lo mismo, y ayuda a ubicarte si hay que visitarte. |
| Dirección | No | Opcional. Con la ciudad y el barrio nos basta para saber por dónde vives. |
| Cuánto llevas ahí | Sí | Cuánto tiempo llevas en un mismo sitio es de los datos que mejor predicen si te vamos a poder ubicar. |

### Información personal · Dirección de correo electrónico

| Dato | ¿Obligatorio? | Para qué |
|---|---|---|
| Tu correo | Sí | Para mandarte el contrato, los comprobantes y las condiciones de cada crédito. |

### Información personal · Nombre

| Dato | ¿Obligatorio? | Para qué |
|---|---|---|
| Tus nombres | Sí | Es a nombre de quién queda el crédito y el contrato. |
| Tus apellidos | Sí | Lo mismo: el contrato lleva nombre completo. |
| Nombre de una referencia | Sí | Alguien que te conozca: la miramos al evaluar tu solicitud. Nunca la llamamos para cobrarte (Ley 2300). |
| Nombre de otra referencia | Sí | Una segunda persona que te conozca: al evaluar tu solicitud, dos dicen más que una. |

### Información personal · Número de teléfono

| Dato | ¿Obligatorio? | Para qué |
|---|---|---|
| Tu celular (con el que entras) | Sí | Es tu usuario para entrar, y por ahí te llegan los avisos de pago. |
| Otro celular | No | Para poder ubicarte si el primero falla. Opcional. |
| Su celular | Sí | Sin número, la referencia no sirve de nada. |
| Su celular | Sí | Sin número, la segunda referencia tampoco sirve de nada. |

### Información personal · Otra información

| Dato | ¿Obligatorio? | Para qué |
|---|---|---|
| Dónde trabajas | No | Para confirmar el ingreso si hace falta. Opcional si eres independiente. |
| Tu cargo | No | Da contexto al ingreso que declaras. Opcional. |
| Qué es tuyo (mamá, amigo, compañero…) | Sí | Un familiar y un compañero de trabajo no dan la misma información. |
| Qué es tuyo (mamá, amigo, compañero…) | Sí | Dos referencias del mismo hogar no son dos: conviene que una sea de fuera. |
| En qué fondo de pensiones estás | No | Saber a qué fondo pedirle tu historia laboral, y mirarla cuando evaluamos tus solicitudes. *Con la misma autorización aparte de la historia laboral.* |
| El código con el que llegaste, si llegaste con uno, y lo que marcaste en sus dos casillas | No | Saber quién te invitó. Y solo si marcaste cada casilla: que esa persona vea tu primer nombre y qué datos te faltan, y que sepa cuando pagues a tiempo tu primer crédito, para pagarle por invitarte. *Cada casilla va aparte y nunca viene marcada. Lo que autorizas lo ve solo quien te invitó, nunca lo que escribiste. Se guarda qué marcaste, cuándo y con qué versión del texto, y cada una se retira por el chat.* |

### Información personal · Otros documentos de identificación

| Dato | ¿Obligatorio? | Para qué |
|---|---|---|
| Tipo de documento | Sí | Cambia cómo se valida el número y qué dice el contrato. |
| Número de documento | Sí | Identifica la cuenta y es con lo que entra a la app. |
| Fecha de expedición | Sí | Es el dato que piden las centrales de riesgo para confirmar que la cédula es de quien dice. |
| Foto de tu cédula | No | Confirmar que la cédula es tuya y que nadie pide crédito con tu nombre. *Opcional y con su propia autorización, aparte de la general.* |

### Ubicación · Ubicación aproximada

| Dato | ¿Obligatorio? | Para qué |
|---|---|---|
| Dónde estás al registrarte | No | Confirmar que quien se registra está donde dice estar. *Se pide UNA vez, con su propia autorización aparte, y solo si la das. La app no te sigue: no hay ubicación en segundo plano ni cuando está cerrada.* |

### Lo que la app NO recoge

- Contactos
- Mensajes SMS o de otras apps
- Registro de llamadas
- Archivos de audio (grabaciones de voz o música)
- Actividad de navegación
- Identificadores de publicidad
- Rendimiento de la app o registros de fallos
- Datos de terceros comprados o inferidos

---

## Borrado de la cuenta

Play lo exige desde la app **y** desde una URL pública sin instalar nada:

https://tugarantia.net/play/borrar-cuenta.html

Plazo: máximo 15 días.

**Se borra:**

- Tu cuenta y tu contraseña: dejas de poder entrar.
- Tu celular, tu correo y tu dirección.
- Los datos de tu empleo y tus ingresos.
- Tus referencias personales.
- Las fotos de tu cédula y tu selfie, si las diste.
- Tu historia laboral del fondo de pensiones y el fondo que nos dijiste, si nos los diste.
- Los extractos de tus cuentas que nos subiste y las plataformas que marcaste que usas, si nos los diste.
- El código con el que llegaste, si llegaste con uno, y lo que marcaste en sus dos casillas.

**Se conserva, y por qué:**

- **Los créditos que ya te desembolsamos y sus pagos** — mientras exista la obligación y el tiempo que exige la ley comercial. Es el soporte contable de una operación de crédito. Ni tú ni nosotros lo podemos borrar mientras la ley lo exija.
- **La constancia de tu autorización de datos** — el mismo tiempo. Es la prueba de que nos diste permiso. Borrarla nos dejaría sin cómo demostrarlo.

---

## Lo que falta, y no se puede generar

- **Capturas de pantalla**: mínimo 2, de 1080 px o más. Se toman de la app corriendo.
- **Gráfico destacado**: 1024 × 500 px.
- **Icono 512 × 512**: ya existe, en `app/icono-512.png`.
- **Los 7 huecos de `legal/`**: razón social, NIT, dirección, correo y celular. Una
  política de datos que dice `[NOMBRE]` no sirve, y es la URL que se declara acá.
- **La prueba cerrada**: 12 testers instalando durante 14 días seguidos antes de poder
  publicar en producción. Es la espera más larga y no se acorta.

