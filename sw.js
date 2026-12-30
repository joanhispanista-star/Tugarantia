/* Service worker único de Tu Garantía.

   ANTES ERAN DOS, uno por app, y no podía seguir así. Un service worker solo puede
   interceptar peticiones de su propia carpeta hacia abajo. Con el Panel en /panel/ y
   la app del socio en /app/, un service worker dentro de /panel/ podía GUARDAR
   ../app/motor.js en su caché pero nunca servirlo: la petición cae fuera de su
   alcance y se va derecha a la red. Resultado: sin señal, el Panel abría en blanco.
   Y motor.js y puente.js los comparten las dos apps a propósito, para que no haya
   dos verdades sobre las mismas reglas.

   Desde la raíz, el alcance cubre todo el sitio y el problema desaparece.

   ESTRATEGIA
   · Las páginas y los scripts van RED PRIMERO: una versión nueva llega apenas hay
     señal, que es lo que hace falta mientras esto se mueve tanto.
   · Los iconos y las imágenes van CACHÉ PRIMERO: no cambian casi nunca.
   · Los DATOS no pasan por aquí. Viven en localStorage del dispositivo y en Supabase.

   AL SUBIR UNA VERSIÓN NUEVA hay que subir el número de CACHE. Si no, los teléfonos
   que ya tienen la app siguen mostrando los iconos viejos. */

/* v4 — 13-ago-2026. Entra el Panel del bolsillo (panel/espejo.html) a la lista de
   precarga, y con él nube.js y su manifiesto.

   POR QUÉ NO BASTABA CON LA CACHÉ AL VUELO, que ya guardaba esos archivos: en la
   PRIMERA visita el service worker todavía no controla la página. Se instala
   mientras el HTML ya viene bajando, así que esa petición no pasa por él y el
   archivo no se guarda. Hacía falta abrir la app DOS veces con señal para que
   quedara servible sin datos. Medido el 13-ago sobre el sitio publicado: tras la
   primera carga, `caches.match(espejo.html)` daba false y solo el manifiesto
   había entrado; tras la segunda, los 22 archivos.
   Dos visitas es una condición que nadie recuerda, y esta es justamente la
   pantalla que se usa en la calle y sin señal. En la lista de abajo se descarga
   en el `install`, o sea de una.

   subir.html NO entra: es del computador, con internet y al lado del Panel. Meter
   79 KB en el teléfono de cada cliente para una pantalla que no van a abrir nunca
   sería pagar datos ajenos por nada.

   (v3 fue la entrada por código; v2, la bienvenida nueva y el sello de versión.)
   El número sube porque es lo que borra la caché anterior en `activate`. */
/* v5 — 14-ago-2026. Entra panel/tanda.js, que es donde viven los topes de
   contacto de la Ley 2300.

   NO ES UN ARCHIVO MÁS DE LA LISTA. La tanda se usa en la calle y sin señal, y
   espejo.html trata «no puedo comprobar los topes» como «no se puede escribir»:
   si tanda.js no está en la caché, el teléfono sin datos no abre la tanda y
   marca a todo el mundo como ya contactado. O sea que dejarlo fuera no rompería
   una función bonita — apagaría la pantalla justo el día de cobro. */
/* v6 — 18-ago-2026. La conexión a la nube viene de fábrica en socio.html.

   EL NÚMERO SUBE AUNQUE LA LISTA NO CAMBIE, y aquí importa más que nunca: el
   defecto que se arregla dejaba a los clientes sin poder entrar, y un teléfono
   que ya hubiera abierto la app rota tenía guardada esa copia. socio.html va
   red-primero, así que con señal se cura solo; el número obliga a soltar la
   copia vieja también a quien abra sin señal el primer día. */
/* v7 — 20-ago-2026. La plata del grupo sale de la vista del socio (decisión
   de Joan): sin el número nuevo, la app guardada seguiría mostrándola.
   v8 — mismo día, la segunda: entrada por celular o cédula. El primer
   cliente real del APK no pudo entrar porque su ficha no tiene cédula.
   v12 — 25-ago-2026: las tres puertas preguntan antes de pedir (nuevo se
   registra / con código entra). Sin subir el número, el cliente que ya tiene
   la app guardada seguiría viendo «solo por invitación».
   v9 — mismo día que v7-v8: la sesión se queda abierta y el socio puede
   cambiar su código. Con clientes reales entrando por primera vez, cada
   versión vieja en caché es un cliente confundido.
   v10 — 24-ago-2026: el CRM estrena el apartado Registrados (registro abierto).
   v11 — mismo día: la verificación por WhatsApp llega a la bandeja. */
/* v17 — 28-ago-2026: el enlace que el Panel le manda al cliente. crm.html y
   espejo.html dejan de poder mandar una dirección muerta, y el espejo en
   particular ya no la calcula desde donde esté abierto. El número sube porque
   el Panel del bolsillo se usa en la calle y puede estar servido desde la
   caché: sin subirlo, el espejo guardado en el celular de Joan seguiría
   metiendo el enlace viejo en cada WhatsApp que mande desde allá. */
/* v18 — 28-ago-2026 (tarde): entra el chat. Dos archivos nuevos, `app/chat.js`
   y `app/chat.css`, que cargan LAS TRES páginas — la app del socio, el CRM y el
   espejo. Van en la lista de precarga y no solo en la caché al vuelo por lo
   mismo que espejo.html en la v4: en la PRIMERA visita el service worker
   todavía no controla la página, así que esas peticiones no pasan por él y no
   quedan guardadas. Sin esto haría falta abrir la app dos veces con señal para
   que el chat se viera bien sin datos, y dos visitas es una condición que nadie
   recuerda.

   Ojo con el `.css`: la rama fresco-primero solo cubre html, js y webmanifest,
   así que la hoja va CACHÉ-PRIMERO. Por eso el número tiene que subir cuando se
   toque chat.css — si no, el teléfono que ya la tenga se queda con la vieja. */
/* v19 — 28-ago-2026 (noche). El número sube por un fallo que causó ESTE service
   worker, y conviene que quede escrito.

   La v18 estrenó `app/chat.js`. Un navegador que todavía tenía la v17 no lo
   tenía en su lista, y cuando la red falla la rama de abajo contesta a lo que no
   encuentra con `index.html` — pensada para una navegación, no para un
   `<script src>`. Resultado: `chat.js` llegaba siendo una página HTML, el módulo
   no existía, y `render()` del Panel se caía a media pintura. Desde fuera: «el
   CRM no abre», sin un mensaje que lo explique.

   Las dos páginas ya no dependen de ese archivo para arrancar —esa era la culpa
   de verdad, y está arreglada—, pero el número sube igual para que el que tenga
   la copia vieja la suelte de una en vez de curarse a la segunda visita. */
/* v20 — 28-ago-2026 (noche, tercera). Entra la guarda de HTTPS en las tres
   paginas. Sube el numero porque el navegador que tenga la copia vieja seguiria
   sirviendola en http:// — que es justo el origen equivocado del que hay que
   sacarlo. */
/* v21 — 29-ago-2026. La tasa pactable por credito: cambia el alta del CRM y
   los textos de socio.html que decian «siempre el 20%». Regla de plata, asi que
   tambien subieron REGLAS_VIGENTES_DESDE y VERSION_APP. */
/* v22 — 29-ago-2026. El acuerdo de prórroga: cambia crm.html (pactar, cumplir,
   deshacer, cola y calendario), puente.js (el pacto viaja en el paquete) y
   socio.html (la tarjeta del acuerdo). */
/* v23 — 29-ago-2026 (mismo dia): el buscador de clientes en el CRM. */
/* v24 — 1-sep-2026: la certificacion de usura de septiembre (Res. 1260: techo
   29,24%) y el token {nivel} que salia literal en los recibos. */
/* v25 — 2-sep-2026. LOS NIVELES POR GARANTIA (regla de plata: sube tambien
   REGLAS_VIGENTES_DESDE y VERSION_APP). Toca motor, puente, las tres pantallas,
   terminos e index. Orden de despliegue: primero esto; la re-sincronizacion de
   Joan puede ir en cualquier momento — la app nueva deriva el nivel LOCALMENTE
   del total y no lee el nombre del paquete, asi que ninguna combinacion de
   versiones revienta. */
/* v26 — 2-sep-2026 (segunda): el CRM acepta la clave de sincronizacion por el
   hash, para el traspaso entre pestañas del mismo navegador. */
/* v27 — 2-sep-2026 (tercera): el descuento de la mora llega al Panel del
   computador (cobro total, prorroga y acuerdo), con la misma ley del espejo:
   se reparte la plata que ENTRA y el perdon queda en p.condonaciones. Toca
   panel/crm.html y app/puente.js (la prueba de la mora sobrevive al 100%). */
/* v28 — 7-sep-2026: EL COBRO CON MONTO REAL en el Panel del computador (pedido
   de Joan): «¿Cuánto pagó?», atajos, perdón de mora Y de costo, «queda
   debiendo» y «queda a favor», con la ley (cuentasDelCobro) llevada a
   app/puente.js en vez de pegada como segunda copia. Toca panel/crm.html y
   app/puente.js. Tambien recoge la columna de descuentos por quincena del
   4-sep, que salio sin subir la cache. */
/* v29 — 8-sep-2026. REGLA DE PLATA (sube tambien REGLAS_VIGENTES_DESDE y
   VERSION_APP): el techo del costo pasa del 20% al 50% por decision de Joan
   (el 20% sigue de estandar), y EL CLIENTE YA NO VE PORCENTAJES, solo pesos —
   en la app, en la web y en los terminos. Toca motor.js, socio.html,
   index.html, legal/terminos.html y crm.html (alta con confirmacion aparte por
   encima del estandar; la prorroga con monto real del mismo dia). */
/* v30 — 8-sep-2026 (noche). El registro pide la cedula (el codigo de barras
   rellena los datos), el rostro (escaner en pantalla, sin biometria en el
   telefono) y la ubicacion; el CRM compara rostros y ve la huella del aparato.
   ZXing y face-api viven en app/lib (sin CDN). Toca play/, crm.html,
   cuenta.js y privacidad.html. */
/* v31 — 9-sep-2026. UNA SOLA PUERTA: 'No tengo mi codigo' ya no abre WhatsApp,
   lleva al registro, y en el CRM aparece la mesa de cruce que junta al que se
   registra con la ficha vieja sin duplicarla. El escaner del rostro dispara
   cuando de verdad hay una cara centrada y quieta (antes disparaba con el
   reloj). Toca socio.html, play/, crm.html, puente.js, cuenta.js, nube.js y
   cumplimiento.js. */
/* v32 — 9-sep-2026. LA VITRINA: la portada de play/ pasa a ser una calculadora
   de verdad (monto y plazo movibles, numeros del motor y la letra legal al
   lado), con la escalera del producto, la historia, la explicacion de como se
   sube, el boton de instalar y el rayo al tocar. Entran los archivos de play/ a
   esta lista, que llevaban fuera desde que existe la carpeta: sin ellos el
   boton de instalar prometia una app que no abre sin senal. */
/* v33 — 10-sep-2026. Nace panel/equipo.html: la app del gerente y del asesor,
   con las etapas PC/CR/CA/D-3..D0/M1A/M1B/M1-2. Entran tambien etapas.js,
   comisiones.js y bases.js, que el CRM ya carga. */
/* v34 - 10-sep-2026. Se va la pestana Invitaciones del CRM (ya nadie
   necesita un codigo para entrar: se registran solos) y cambia la pantalla de
   repartir: destino gerente O asesor, por cantidad o automatico por turnos.
   Toca panel/crm.html. */
/* v35 - 10-sep-2026. La gestion: el asesor tipifica desde su celular, el
   gerente ve que hizo con cada uno de sus asignados y Joan se las trae a su
   computador. Toca panel/crm.html y panel/nube.js. */
/* v36 - 10-sep-2026. El ojo para ver la contrasena en las tres puertas, y
   entrarEquipo deja de decir 'no encontre ese celular con esa contrasena'
   cuando la contrasena estaba bien y lo que faltaba era la migracion.
   Toca panel/crm.html. */
/* v37 - 10-sep-2026. archivos_de_registro estaba declarada stable y llevaba
   dos dias contestando 405 a TODA peticion: las fotos de la cedula de cada
   registrado existian y la ficha decia 'no subio fotos'. Toca panel/crm.html
   (archivosDe deja de tragarse el fallo) y tres migraciones. */
/* v38 - 10-sep-2026. Los clientes por fin le llegan al asesor (la tabla
   prospectos pasa a llamarse cartera y lleva tipo), y la sesion del equipo se
   renueva sola en vez de vencerse a la hora y culpar a la senal.
   Toca panel/crm.html. */
/* v39 - 11-sep-2026. El gerente crea asesores y reparte desde su celular, el
   asesor registra su WhatsApp y cada contacto queda anotado, y Joan trae lo
   que hizo el equipo antes de publicar para no pisarlo.
   Toca panel/crm.html. */
/* v40 - 14-sep-2026. El credito con garantia pasa a 2% mensual SOBRE EL SALDO
   (antes plano sobre el capital, que daba 48,3% E.A. y no cabia debajo del
   techo de usura), con minimo de un millon. Toca app/motor.js y los textos
   del Panel, que decian el precio viejo. */
/* v41 - 14-sep-2026. LA PUERTA UNICA. play/ pasa a ser el unico enlace que Joan
   reparte: nuevos y antiguos entran por ahi, se registran, y el que ya era
   cliente junta su historial desde Perfil con el codigo que ya tenia. Detras del
   login, cuatro pestanas —Credito, Historial, Chat de tres canales y Perfil—, la
   calculadora del credito con garantia abierta para todos, y las cuotas con
   fecha y monto una por una.
   Toca index.html, play/index.html, play/estilo.css y app/ficha.js (nuevo).

   v51 — 15-sep-2026. El cliente elige CUANDO paga (y esa eleccion saca al
   producto de la usura: de 12 dias de 30 por encima del techo a cero), y la
   ruleta del cupo de bienvenida. Toca play/index.html, play/estilo.css,
   app/motor.js y app/ruleta.js (nuevo, ENTRA AL CACHE).

   v52 — 15-sep-2026. Bajar la base de cobranza para mandarla por SMS o por voz
   desde una plataforma de afuera, con el monto de cada cliente en su fila y el
   filtro de la Ley 2300 aplicado antes de escribir la primera. Toca
   panel/crm.html y mete al cache app/cobranza-envio.js (nuevo) y panel/tanda.js
   (existia, pero solo lo cargaba el Panel del bolsillo).

   v53 — 15-sep-2026. Dos pestanas nuevas en el CRM (Cobranzas y Comercial), el
   mensaje con el TOTAL de todos los creditos del socio, el aviso de salida que
   Colombia exige, y el rayo de play/ con una rama de rama garantizada (el 6% de
   las veces salia con un solo nivel). Toca panel/crm.html, app/cobranza-envio.js
   y play/index.html.

   v54 — 15-sep-2026. La letra obligatoria hablaba de OTRO credito: con el
   deslizador en ocho millones decia «Ejemplo: por $500.000 (...) total
   $532.100» justo debajo de «En total vas a pagar $8.513.600». Lo vio Joan.
   Ahora el ejemplo sigue al deslizador. Toca play/index.html y
   app/cumplimiento.js.

   v55 — 15-sep-2026. La cifra grande amarilla no decia que era. Es la CUOTA,
   pero el titulo encima decia «mira cuanto te costaria», asi que se leia como
   el costo. Lo vio Joan en su propia pagina. Ahora la etiqueta va ARRIBA del
   numero y el titulo ya no promete un costo. Toca play/index.html y
   play/estilo.css.

   v56 — 15-sep-2026. El boton de WhatsApp del ASESOR no miraba la Ley 2300: ni
   hora, ni domingo, ni festivo, ni cuantas veces se habia tocado a esa persona.
   El modo de Joan si tenia ese freno; el del equipo no lo heredo nunca. Ahora
   si, distinguiendo vender de cobrar. Y el asesor tiene plantillas por
   situacion en vez de mandar siempre «Hola X». ENTRAN AL CACHE
   app/gestion-asesor.js y app/asesor-textos.js (nuevos).

   v57 — 15-sep-2026. Las pantallas del asesor: mandar SMS y voz desde su
   celular, su tabla de comisiones («Mi plata») y la vista «En vivo» de quien se
   esta registrando. Y en play/, el boton con el que el CLIENTE decide si quiere
   que su asesor lo acompane. Toca panel/crm.html, play/index.html y
   app/cobranza-envio.js.

   v58 — 15-sep-2026. LA REJA DEL TECHO DE USURA TENIA FECHA DE APERTURA. El 1
   de octubre la tabla de topes se vence y  daba por bueno
   cualquier precio: medido, el credito con garantia a 3 meses se pasa en 12 de
   los 31 dias de octubre, peor 32,81%. Ahora se compara contra el ultimo techo
   conocido. Toca play/index.html, app/creditos.js y app/cumplimiento.js.

   v59 — 15-sep-2026. «Tu negocio en cualquier parte»: el CRM por fin ENLAZA el
   Panel del bolsillo, subir.html y traer.html — estaban publicados y
   funcionando desde agosto, y no habia forma de llegar a ellos. Ademas pide
   almacenamiento persistente para que el navegador no pueda borrar la cartera,
   y el respaldo lleva fecha en el nombre y se anota cuando fue. Toca
   panel/crm.html.

   v60 — 15-sep-2026. Etapa 0 de conectar el CRM a la nube: guardar() ya no
   miente cuando el navegador se llena, y el espejo se invalida cuando la
   cartera se reemplaza entera (traer.html e importar()). Mas tres funciones
   puras en nube.js para sembrar el espejo sin tormenta de choques. Toca
   panel/crm.html, panel/nube.js y panel/traer.html.
   ENTRAN AL CACHE app/ficha.js —lo carga play/— y el motor, que play/ no cargaba
   antes; app/chat.js y app/chat.css ya estaban por la app quincenal. */
/* SUBIR EL NUMERO NO BASTA, Y COSTO UNA TARDE AVERIGUARLO (14-sep-2026).
   El navegador comprueba si este archivo cambio, pero esa comprobacion pasa
   por SU PROPIA CACHE HTTP. GitHub Pages manda max-age=600 en todo, asi que
   durante diez minutos el navegador se contesta a si mismo con el sw.js viejo,
   ve que no cambio, y no instala nada: el telefono se queda con la version
   anterior aunque el servidor ya sirva la nueva. skipWaiting y clients.claim
   —que estan puestos desde agosto— no ayudan: el problema es que nunca se
   entera de que hay uno nuevo.
   Por eso los cuatro sitios que registran este archivo lo hacen con
   updateViaCache:'none', que obliga a ir a la red. Si alguien lo quita, una
   correccion de plata puede tardar un dia en llegar al telefono del cliente y
   nadie se entera de que no llego. Hay un centinela en pruebas/motor.test.js. */
/* v42 - 14-sep-2026. El numero solo no bastaba: ver la nota de arriba y la del
   install. v41 alcanzo a instalarse en algun telefono con los archivos VIEJOS
   dentro, y ahi se habrian quedado hasta la proxima publicacion. Este numero
   fuerza una instalacion limpia, ya con el precache yendo a la red. */
/* v43 - 15-sep-2026. La ficha del registrado y el calendario del equipo dentro
   del CRM: el gerente y el asesor abren la ficha completa de alguien de SU base
   —con aviso si el nombre no cuadra— y agendan lo que quedaron de hacer.
   Toca panel/crm.html. */
/* v44 - 15-sep-2026. Los indicadores por asesor: el gerente ve la cartera de
   cobranza de cada uno, cuanta gente lleva sin tocar y como va trabajando, y
   cada cifra se abre en la lista de ESA gente. Toca panel/crm.html. */
/* v45 - 16-sep-2026. La contrapropuesta a cuotas: Joan le manda al cliente un
   plan con fecha y monto por cuota, armado con el mismo motor que despues cobra.
   Toca panel/crm.html, que pasa a cargar app/creditos.js —la tabla certificada
   del techo de usura— para no poder mandar un precio que se pase. */
/* v46 - 16-sep-2026. La calculadora con el total aparte y las cuotas una por
   una con su fecha; el plazo que el cliente escoge ahora SI viaja hasta la
   solicitud; y el rayo rehecho: corto, ramificado y vivo mientras el dedo esta
   puesto. Toca play/index.html, play/estilo.css y app/creditos.js (el techo que
   cabe se recuerda: 22 ms por cotizacion pasaron a 0,3). */
/* v47 - 16-sep-2026. LA TASA QUE SE PUBLICA ES LA DEL PLAN QUE SE IMPRIME AL
   LADO. La efectiva anual del credito con garantia se calculaba suponiendo
   cuotas cada treinta dias parejos; las de ese producto caen en los cortes, asi
   que con desembolso el 10 la primera cae a VEINTE dias y la tasa real es mas
   alta: hasta 33,07% donde la pantalla publicaba 26,82%. Ahora se mide con las
   fechas de verdad, en la puerta publica, en la letra obligatoria y en la reja
   del CRM. Toca app/creditos.js, app/cumplimiento.js, play/index.html y
   panel/crm.html. */
/* v48 - 16-sep-2026. Un adorno no puede apagar el negocio: si el lienzo del
   rayo no daba contexto 2d, el arranque lanzaba ANTES de pintar y la puerta
   publica quedaba en CERO letras. Ahora se pinta primero y se adorna despues.
   Y la linea de la garantia deja de afirmar «hoy tienes $0» cuando lo que pasa
   es que no se pudo preguntar. Toca play/index.html. */
/* v49 - 16-sep-2026. El chat estrena el autor `equipo`: sin el, lo que contesta
   un asesor se leia en el Panel como si lo hubiera escrito Joan. Toca
   app/chat.js, que cargan las tres pantallas. */
/* v50 - 16-sep-2026. El aviso de «no llegaron las reglas» existia desde siempre
   y NUNCA se ejecutaba cuando hacia falta: vivia al final del bloque y unas
   constantes de primer nivel leian los modulos antes. Si un <script src> no
   llegaba, la puerta publica quedaba en CERO letras sin decir por que — y este
   proyecto ya vio a este mismo service worker contestar index.html a una
   peticion de .js (ver v19). El guardian se mudo arriba del todo.
   Toca play/index.html. */
/* v61 - 15-sep-2026. CIEN CLIENTES CON CEDULA Y TODO. Las fotos del registro ya
   estaban en la nube y el CRM se hacia una SEGUNDA copia en base64 dentro del
   navegador: medido sobre el respaldo real de Joan, un socio pesa 1.904
   caracteres y sus tres cedulas 300.069, o sea que caben DIECISIETE clientes en
   el cajon de 5 MB. Ahora se anota un token de 33 caracteres que dice donde
   esta la foto y se trae al mirarla. Caben mas de mil.
   El campo conserva su nombre a proposito: motor.js da 38.000 de garantia por
   las tres fotos mirando solo si el campo tiene algo, asi que moverlas a un
   campo nuevo le habria borrado ese cupo a cada cliente sin un error a la vista.
   De paso: las fotos dejan de viajar a Supabase por tres caminos que nadie
   habia visto (el recibo de una cuota, la papelera al reves, y los comprobantes
   gemelos que se robaban la foto del otro), e importar() deja de llamar
   «invalido» a un respaldo que solo no cupo.
   Toca panel/crm.html, panel/nube.js, panel/subir.html y panel/traer.html. */
/* v62 - 16-sep-2026. COBRANZAS: que lo que se manda quede escrito. Tres fugas
   que se tapaban entre si. (1) Bajar el CSV no dejaba rastro: Joan manda 80
   mensajes desde su plataforma, el CRM no se entera, y al dia siguiente le
   ofrece a los mismos — ese segundo mensaje en la misma semana es el que la Ley
   2300 prohibe. Entra el boton «Ya les escribi por fuera», que pregunta el canal
   y QUE DIA llegaron. (2) Quien pidio SALIR seguia recibiendo si tenia el
   WhatsApp en otro numero: la lista de excluidos leia `telefono` y el mensaje va
   a waNum(socio). (3) Al anotar el contacto se buscaba al socio por telefono,
   con el mismo desfase, y lo que no emparejaba caia en un `if (!s) return;`
   mudo. Ademas el consejo de «no salio» mandaba a correr base/supabase.sql, que
   no contiene enviar_mensajes.
   Toca panel/crm.html y app/cobranza-envio.js. */
/* v63 - 16-sep-2026. Los botones que faltaban en Cobranzas: «Su historia»,
   «Anotar» y «Pago», en LAS DOS tablas —la de abajo gana botones y no gana
   casillas, porque mirar, anotar y cobrar no es contactar—. Mas el registro de
   los numeros de WhatsApp de Joan, en su propia clave (dentro de `config` el
   segundo aparato en subir le borraba la lista al primero, medido).
   La historia mezcla los dos libros de gestiones y NO reusa etiquetaGestion,
   que llamaria «sin gestionar» a cada WhatsApp real. Y no inventa un «hace 14 h»
   sobre una fecha sin hora.
   La anotacion decide si gasta el contacto de la semana con un hecho —quien
   busco a quien— mas el tipo, nunca con una casilla que Joan pueda apagar.
   Toca panel/crm.html y panel/nube.js. */
/* v64 - 16-sep-2026. La estrategia y el mensaje propio, lo ultimo que faltaba
   de lo que pidio Joan. Ocho estrategias que eligen ENTRE los que la Ley 2300
   ya dejo pasar: el filtro corre despues de armarTanda y sobre lo que ella
   devuelve, asi que es incapaz de agregar a nadie. Preguntan por la PERSONA y
   no por el credito, porque la deduplicacion conserva el de corte mas antiguo y
   mirar el credito haria desaparecer de «vencen hoy» a quien debe varios.
   Mas el editor de mensajes propios, con vista previa de lo que DE VERDAD sale
   (sinTildes borra tildes y emoji antes de medir) y con el contador midiendo el
   texto ya limpio. Y el arreglo de plata: `plantillas` REEMPLAZABA el mapa
   entero de nueve textos, asi que un mapa a medias le mandaba al cliente la
   palabra «undefined» pegada al aviso de salida. Ahora se mezcla.
   Toca panel/crm.html y app/cobranza-envio.js. */
/* v65 - 16-sep-2026. A quien respondio SALIR se le seguia escribiendo por una
   de las tres rutas de envio: la de a uno, la del asesor, no pasaba `sinSMS` en
   absoluto. Medido: con la lista cero mensajes, sin ella uno. La salida es
   obligatoria en Colombia y no depende de por que pantalla se mande.
   Y hay un segundo hueco que este arreglo NO tapa y queda dicho: `noSMS` no
   viaja en la cartera del equipo, asi que un asesor no tiene ni el dato. Se
   adopta la regla del resto del proyecto: si no se puede comprobar, no se manda.
   Toca panel/crm.html. */
/* v66 - 16-sep-2026. Entra la pestaña VENTAS, que Joan pidio con las bases y
   las herramientas. Casi todo estaba construido y repartido: las listas en
   Bases, la invitacion en Comercial, el embudo en etapas.js SIN pantalla, y la
   gestion solo visible en modo asesor.
   Y el embudo NO TENIA FINAL: `registrado` y `cliente` estaban declarados en
   ESTADOS_PROSPECTO y no los asignaba nadie —cero asignaciones en todo el
   repo—, asi que la conversion daba SIEMPRE cero. Ahora sale de los hechos: si
   el celular esta en la cartera se registro, si ese socio tiene creditos compro.
   Toca panel/crm.html. */
/* v67 - 16-sep-2026. SE CERRABA LA PAGINA AL TOMAR LA CEDULA. Joan lo vio
   registrandose el mismo. Al tomar el REVERSO se hacian TRES decodificaciones
   completas de la misma foto de celular —doce millones de pixeles son unos
   cuarenta megas de mapa de bits cada una— justo cuando el navegador acaba de
   volver de la camara y esta en su peor momento de memoria: 1600 para el codigo
   de barras, otra vez adentro del lector, y 900 para guardar. En un telefono
   barato el sistema descarta la pestaña.
   Y lo ultimo que se hacia era GUARDAR, asi que al volver no habia foto y la
   persona empezaba de cero.
   Ahora se decodifica UNA vez y de ahi salen los dos tamaños, y sobre todo: se
   guarda PRIMERO y se lee el codigo despues. Leer el codigo ahorra teclear;
   perder la foto no se ahorra con nada.
   Toca play/index.html. */
/* v68 - 16-sep-2026. LA PUERTA PUBLICA, PARA VENDER. Cinco cosas que pidio Joan
   mirando su propia pagina:
   1. El titulo dice «Tu credito rapido y facil» y ya no «a 6 meses».
   2. La cifra grande de la calculadora es LO QUE RECIBE, no la cuota. El costo
      total y la tasa efectiva anual NO se esconden —son divulgacion obligatoria
      y a eso se le dijo que no—: bajan a renglon. La cuota se queda en el pie,
      en negrita, porque es con lo que una persona decide si puede pagar.
   3. Las seis cuotas con su fecha se PLIEGAN en las dos calculadoras. Siguen
      enteras, a un toque: lo que estorbaba era media pantalla de renglones
      entre la cifra y el boton, no el dato.
   4. La calculadora del credito con garantia perdio su parrafo de teoria y bajo
      detras de «Abre tu cuenta». No se borro: es un producto que se vende.
   5. Entra la gente dibujada con tres razones cortas, y la plata que cae dentro
      de la calculadora. Todo en SVG y CSS: cero imagenes, cero red, cero marcas
      ajenas y ni una palabra de «aprobado».
   Toca play/index.html y play/estilo.css. SI ESTE NUMERO NO SUBE, el telefono
   que ya visito el sitio se queda con la hoja vieja y sirve el markup nuevo
   desnudo: la hoja se pide cache-primero, solo el html y el js van a red. */
/* v69 - 17-sep-2026. LA LETRA OBLIGATORIA HABLABA DE OTRO CREDITO, y esta vez
   en la calculadora de abajo, la del credito con garantia. La tarjeta decia «En
   total vas a pagar $2.080.528» y tres centimetros mas abajo, en la linea que
   existe para cumplir la ley, «para un total de $1.071.154». Medido sobre las
   124 combinaciones de monto y plazo del deslizador: 123 se contradecian.
   Es el mismo defecto que se arreglo el 16 en la calculadora de arriba, en la
   mitad que aquel dia no se toco.
   Y de paso, el mismo tipo de error una capa mas abajo: la cache de esa letra
   no llevaba la FECHA en la llave, asi que una pestaña abierta cruzando la
   medianoche seguia publicando la respuesta de ayer. Importa porque este
   producto NO se puede anunciar 38 de cada 91 dias —su peor plazo se pasa del
   techo de usura— y el guardian que lo tapa se estaba apagando por la cache.
   Toca play/index.html y app/cumplimiento.js. SI ESTE NUMERO NO SUBE, el
   telefono que ya visito el sitio se queda con el cumplimiento.js viejo y la
   contradiccion sigue en pantalla aunque el repo este arreglado. */
/* v70 - 17-sep-2026. LA VUELTA DE LA CAMARA DEVOLVIA AL CLIENTE AL LOGIN.
   Joan: «el cliente toma la foto de la cedula y la pagina lo devuelve y
   nuevamente tiene que ingresar la contrasena». No era la foto: era donde cae
   la persona al volver. La camara del sistema hace que un telefono barato
   descarte la pestaña y recargue; el paso se guardaba desde el 9-sep pero el
   arranque solo lo leia si la direccion terminaba en #registro, y
   pintarRegistro nunca la ponia. Quien abre tugarantia.net/play/ —que es el
   enlace que el CRM reparte por WhatsApp— caia en la portada, delante de la
   caja que pide celular y contrasena. Reproducido recargando el banco.
   Con el mismo numero entran: la sesion que sobrevive la recarga (no se
   guardaba en ninguna parte, asi que cualquier recarga cerraba la cuenta,
   tambien justo despues de crearla), el borrador que se escribe mientras se
   teclea, las fotos que solo sube la pestaña que las tomo, y la caja de la foto
   que deja de decir «Listo» cuando el telefono no dejo guardarla.
   Toca play/index.html. SI ESTE NUMERO NO SUBE, el telefono del cliente sigue
   sirviendo la pagina vieja desde su cache y el defecto continua aunque el
   repo este arreglado — que es exactamente lo que dice el bloque de abajo. */
/* v71 - 17-sep-2026. «TU GARANTIA, POWERED BY NEXECO», pedido de Joan: que su
   nombre salga de la pagina y que se vea quien responde detras. Entra en las
   tres cabeceras que ve el cliente (la puerta publica, la app del socio y la
   portada del dominio).
   LO QUE **NO** CAMBIO, Y ES A PROPOSITO: legal/terminos.html y
   legal/privacidad.html siguen identificando a Joan persona natural. Eso no es
   marca, es la identificacion de quien responde, y la Ley 1581 y el Estatuto
   del Consumidor la exigen con nombre o razon social, documento o NIT,
   direccion y contacto. Un «powered by» no identifica a nadie. Pasara a NEXECO
   el dia que su NIT este escrito; mientras tanto el documento dice la verdad.
   Toca play/index.html, play/estilo.css, app/socio.html e index.html. EL
   NUMERO SUBE POR LA HOJA: play/estilo.css se sirve cache-primero, asi que sin
   esto el telefono que ya visito el sitio pinta el «powered by» sin su estilo. */
/* v72 - 17-sep-2026. UNA FOTO A LA VEZ. Medido: no habia nada que impidiera
   tocar la caja del frente mientras el lector todavia masticaba el reverso, y
   cuando eso pasa se SUMAN los dos picos de memoria — unos 48 MB de la segunda
   decodificacion encima de los ~25 MB que el lector tiene vivos. Entre 76 y 84
   megas, en el peor momento del telefono y justo cuando la persona acaba de
   volver de la camara. Ese es el caso que de verdad descarta la pestaña.
   Es el hermano del defecto que se arreglo el 16 DENTRO de una foto (tres
   decodificaciones de la misma) y que quedo abierto ENTRE dos.
   Con el mismo numero: el <input> se vacia siempre (suelta los 3-4 MB del
   archivo de la camara y deja reintentar con la misma foto de la galeria) y el
   lienzo del escaner del rostro deja de reservarse entero en cada cuadro —eran
   unos 33 MB por segundo de basura durante todo el escaneo—.
   Toca play/index.html. */
/* v73 - 18-sep-2026. El atajo «Gratis ($0)» en la hoja de la prorroga. Joan lo
   necesita HOY para un descuento a un cliente de verdad, asi que el numero sube
   para que el CRM se releve de una en su navegador en vez de esperar a la
   segunda visita. Toca panel/crm.html. */
/* v74 - 18-sep-2026. El boton de la prorroga desaparecia en silencio cuando el
   credito estaba en plan de pagos o no admitia prorroga, y por eso Joan no
   encontraba como hacer un descuento. Ahora se dice el motivo en la hoja. */
/* v75 - 21-sep-2026. La hoja del cobro ahora DICE que el precio lo pone Joan.
   Era la tercera vez que pedia «poder hacerle descuento a la prorroga» y las
   tres veces el codigo ya lo hacia: el campo acepta cualquier numero desde el
   8-sep y los atajos existen desde el 18. Lo que faltaba era una frase en
   pantalla; una funcion que nadie encuentra vale lo mismo que una que no
   existe. Toca panel/crm.html. */
/* v76 - 21-sep-2026. EL REGISTRO YA NO SE PIERDE AL VOLVER DE LA CAMARA, y la
   cedula se ESCANEA en vivo. La causa de fondo, confirmada con el codigo de
   Chromium: Android nunca restaura el sessionStorage de una pestaña, y ahi
   vivian el paso, la contraseña en curso y la marca que autorizaba subir las
   fotos. El paso y el dueño de las fotos pasan a localStorage; la contraseña
   se confirma al final si la relanzada se la llevo; la cedula se lee del video
   dentro de la pagina (sin salir a la app de camara, que es lo que mataba al
   navegador), con marco, animacion y autollenado; el lector de la foto fija
   deja de reintentar para siempre; y todas las contraseñas tienen ojo.
   Toca play/index.html, play/estilo.css y entra app/escaner-cedula.js (nuevo).
   SI ESTE NUMERO NO SUBE, el telefono del cliente sigue con el registro que se
   pierde. */
/* v77 - 21-sep-2026 (tarde). TRES COSAS QUE LA PANTALLA DECIA AL REVES, y una
   la escribi yo ayer. (1) «La fecha de expedicion esta impresa en el frente»:
   NO — en la cedula amarilla esta en el RESPALDO, encima del codigo de barras,
   al lado de la firma del Registrador, y la frase solo se pintaba despues de
   leer ese codigo, o sea que era falsa para el 100% de quien la veia.
   (2) La caja de respaldo de la selfie se llamaba fot_selfie_fallback y
   tomarFoto busca fot_selfie: la foto se guardaba y subia bien, pero la
   pantalla seguia diciendo «este navegador no dejo encender la camara» y los
   tres avisos que SALVAN la foto no se pintaban nunca. (3) Los dos catch
   vacios de la subida se tragaron trece dias de fotos perdidas: la funcion de
   la base reventaba SIEMPRE («huella» era variable y columna a la vez) y el
   cliente veia «Listo». Ahora la subida deja rastro y solo borra del telefono
   lo que el servidor confirmo. Y a quien lleva la cedula nueva —la gris, sin
   codigo de barras— se le dice, en vez de dejarlo esperando.
   Toca play/index.html y app/cuenta.js. FALTA PEGAR base/20260921_arreglo_huella.sql:
   sin eso el servidor sigue sin guardar una sola foto.
   SI ESTE NUMERO NO SUBE, el telefono del cliente sigue con la pantalla que miente. */
/* v78 - 21-sep-2026 (noche). LA PRIMERA CLIENTA DE VERDAD VIO SU CEDULA EN
   ESPEJO, y la culpa fue de servir una funcion nueva desde DOS archivos con
   estrategias distintas. Su telefono recibio el HTML y el JS de ese dia pero
   la HOJA del 18: el CSS solo paso a red-primero en la v77, y el service
   worker que decidia en SU carga era el anterior, que servia play/estilo.css
   desde su cache. Sin las diez reglas nuevas del escaner mandaron las de base
   —caja 3:4 y transform scaleX(-1)—: cedula espejada, sin marco y sin linea
   que barra. O sea «una foto normal», que fue como lo describio Joan. Y la
   caja 3:4 recorta el cuadro 9:16, asi que el codigo de barras cayo a ~2 px
   por modulo y tampoco autolleno nada.
   Subir este numero NO arreglaba esa visita: arregla la SEGUNDA. Cualquiera a
   quien ya se le hubiera mandado el enlace tenia una visita rota pendiente.
   Por eso el CSS del escaner se mudo al <style> EN LINEA de play/index.html,
   que llega siempre fresco porque el HTML va red-primero desde el dia uno —
   igual que el del rostro. La regla que queda escrita: una funcion nueva no
   puede depender de dos archivos que se sirven con estrategias distintas.
   Toca play/index.html y play/estilo.css. */
/* v79 - 21-sep-2026 (noche, segunda). EL QUE YA TIENE CUENTA Y SE VUELVE A
   REGISTRAR YA NO PIERDE SUS FOTOS. Es la otra mitad de lo de Sofia, y era una
   causa distinta a la hoja rancia de la v78.
   Sacado de auth.users, no supuesto: ella ya tenia cuenta desde el 18-sep. Al
   registrarse otra vez el 21, registrar_abierto —que es idempotente por
   celular— volvio a dejar sus datos en la bandeja de Joan, pero el signup
   contesto «ya existe» y enviarRegistro se cortaba ahi con un mensaje. Sin
   sesion, subirArchivosRegistro ni siquiera se llama. Por eso Joan veia su
   informacion y no veia ni una foto: no es un caso raro, es el de cualquiera
   que se registre dos veces, que en un producto de barrio pasa todo el tiempo.
   Ahora se entra con la contraseña que la persona acaba de escribir: si es la
   de esa cuenta sigue como si nada y sus fotos suben; si no lo es, se le dice
   sin regañarlo y con el celular ya puesto en la caja de entrar.
   Y el «Escoge…» que Joan vio como una respuesta mas: queda deshabilitado y
   oculto en vez de borrado — borrarlo haria que el navegador escogiera la
   primera opcion solo, y el cliente mandaria un dato que nunca eligio.
   Toca play/index.html. */
/* v80 - 21-sep-2026 (noche, tercera). EL ESCANER QUE PARECE AVANZADO, en las
   DOS camaras. Joan lo pidio dos veces: «quiero que se vea animado como
   escaneando» y «que parezca un escaneo muy avanzado», para la cedula Y para
   la cara.
   Se rehizo en CSS y salio del lienzo. El marco, la mascara y las cuatro
   esquinas se repintaban DIEZ VECES POR SEGUNDO sobre un lienzo del tamano de
   la caja para ensenar algo que solo depende del estado — y eso es trabajo del
   hilo principal justo mientras la camara entrega cuadros y el lector
   decodifica. Ahora la mascara sale de un box-shadow, las esquinas se cierran
   con una transicion, la reticula entra con un desvanecido y el barrido
   arrastra una estela. Lo hace el compositor y no cuesta nada.
   LA REGLA QUE NO SE NEGOCIA: el verde, la reticula y el latido solo aparecen
   cuando medirTarjeta dice de verdad que hay una tarjeta quieta, con luz y
   enfocada. Un escaner que se ve igual con la cedula puesta y apuntando al
   techo es decoracion, no una senal. El rostro ya lo hacia desde el 9-sep;
   ahora las dos camaras se sienten el mismo aparato.
   Toca play/index.html. */
/* v81 - 21-sep-2026 (noche, cuarta). JOAN NO APARECE, y el trato es el de un
   amigo. Pedido suyo: «no quiero que le digas al cliente que joan decide» y
   «recuerda ser cortes con los clientes, la idea es ser el amigo del cliente y
   no ser rudos».
   Las dos frases que lo nombraban («La plata te la entrega Joan despues de
   revisar» y «Joan te escribe por WhatsApp y la entrega el») se reescribieron
   sin nombres propios. Y once mensajes de error pasaron de orden a compania:
   «Escribe tu celular» -> «Nos falta tu celular»; «Sin tu autorizacion no
   podemos abrir la cuenta. Es un requisito de la ley.» -> se explica para que
   sirve la casilla y de su lado.
   LO QUE NO SE HIZO, Y ESTA VIGILADO: Joan pidio decirle al cliente que «el
   algoritmo esta verificando la informacion». Hoy eso seria FALSO. Se barrio
   motor.js, creditos.js, cumplimiento.js y las funciones de base/: lo unico
   automatico que existe es el CALCULO de la propuesta y unos frenos contra el
   abuso. No se verifica ni un solo dato del cliente — ni Registraduria, ni
   central, ni nada. Hay un centinela que impide escribir esa frase, y se borra
   el dia que se encienda una verificacion de verdad, en el mismo commit que la
   enciende y no antes.
   Toca play/index.html. */

/* v82 — 22-sep-2026. EL CHAT ES EL UNICO CANAL, Y EL CREDITO SE PIDE A LA MEDIDA.
   Joan: «el chat como unico canal continua y tambien el credito a medida y que
   las fotos queden guardadas, escribe el codigo y migra».

   EN LA BASE (tres migraciones aplicadas y probadas llamandolas de verdad, no
   solo creandolas — la leccion del cuerpo con «huella», que se creo bien y se
   rompio al primer uso):
   - 20260914b_tres_canales: chat_escribir_sesion, chat_leer_sesion, mi_cuenta,
     vincular_cuenta, llave_de_sesion. El chat de play/ llevaba semanas llamando
     a funciones que no existian y contestando 404.
   - 20260922_a_la_medida_y_ayuda: solicitudes.pedido_monto/plazo/nota, la
     play_solicitar que acepta de 50.000 a 50.000.000 y dice POR QUE cuando
     rechaza, y la tabla ayudas_clave con su freno.
   - 20260922b_desempate: mi_solicitud y solicitar_primer_credito ordenaban por
     creada_en sin desempate. Lo encontro la prueba, no una lectura: dos
     solicitudes en el mismo segundo y devolvian una al azar.

   EN LA APP:
   - SALE EL NUMERO DE JOAN. Con WA_NEGOCIO se fue abrirWhatsApp(), y once
     frases que prometian WhatsApp ahora dicen «en el chat de la app». Dos de
     ellas ya eran falsas al escribir esto: decian «el chat todavia no esta
     encendido» horas despues de encenderlo.
   - «Olvide mi contrasena» deja un recado en ayudas_clave en vez de abrir
     WhatsApp. NO puede usar el chat: el chat exige sesion y quien olvido la
     contrasena es justamente el que no puede abrirla.
   - El monto a la medida: el deslizador se queda y al lado hay una casilla para
     escribir cualquier cifra, mas una linea para decir para que la quiere.
   - El CRM muestra esa nota, lo que pidio si Joan ya contrapropuso, y la lista
     de recados. La migracion prometio esa pantalla en su propia cabecera.

   LO QUE NO SE HIZO, Y SIGUE VIGILADO: la frase «el algoritmo esta verificando
   la informacion». Se volvio a barrer el sistema y sigue sin verificarse ni un
   solo dato del cliente. El centinela de v81 sigue en pie.

   LO QUE NO SE PUDO PROBAR: las fotos. El arreglo del 21-sep esta puesto, pero
   registro_archivos sigue en CERO filas porque nadie se ha registrado desde
   entonces. No esta probado en produccion, y decir lo contrario seria
   exactamente lo que este archivo existe para impedir.
   Toca play/index.html, panel/crm.html y legal/privacidad.html. */
/* v83 — 22-sep-2026. EL COTEJO DE LA CEDULA.
   Joan: «enciende la verificacion de la cedula».

   Y LO PRIMERO ES QUE NO ES UNA VERIFICACION, aunque se pidiera con esa
   palabra. La app, al leer el codigo de barras del respaldo, RELLENA el
   formulario con lo leido, y el paso del escaner va ANTES del de identidad. En
   el caso normal lo declarado y lo leido son la MISMA CADENA, byte a byte,
   porque el codigo lleno la casilla — no porque nadie comprobara nada. Un
   veredicto «coincide» seria un sello que se pinta solo.

   Por eso los cuatro estados dicen QUE PASO y no si algo coincide:
   sin_codigo (no llego lectura, que NO significa que tecleara), intacto (se
   leyo y nadie lo toco), retocado (corrigio algo compatible con la misma
   persona) y no_cuadra (el numero de documento cambiado a mano, un nombre sin
   relacion, un tipo de documento imposible o un menor de edad). Solo el ultimo
   interrumpe a Joan; el estado bueno es MUDO.

   LO QUE SE ARREGLO DE PASO, y ya estaba vivo mintiendo en el CRM:
   · «(coincide con lo declarado: —)»: un hueco con una raya escrita a mano que
     se lee como un veredicto.
   · «No se leyo el codigo de barras (escribio los datos a mano)»: FALSO. Hay
     tres caminos que dejan la huella vacia con la cedula perfectamente
     escaneada (fotos de otro registro, sin sesion de Supabase —le paso a la
     primera clienta real— y nada que mandar).
   · archivos_de_registro seguia sin desempate en su «order by creado_en desc
     limit 1»: con dos fichas del mismo celular, las fotos y el cotejo podian
     caer en la que Joan no esta mirando.

   EL CENTINELA DEL «ALGORITMO VERIFICA» NO SE AFLOJO: SE AMPLIO. Esto no
   verifica identidad contra ninguna fuente, asi que esa frase seguiria siendo
   falsa. Y tenia dos huecos: no cruzaba el pegado de cadenas ('El algoritmo
   esta ' + 'verificando') y no cubria «estamos verificando» ni «datos
   verificados».

   PENDIENTE DE JOAN: la migracion base/20260922c_verificacion_cedula.sql NO
   esta aplicada — la sesion de Supabase pedia entrar y no se escriben sus
   credenciales. Hasta que la pegue, el CRM dira que falta correrla.
   Toca panel/crm.html. */
/* v84 — 22-sep-2026. LO QUE LE FALTABA AL COTEJO PARA NO PODER MENTIR.
   Tres huecos que marco la revision del diseno, y el primero era el UNICO
   punto por el que este diseno podia mentir:

   · «VOLVER» + REESCANEAR BORRABA LA EVIDENCIA. El boton «Volver» deja
     regresar al paso de la cedula despues de haber corregido la identidad, y
     un reescaneo llamaba otra vez a anotarCedulaLeida, que pisaba lo corregido
     EN SILENCIO. Quien reescaneaba salia «intacto» aunque hubiera corregido:
     el cotejo decia exactamente lo contrario de lo que paso. Ahora se anota
     que campo toco la persona y un escaneo posterior no pisa un campo ya
     tecleado. Esa marca la pone el telefono, asi que es una PISTA para Joan y
     nunca una prueba: el veredicto lo sigue calculando el servidor comparando
     los textos, sin creerle a esa marca.

   · EL COTEJO SOLO SE VEIA ABRIENDO LA FICHA, y el unico estado que importa es
     justo el que hay que poder ver sin abrir nada. Ya hay distintivo en la
     bandeja, DE UNA SOLA CARA: ambar solo cuando lo escrito contradice al
     codigo, nada en los otros tres casos. «Sin lectura» va a ser la mayoria de
     las fichas y no dice NADA de la persona: pintarlo ya seria insinuar.

   · EL SEXO DEJA DE GUARDARSE, como el RH y por la misma razon: viajaba en
     huella.cedula_leida desde que existe el escaner y no lo mira nadie. Un
     dato personal guardado «por si acaso» es recogido de mas (Ley 1581).

   Y el cliente por fin se entera, con la frase mas fuerte que se puede decir
   sin mentir: habla del ORIGEN del texto («estos tres datos no los escribiste
   tu») y nunca de la persona. El centinela gano dos reglas mas, incluida la
   trampa fina —«comprobamos que tus datos coinciden con tu cedula»— que suena
   identica a la frase honesta y no lo es.

   2.052 pruebas. La migracion SIGUE SIN APLICAR: Supabase pedia entrar.
   Toca play/index.html, app/escaner-cedula.js y panel/crm.html. */
/* v85 — 22-sep-2026. EL COTEJO YA ESTA APLICADO Y COMPROBADO.
   Los dos bloques de arriba decian «la migracion NO esta aplicada» porque
   Supabase pedia entrar. Joan entro y se aplico. Se deja escrito aqui porque un
   comentario que se queda viejo es un defecto: en este repo un comentario
   desactualizado ya tuvo una app mostrando 1 medio de 221.

   COMO SE COMPROBO, que es lo que vale (el cuerpo de una PL/pgSQL compila en la
   PRIMERA LLAMADA, y asi se perdieron trece dias de fotos):
   · plpgsql_check sobre las cinco funciones: ningun error. El unico aviso es
     `guardados text[] := '{}'` en una linea que ya estaba viva.
   · Siete comprobaciones LLAMANDOLAS de verdad, dentro de una transaccion que
     se deshace. La que importa: una lectura basura NO se lleva por delante ni
     las fotos ni la huella — el defecto de los trece dias, servido a proposito.
   · Por HTTP contra la base real: verificar_registro_foto contesta 400 «clave
     incorrecta» (la ve PostgREST y la reja funciona) y cedula_cotejar,
     cedula_repetida y registro_archivos_guardar contestan 401. Ningun 404.
   · cedula_repetida cerrada a la llave publica, que era el riesgo peor: abierta
     seria un oraculo para preguntar «¿esta cedula es cliente de Joan?» una por
     una.
   · archivos_de_registro gano el desempate que le faltaba.
   No toca ningun archivo servido: sube solo para que el numero no mienta. */
/* v86 — 22-sep-2026. EL CHAT CONTESTA DONDE LE ESCRIBIERON.
   Joan: «arregla el chat mal enrutado». Y lo rompimos nosotros ayer.

   QUE PASABA. Al encender el chat de tres pestañas (20260914b) nacio la columna
   «canal» con default 'servicio'. Pero chat_responder —la funcion con la que
   Joan contesta desde el Panel— es de agosto y hace
   «insert into mensajes (cedula, de, texto)» SIN canal. Y la que lee el cliente
   filtra por canal. O sea: quien preguntaba por su credito en «Creditos nuevos»
   veia su mensaje sin respuesta para siempre, y la de Joan estaba en otra
   pestaña. Con el WhatsApp fuera desde ayer, ese cliente se quedaba sin ningun
   canal que funcione.

   EL ARREGLO DE FONDO VA EN LA BASE, no en la pantalla: si no se dice el canal,
   chat_responder contesta en el del ULTIMO MENSAJE DEL CLIENTE. Asi la
   respuesta cae donde el esta mirando por si sola. El parametro existe para
   escoger a proposito, no para que la correccion dependa de que el Panel se
   acuerde de mandarlo. Y hay una prueba que lo exige.

   Ademas: chat_de devuelve el canal de cada mensaje y marca visto SOLO lo que
   se leyo (antes marcaba los tres al leer uno, asi que el contador decia cero
   con mensajes sin contestar en otra pestaña), y la bandeja dice en QUE canal
   hay pendientes.

   EN EL PANEL: las MISMAS tres pestañas que ve el cliente, para que lo que Joan
   mira sea lo que el cliente mira. Se abre en la que tiene algo sin leer, nunca
   en una fija: abrir siempre en «Servicio» es exactamente como se pierde de
   vista lo que entro por Cobranzas.

   NO se tocan chat_escribir ni chat_leer, el camino viejo de app/socio.html:
   esa app no tiene canales y sus mensajes caen en 'servicio', que es donde
   tienen que caer.

   APLICADA y comprobada el 22-sep: PostgREST acepta p_canal en chat_responder y
   en chat_de, y llamarlas SIN canal sigue resolviendo — o sea que panel/espejo
   (el Panel del bolsillo), que llama con tres argumentos, no se rompe y encima
   enruta bien solo.
   2.069 pruebas. Toca panel/crm.html y app/chat.js. */
/* v87 — 22-sep-2026. FUERA LA RULETA, Y SE PUEDE BORRAR UNA CUENTA PARA REPETIR
   LA PRUEBA.

   LA RULETA SE FUE ENTERA de las dos pantallas. Joan: «mejor quitemos la
   ruleta». Prometia en la puerta publica «todos los que abren su cuenta
   empiezan en 100.000 de cupo» y no habia nada que lo entregara: su funcion ni
   siquiera existe en la base, asi que el boton fallaba y le echaba la culpa al
   internet del cliente — en el punto mas alto del embudo, justo despues de que
   la persona hizo el esfuerzo de registrarse.

   Y NO se arreglo corriendo la migracion que faltaba, que era lo obvio. Al
   mirar que reparte: el premio es fijo (100.000 de cupo) pero el perfil de
   cliente nuevo tiene cupo CERO a proposito —lo dice creditos.js: es lo que
   hace que la solicitud pase por Joan—. Encenderla solo habria cambiado «revisa
   tu internet» por prometer 100.000 y decir «En revision» dos pantallas
   despues. Mover la mentira no es quitarla.

   app/ruleta.js, base/20260917_ruleta.sql y pruebas/ruleta.test.js se quedan en
   el repo: son correctos y la migracion nunca se aplico. El modulo lleva ahora
   un aviso de que hoy no lo carga ninguna pantalla, y las once pruebas que
   exigian que la rueda ESTUVIERA se dieron vuelta: ahora exigen que NO este.

   BORRAR UNA CUENTA PARA REPETIR LA PRUEBA. Joan prueba el registro con la
   misma persona varias veces y el celular es la identidad del negocio, asi que
   al segundo intento el signup contesta «User already registered». Desde el CRM
   hay un boton por fila que borra la cuenta de acceso, las fotos, la ficha, las
   solicitudes y el chat.

   LO QUE NO BORRA, y es la decision que importa: socios_historial, que es la
   CARTERA de Joan. Solo la DESVINCULA. Un delete de mas ahi —escrito con la
   mejor intencion por «dejarlo todo limpio»— le borraria un cliente de verdad
   por repetir una prueba. Hay un centinela dentro de la migracion que revienta
   si alguien lo mete, y una prueba que impide quitar el centinela.

   2.070 pruebas. Toca play/index.html, play/estilo.css, panel/crm.html y
   app/ruleta.js. */
/* v88 — 22-sep-2026. EL ENLACE VUELVE A ABRIR LA PORTADA, Y SE LEE LO QUE UNO
   ESCRIBE.

   EL FALLO QUE VIO JOAN CON UNA CLIENTA: «desde el link te lleva directo a
   crear cuenta y no a la pagina de inicio, creo que algo se rompio». No lo
   rompio nada de esta semana: llevaba ahi desde el 17-sep.

   pintarRegistro(paso) llama a guardarPaso(PASO) SIEMPRE, incluido el paso 0.
   Asi que bastaba con tocar «Abrir mi cuenta» UNA vez y cerrar para dejar un
   checkpoint {paso:0} en localStorage, y el arranque manda al formulario a todo
   el que tenga un checkpoint fresco, sin mirar en que paso iba. Durante las 24
   horas siguientes, CADA visita al enlace caia en el formulario.

   Y es peor de lo que parece: la portada es donde esta «¿Ya abriste tu cuenta?
   Entra con tu celular y la contraseña». Quien YA tenia cuenta y volvia por el
   enlace no encontraba por donde entrar — lo mandaban a registrarse otra vez y
   al terminar le decian que ese numero ya existe. Es lo mismo que le paso a la
   primera clienta real, por otro camino.

   ARREGLO: un checkpoint en el paso 0 es «abrio el formulario y no hizo nada».
   No hay nada que restaurar. Solo a partir del paso 1 —donde esta la camara,
   que es el caso para el que se escribio todo esto— se devuelve a la persona a
   su paso. Lo tecleado en el paso 0 no se pierde: el borrador se guarda por
   tecla. Hay una prueba que reproduce el caso de Sofia y que se comprobo que
   FALLA sin el arreglo.

   LAS CASILLAS DONDE SE ESCRIBE, BLANCAS CON LETRA NEGRA, en los dos modos.
   Joan: «no quiero que sea oscuro donde uno escribe si no blanco con letras
   negras». No era un color mal elegido: los campos usan var(--papel) y
   var(--tinta), que en MODO OSCURO del telefono valen #151113 y #EDE7E4. El
   telefono de la clienta estaba en oscuro y escribia en negro sobre negro. Se
   fija solo en las casillas donde se teclea; el resto de la pantalla sigue
   respetando el modo del telefono.

   EL OJO DE LA CONTRASEÑA, discreto y dentro de la barra: 20px de trazo con 44
   de zona tocable (achicar el icono no puede achicar el blanco al que apunta un
   dedo), gris en reposo, tinta cuando muestra, sin fondo ni borde.

   2.077 pruebas. Toca play/index.html. */
/* v89 — 22-sep-2026. UN COMENTARIO SIN ABRIR SE ESTABA TRAGANDO UNA REGLA.
   Joan: «el boton de ver contraseña se ve muy feo». No estaba mal diseñado:
   estaba SUELTO.

   Al mover la hoja del escaner dentro de play/index.html el 21-sep se perdio
   la apertura de un comentario largo. Un navegador no da NINGUN error por eso:
   lee toda la prosa como si fuera un selector y sigue hasta la primera llave,
   asi que se come entera la PRIMERA REGLA que venga detras.

   La que se estaba comiendo era .clave-caja{position:relative}, justo la que
   ancla el ojo DENTRO de la barra de la contraseña. Sin ella el ojo, que esta
   posicionado en absoluto, se cuelga de otro antepasado y aparece donde no va.
   Llevaba asi un dia entero. Y costo dos veces: la regla nueva del fondo
   blanco, escrita justo ahi, tambien desaparecio, y hubo que perseguirla
   preguntandole al navegador que reglas le aplicaban al campo.

   Hay una prueba nueva que recorre TODAS las hojas del proyecto caracter a
   caracter (contar las aperturas no sirve: los comentarios de CSS no anidan)
   y otra que exige que esa regla concreta siga viva. Se comprobo que fallan
   con el defecto puesto.

   2.087 pruebas. Toca play/index.html. */
/* v90 — 22-sep-2026. QUE JOAN SE ENTERE.
   Joan: «que me aparezca en el crm al ver la informacion del cliente o que le
   llegue una notificacion a mi crm y yo ver».

   EL CUELLO DE BOTELLA NO ERA LA PANTALLA, ERA EL AVISO. El ciclo del credito
   YA cerraba entero —el cliente pide, la fila se guarda con lo que pidio en sus
   palabras, Joan contrapropone, el cliente lo ve y acepta— y fallaba en un solo
   punto: nadie le avisaba. Un cliente que se registra y escribe a las nueve de
   la noche no existia hasta que Joan abriera el CRM y tocara tres botones.

   · _convsEstado NO SE ASIGNABA NUNCA. Se declaraba con un comentario que
     explica por que existe —«no te ha escrito nadie» y «no pude preguntar» son
     OPUESTOS— y ni el then ni el catch lo tocaban. Asi que tras una consulta
     que SI funciono y devolvio cero, la bandeja decia «todavia no he
     preguntado», y tras un corte de red decia lo mismo. Era prerrequisito: un
     contador encima de eso multiplica la mentira.
   · UN RELOJ DE 45 SEGUNDOS, solo con la pestaña a la vista. 45 y no 20 a
     proposito: clave_ok usa una secuencia GLOBAL de intentos que cada acierto
     devuelve a cero, asi que preguntar mas seguido le repone a un atacante los
     diez intentos que tiene para adivinar la clave, varias veces por minuto.
   · TRES CONTADORES con TRES estados: un numero, un cero comprobado, y «no pude
     preguntar». Un 0 que tambien significa «no pude mirar» se deja de mirar.
   · EL GLOBO DEL NAVEGADOR, que es lo que Joan llama notificacion. No necesita
     VAPID ni service worker ni servidor: la API Notification la llama la propia
     pagina. Solo avisa de lo que SUBIO, o cada 45 segundos repetiria lo mismo.
   · EL PIE HONESTO: «Te aviso mientras esta pestaña este abierta. Ultima vez
     que pude preguntar: 10:42.» Sin esa letra, un contador que solo se mueve
     con el CRM abierto esta prometiendo lo que el codigo no hace.
   · EL CLIENTE SIN FICHA TIENE CARA. chat_conversaciones hace left join con
     socios_historial, asi que sin ficha llegaba nombre vacio y la lista pintaba
     «Socio» pelado: el que va a negociar su primer credito era justo el que
     Joan no podia reconocer. Ahora sale su celular, que es la llave del hilo.

   Y EL PRECIO ROTO DE LA PUERTA PUBLICA, que llevaba dos semanas a la vista:
   el commit del 8-sep que paso los porcentajes a pesos hizo una sustitucion
   automatica sobre «5%» y se comio el «$1» junto con el cierre de la etiqueta.
   Se veia el atributo de estilo impreso en pantalla, en la tarjeta que dice
   cuanto cuesta prestar. Hay un centinela nuevo para esa clase de destrozo.

   2.093 pruebas. Toca panel/crm.html, app/chat.js e index.html. */
/* v91 — 22-sep-2026. EL PLAZO SE PIDE, Y EL OJO DEL CRM.
   Joan: «que el cliente pueda elegir el monto que quiera y el plazo que quiera
   desde la calculadora», y «el boton de ver contraseña se ve muy feo».

   EL MONTO SI, EL PLAZO NO, y la diferencia no es de pantalla. Un monto por
   encima del cupo es una peticion que Joan contrapropone hacia abajo con el
   producto que ya tiene. El plazo no: el motor con el que Joan cotiza LANZA un
   RangeError fuera de 1..6 y el formulario de contrapropuesta esta clavado al
   mismo rango, asi que una solicitud a 24 cuotas entraria y el no tendria con
   que responderle. Se quedaria muerta en la bandeja.

   Asi que entra como PETICION ESCRITA, en la casilla hermana de la del monto.
   Viaja pegada a pedido_nota —no a p_meses, que el servidor rechazaria— y la
   ayuda dice lo que de verdad pasa: «lo leemos con tu solicitud y te
   contestamos por el chat». Nunca que se lo dan.

   Y LA OTRA MITAD, que hoy no existia: el formulario de contrapropuesta le
   DICE a Joan que el cliente pidio otro plazo, en vez de recortarlo en
   silencio con un Math.min. Antes contestaba 6 a quien pidio 10 sin saberlo, y
   el cliente lo leia como que no lo escucharon.

   EL OJO DEL CRM, igual que el de la app: 20 px de trazo, 44 de zona tocable,
   sin fondo. Y alternarOjo dejo de hacer btn.textContent, que BORRABA el dibujo
   y devolvia el emoji al primer toque: ahora alterna una clase.

   2.101 pruebas. Toca play/index.html y panel/crm.html. */
/* v92 — 22-sep-2026. FOTOS EN EL CHAT. VIDEO NO.
   Joan: «este chat tambien quiero que se puedan enviar imagenes y videos».

   EL NUMERO DECIDE, y esta medido: una foto comprimida como las comprime esta
   casa son 73 KB; un video de 10 segundos de un celular normal son 15 a 21 MB.
   El plan gratis tiene 500 MB de base y al pasarlos la base entera se vuelve DE
   SOLO LECTURA —no llega una factura: deja de poderse desembolsar, cobrar y
   contestar el chat—. Con video son 25 archivos EN TOTAL, para siempre. Con
   fotos, unas 4.700. Ademas el navegador no puede recomprimir video.

   Y en todo el repo no hay una linea que pida video; lo que si se pide, por
   nombre y tres veces, es la FOTO DEL COMPROBANTE DE PAGO. Eso es lo que se
   construyo, y el boton lo dice con esas palabras.

   POR QUE UNA TABLA APARTE: mensajes.texto tiene un CHECK de 1 a 1.000
   caracteres y una foto son cien mil. No cabe por un factor de cien.

   Y CUELGA DEL MENSAJE con on delete cascade, no de la cedula. Eso no es un
   detalle de esquema: es lo que hace que chat_olvidar —que ya existe porque la
   politica de datos se lo promete al socio (Ley 1581)— se lleve tambien las
   fotos sin que nadie tenga que acordarse.

   DOS TAMAÑOS: la miniatura (240 px, unos 6 KB) viaja con el hilo y la grande
   solo cuando alguien la abre. Sin eso, una conversacion de veinte mensajes con
   fotos bajaria dos megas en cada apertura, con los datos del cliente.

   TRES REJAS: el video lo frena un CHECK en la BASE y no la pantalla (una
   pantalla se cambia); nadie ve la foto de otro, porque el id es correlativo y
   sin esa comprobacion cualquiera con sesion se baja los comprobantes de todos
   los clientes; y hay un tope de 60 por conversacion, que RECHAZA en vez de
   borrar la mas vieja en silencio.

   La fuente de la imagen se comprueba antes de pintarla y no se escapa y ya: de
   un src se sale con «x" onerror=», asi que escapar no alcanza.

   2.121 pruebas. Toca app/chat.js, app/chat.css, play/index.html y crm.html. */

/* v93 — 22-sep-2026, la misma noche. LO DE ARRIBA ERA VERDAD A MEDIAS, y la
   mitad que faltaba era un agujero de los caros.

   «La fuente se comprueba antes de pintarla»: solo la MINIATURA. La foto
   grande, en los DOS visores, se pintaba cruda dentro de un atributo. Y el
   CHECK de la base solo exigia que la cadena EMPEZARA por data:image/, asi que
   «data:image/png;base64,AAAA" onerror="…» entraba entera.

   El camino: se manda esa «foto» SIN miniatura, para que en la bandeja salga
   como un adjunto que no cargo, con el pie que uno quiera —«no se ve, abrela»—.
   Al tocarla, el visor abria window.open() SIN direccion, y un about:blank asi
   HEREDA EL ORIGEN: el guion corria DENTRO del CRM, donde vive la clave de
   sincronizacion. Con esa clave, chat_foto_panel(clave, 1), (clave, 2)… —el id
   es correlativo— se baja el comprobante de todos los clientes.

   Arreglado en tres capas: la frase que dice que cuenta como foto vive en UN
   sitio (CHAT.esFoto) y la usan los dos visores; la fuente se ASIGNA como
   propiedad y la foto se abre DENTRO de la pagina (que ademas arregla que en
   Android el navegador bloqueaba la pestaña y la persona se quedaba mirando);
   y el CHECK de la base pasa a mirar la forma entera, miniatura incluida.

   Y de paso: el tipo que declara el telefono ya no decide si algo es una foto
   —hay Android que lo manda vacio sobre una foto perfecta—. Decide el
   decodificador, que es quien de verdad lo sabe.

   2.142 pruebas. Base: 20260922g y 20260922h. */

/* v94 — 22-sep-2026. SEIS COSAS QUE LA PANTALLA DE LA FOTO DECIA Y NO ERAN
   VERDAD. Ninguna expone datos ni plata; todas rompen la regla de la casa.

   La peor: «Ya nos mandaste muchas fotos POR AQUI. ESCRIBENOS y las
   revisamos», con las DOS mitades falsas. El conteo no filtraba por canal ni
   por fecha: eran 60 en total, los tres canales juntos, Y PARA SIEMPRE. Y la
   salida que ofrecia no existe — no hay funcion que borre UNA foto, solo la
   conversacion entera y sin vuelta atras. Al cliente 61 se le ofrecia un
   tramite que solo se podia cumplir destruyendole el historial, y sin aviso a
   nadie: Joan se habria enterado el dia que un socio dejara de mandar
   comprobantes. Ahora el tope es por mes (20260922i) y se dice asi.

   Las otras cinco: «espera un momento» cuando el freno son 15 minutos; el
   progreso pintado en la caja de error, igual que un fallo; el pie de la foto
   recortado a mil en silencio por la base; «revisa tu internet» para un 404 o
   una sesion vencida, que no son el internet de nadie; y abrir una foto que
   falla se quedaba MUDO.

   Y la politica de privacidad ya declara las fotos del chat, con su fecha al
   dia: guardarlas sin declararlo es tratamiento no declarado (Ley 1581), y un
   comprobante trae el nombre y la cuenta de un tercero por diseno.

   2.155 pruebas. Base: 20260922i. */

/* v95 — 22-sep-2026. EL CORTACIRCUITO. Todos los frenos de las fotos eran POR
   CLIENTE (60 al mes, 400.000 caracteres, 20 mensajes cada 15 min) y ninguno
   miraba el TOTAL. Un tope por cliente protege de UN cliente; el registro no
   comprueba el celular, asi que se pueden abrir cuentas en bucle.

   Al pasar los 500 MB del plan gratis la base entera queda DE SOLO LECTURA. No
   llega una factura: deja de poderse desembolsar, registrar un pago y
   contestar el chat, y el primer aviso es un cliente diciendo que la app no le
   deja hacer nada. 20260922j corta en 150 MB de fotos (unas 1.500 reales, 68
   por cliente) y deja 350 MB de aire para lo que no se puede parar nunca.

   Y borrar una cuenta ya dice QUE fotos se lleva: «fotos» contaba solo la
   cedula y la selfie; las del chat se iban con el cascade sin contarse en
   ningun sitio, asi que Joan leia «fotos: 0» mientras se borraban cuarenta
   comprobantes.

   2.162 pruebas. Base: 20260922j. */

/* v96 — 22-sep-2026. LOS ROLES DE ASESOR Y GERENTE, ENCENDIDOS.

   El hallazgo: no habia que construirlos, habia que ENCENDERLOS. Seis
   pantallas del asesor, el tablero del gerente con 18 indicadores, el embudo
   de 12 etapas y la agenda estaban escritos desde el 10 y el 15 de septiembre.
   De las TRECE funciones que necesitan, existia UNA. Las otras doce contestaban
   404 -- por eso cada Publicar preguntaba «si no pude traer lo que hizo tu
   gerente, publico igual?».

   FASE 0: arreglar antes de aplicar. Los tres defectos de Infobip que
   20260919 repetia del 16-sep (el sender vacio hacia que NO saliera ni un SMS,
   nunca); el agujero de capacidad mas grande del repo (registro_vivo_publicar,
   abierta a anon, sin comprobar que las fotos fueran fotos: 200 filas llenaban
   los 500 MB y la base queda de SOLO LECTURA); y esa misma funcion dejaba
   PISARLE el registro a otro en mitad de su registro acompanado. Mas
   mi_alcance, que fallaba ABIERTO, y dos asignaciones el mismo dia que
   empataban y dejaban a dos asesores viendo al mismo cliente.

   FASE 1: que la plata llegue. Habia DOS tapones detras del visible y no
   estaban en ningun documento: el CRM nunca publicaba los montos (las columnas
   se quedaban en null para siempre) y el boton de enviar se bloqueaba solo
   porque modoEquipo() vacia DB.socios a proposito. Ahora viajan saldo,
   saldo_total, fecha_pago, creditos y el SALIR -- decision de Joan, con los
   riesgos delante -- y el aviso del Publicar dice la verdad en vez de prometer
   «ni cuanto debe».

   Y se dice DE CUANDO es la cifra: el monto no esta guardado, lo recalcula el
   CRM contra hoy. Publicar el lunes y no volver hasta el viernes hacia que el
   asesor cotizara un saldo de lunes y el cliente quedara debiendo cuatro dias
   de mora, con el pantallazo del SMS en la mano.

   2.179 pruebas. Base: 20260911, 20260919, 20260922k y 20260922m. */

/* v97 — 22-sep-2026. FASE 2: LOS INDICADORES DEL ASESOR.

   Tres cosas que ya existian a medias. indicadoresDe() calculaba quince cifras
   desde el 15-sep y SOLO las usaba la vista del gerente: el asesor veia sus
   numeros unicamente en la pantalla de su jefe. «Mi plata» explicaba las reglas
   de comision perfectamente y no decia un solo peso de lo suyo -- para un
   comercial, ese es EL indicador. Y envios_asesor_hoy() estaba escrita,
   concedida, con un comentario que explicaba que existia para avisar ANTES de
   tocar el boton... y no la llamaba nadie.

   La plata del asesor no se puede calcular en su celular: el libro de
   comisiones se deriva de socios, prestamos, registros y asignaciones, y en
   modo equipo DB esta vacio a proposito. Asi que se calcula en el CRM de Joan y
   viajan CINCO NUMEROS -- no el libro, que son centenares de movimientos con
   socio_id adentro y seria mandar la cartera por otra puerta.

   Y UN ARREGLO QUE NO ERA DE ESTA FASE: esta misma tarde se le cambio la FIRMA
   a registro_vivo_borrar para que pidiera el testigo y EL CUERPO NUNCA LO MIRO.
   La prueba contra la base real dio bien POR LA RAZON EQUIVOCADA: comprobaba
   que despues del borrado ajeno se pudiera seguir publicando, y eso pasa igual
   si la fila se borro. Probar que algo corre no es probar que haga lo que dice.

   2.201 pruebas. Base: 20260922n. */

/* v98 — 22-sep-2026. FASE 4: RETIRAR A ALGUIEN NO PUEDE HACER DESAPARECER SU
   CARTERA.

   asesor_retirar hacia una sola cosa: marcar estado='retirado'. Las
   asignaciones seguian apuntando a ese celular y mi_alcance solo devolvia
   gente activa. Asi que el retirado no veia nada (correcto) Y SU GERENTE
   TAMPOCO veia a los clientes que llevaba, ni podia reasignarlos, porque para
   reasignar hay que poder verlos.

   Esa gente no daba un error: dejaba de estar. Con treinta clientes en
   cobranza a nombre de alguien que se fue, eso es un mes de cartera en
   silencio -- y el unico sitio donde seguian existiendo era el computador de
   Joan, que es justo el que su mano derecha no tiene delante.

   Y habia una segunda mitad: asesor_retirar NO TENIA UN SOLO LLAMADOR. Existia
   en la base desde el 11-sep y no habia boton en ninguna pantalla.

   Ahora: el gerente alcanza a los suyos aunque esten retirados (el retirado
   sigue sin ver nada); retirar EXIGE decir a quien le pasa la gente y el
   servidor contesta cuanta es para que la pantalla pregunte; la asignacion
   vieja no se pisa, para que la comision le siga tocando a quien lo llevaba en
   su fecha; y se puede reactivar.

   2.219 pruebas. Base: 20260922p y 20260922q. */

/* v99 — 22-sep-2026. EL CHAT CON EL EQUIPO.

   Joan: «el chat tambien debe funcionar para yo hablar con los asesores de
   cobranza o con el gerente». Un hilo suyo con cada persona -- no una sala,
   para que llamarle la atencion a alguien no sea delante de los demas -- y por
   ahora solo el habla con el equipo.

   TABLA APARTE. En `mensajes` la conversacion se identifica por `cedula`, y esa
   llave es la del CLIENTE: llave_de_sesion devuelve su cedula si vinculo y su
   CELULAR si no. Un asesor tambien se identifica por celular. Juntarlos seria
   poner dos cosas distintas bajo la misma llave y confiar en que nunca
   coincidan.

   Y la tabla guarda 'miembro'/'jefe' pero DEVUELVE 'socio'/'panel', que es lo
   que entiende app/chat.js. Asi la base no dice «socio» de un asesor -- una
   mentira en el esquema es donde mas caro sale -- y el pintor no se toca ni una
   linea: las dos pantallas heredan la burbuja, la hora, el «Lo vio» y el
   agrupado por dia que ya estaban probados.

   Las dos funciones del asesor NO reciben un parametro que diga de quien: el
   celular sale de la sesion, asi que la pregunta «el hilo de otro» no tiene
   donde escribirse. Hay centinela que revienta si algun dia se le anade uno.

   2.241 pruebas. Base: 20260922r. */

/* v100 — 22-sep-2026. FOTOS EN EL CHAT CON EL EQUIPO.

   Joan: «agrega las fotos al chat del crm». La migracion del chat del equipo
   habia dejado dicho que no las llevaba y por que: 'eso pide su tabla, su tope
   y su cortacircuito'.

   SE COPIA LO QUE YA COSTO CARO ESTA MISMA TARDE con el chat de los clientes,
   y eso es lo importante: la fuente se comprueba ENTERA desde el primer dia
   (no solo el prefijo, que era por donde entraba el 'onerror'), la MINIATURA
   tambien (era el cebo), el tope lleva VENTANA (sin ella la foto 61 no entra
   nunca mas) y hay CORTACIRCUITO (todos los demas topes son por persona, y un
   tope por persona protege de una persona).

   EL REPARTO DE LOS 500 MB, en un sitio: chat_fotos 150 MB, fotos_equipo 50 MB,
   registro_en_vivo 20 MB. Quedan ~280 MB para creditos, pagos y fichas. Tres
   tablas repartiendose el mismo plan gratis: si cada una pone su numero sin
   mirar a las otras, la suma se pasa y nadie lo nota hasta que la base se
   vuelve de solo lectura.

   Los dos visores usan el mismo mostrarFoto que ya era seguro: comprueba la
   fuente y la asigna como PROPIEDAD, nunca construye HTML.

   2.259 pruebas. Base: 20260922s. */

/* v101 — 22-sep-2026. FASE 3: «CUANDO COBRAR», por la fecha de verdad.

   Joan: 'tener organizado cuando tienen que pagar para preparar la cobranza'.
   Solo es posible desde la fase 1, cuando la fecha empezo a viajar.

   'Mi base' agrupa por ETAPA -- D-3, D0, M1A -- y la etapa es una etiqueta
   RELATIVA: dice 'faltan tres dias', no QUE DIA. Para preparar la jornada hay
   que mirar una lista y decir 'estos cinco son de hoy', no traducir
   mentalmente nueve siglas. Y sobre todo: en 'Mi base' toda la mora cae en dos
   o tres etapas revueltas; aqui el de hace veinte dias sale ANTES que el de
   ayer, que es el orden en que hay que llamar.

   Cada grupo lleva su plata, y no es decoracion: diez personas que deben cien
   mil no son lo mismo que una que debe un millon, y con una lista de nombres
   eso no se ve.

   Y se marca a quien NO se puede contactar, preguntandole a la MISMA funcion
   que decide al tocar el boton. Sin esa marca, el asesor abre los vencidos,
   llama al primero, y resulta que ya lo llamo el martes.

   DOS FALLOS QUE CAZARON LAS PRUEBAS: la marca escribio el motivo 'horario',
   que NO EXISTE (son 'hora' y 'hora_sabado'), asi que un sabado por la tarde
   la lista decia 'ya lo tocaste esta semana' sobre alguien a quien nadie habia
   tocado. Y una comprobacion a mano acuso al codigo de agrupar mal cuando la
   equivocada era ella: armaba las fechas con toISOString(), que es UTC, y a
   las diez de la noche en Bogota eso es el dia siguiente.

   2.278 pruebas. Sin migracion: todo esto ya viajaba. */

/* v102 - 22-sep-2026. UN BOTON DE 'TRAER DEL EQUIPO' EN LA PESTANIA EQUIPO.
   equipo_traer solo corria DENTRO de publicarEquipo, que es el orden correcto
   para publicar -- primero se trae, si no se pisa lo que hizo el gerente --
   pero dejaba a Joan sin forma de VER lo que hizo su equipo sin mandar nada.
   Desde que el gerente puede crear asesores y repartir desde su celular, eso
   es justo lo que hace falta mirar primero. */

/* v103 - 22-sep-2026. EL BOTON DE CREAR CUENTA SE ESCONDIA DE QUIEN LA NECESITA.

   traerEquipo marcaba a TODO el que bajaba de la nube con cuentaCreada =
   hoy. Era una suposicion: que todo el que esta en la nube llego por
   asesor_crear, que crea el puesto Y LUEGO la cuenta. Ese segundo paso puede
   fallar -- el propio CRM tiene una pantalla para ese caso -- y entonces el
   puesto existe sin cuenta.

   Y el boton de crearla solo se pinta cuando !cuentaCreada. O sea que la
   suposicion lo escondia EXACTAMENTE para quien lo necesitaba: esa persona se
   quedaba sin poder entrar y Joan sin forma de arreglarlo desde el Panel.

   Salio al crear un asesor de prueba directo en la nube y mandar a Joan a
   darselo de alta: el boton no iba a estar.

   Lo correcto es NO SABERLO. Si ya tenia cuenta, el signup contesta 'already
   registered' y el CRM ya sabe que hacer. Equivocarse ensenando un boton de
   mas no cuesta nada; escondiendolo, si.

   2.281 pruebas. */

/* v104 - 22-sep-2026. LA BARRA DE PESTANIAS DEL PANEL EN EL BOLSILLO.

   Medido en un iPhone emulado: la barra pedia 418 px sobre una pantalla de
   375. Siete pestanias de 59 px que no podian encoger, porque el CSS decia
   flex:1 0 3.7rem -- el 0 del medio es el ENCOGER, y estaba prohibido.

   Lo que lo hacia dificil de ver es que la barra se desliza de lado. No habia
   nada roto a la vista: 'Quincena' salia cortada y parecia el borde de la
   pantalla.

   Pero el ancho era el sintoma. Dos de las siete -- Ficha y Credito -- no son
   destinos: son el DETALLE de una persona o de un credito, y a las dos se
   llega ABRIENDO a alguien. Tocarlas en frio solo sabia contestar 'buscalo en
   Buscar'. Dos pestanias permanentes cuyo trabajo era mandarte a otra,
   ocupando 120 px de 375.

   Fuera las dos, quedan cinco y caben en 320 px, que es el iPhone mas estrecho
   que todavia se usa. Y las pestanias ya pueden encoger, asi que el ancho de
   la barra lo manda la pantalla y no la suma de sus partes: no puede volver a
   desbordarse.

   Quitarlas obliga a devolver lo que la barra hacia de mala manera:
     - una SALIDA, que nombra su destino ('<- Buscar'), como ya hacian el hilo
       del chat y los grupos de la tanda;
     - y un sitio donde LEER DONDE ESTAS: la barra marca la pestania de ORIGEN
       mientras se mira un detalle. Sin eso, abrir una ficha apagaba las cinco
       luces a la vez.

   El camino se guarda entero y no solo el ultimo sitio: Buscar -> ficha ->
   credito vuelve a la ficha y despues a Buscar. Con una sola variable ese paso
   intermedio se pierde y el credito devuelve a Buscar saltandose al socio que
   se estaba mirando.

   ESTE NUMERO IMPORTA MAS QUE DE COSTUMBRE: espejo.html se precarga en la
   cache desde la v4. Sin subirlo, el Panel guardado en el iPhone de Joan
   seguiria siendo el de las siete pestanias para siempre.

   2.295 pruebas. */

/* v105 - 23-sep-2026. REPARTIR ALCANZABA SOLO A 300.

   Salio cargando la base de verdad: 18.190 prospectos.

   La pantalla de repartir de la pestania Equipo pintaba 300 casillas y leia lo
   marcado del DOM. Con 300 personas da igual; con 18.190, 'Todos' marcaba 300 y
   el boton asignaba 300. Y no eran 300 distintas cada vez: la lista sale
   ordenada por etapa, asi que al volver a abrir salian LAS MISMAS. El reparto
   se quedaba clavado en 300 para siempre, sin un error ni un aviso.

   La leccion no es del boton. La pantalla decia 'Se pintan 300 de 18190' y eso
   era CIERTO; el boton decia 'Asignar' sin decir a cuantos. Una frase cierta al
   lado de una incompleta se lee como si las dos estuvieran completas: el numero
   honesto de arriba avalaba el silencio de abajo. Por eso el arreglo tambien
   cambia los textos.

   Y la otra mitad ya estaba bien: pantallaAsignar (la de Bases, la que Joan usa
   para sus bases) lleva su bandera _todosMarcados desde el principio, con el
   comentario que nombra el problema. Esta se quedo sin el arreglo, y
   _marcadosEq era el munion de la intencion: se declaraba, se vaciaba y no lo
   leia nadie. Medio arreglo, y el camino que se queda sin el no avisa.

   Comprobado en navegador con 18.190: abre en 21 ms, sigue pintando 300, marcar
   todos tarda 6 ms y el contador dice 18190.

   2.305 pruebas. */

/* v106 - 23-sep-2026. FASE A: CUANDO FALLE, QUE SE VEA.

   No arregla la sincronizacion. Arregla algo anterior y mas barato: que los
   fallos que ya existian dejaran de ser invisibles.

   1. La COLA se guardaba sin comprobar. encolarYGuardar tiraba el false de
      guardarCola, asi que con el disco lleno el cobro que Joan acababa de
      registrar en la calle se quedaba en la memoria de la pestania, la pantalla
      seguia diciendo '1 esperando subir', y al cerrar la app desaparecia. El
      espejo grande SI lo comprobaba; la cola no -- y es la que mas duele,
      porque el espejo se vuelve a bajar de la nube y la cola no.

   2. NADIE LE PEDIA A iOS QUE NO BORRARA. Safari borra el almacenamiento de un
      sitio a los SIETE DIAS sin visitarlo. El CRM de escritorio pedia persist()
      y el espejo no: la defensa en el Windows, donde nadie borra, y ausente en
      el unico aparato donde iOS si borra.

   3. Y LA PANTALLA PROMETIA QUE NO SE PERDIA. Ahora lo que promete depende de
      lo que el navegador CONTESTO a persist(). Medido en el navegador: contesta
      que no, asi que la frase vieja era falsa hoy mismo.

   4. La cola mostraba solo la hora: un cobro del viernes se veia igual que uno
      de hace diez minutos.

   5. Y el recuadro del chat media 15px porque chat.css le ganaba por
      especificidad al espejo. Debajo de 16, Safari hace zoom al enfocar, y era
      el unico sitio de la pantalla donde pasaba -- justo donde Joan le escribe
      a un cliente.

   chat.css entra en este numero: lo cargan el espejo, el CRM y la app del
   socio, asi que sin subirlo el recuadro seguiria en 15 en los tres.

   2.324 pruebas. */

/* v107 - 23-sep-2026. FASE B: EL COBRO DEL MARTES, Y EL FRENO DE BORRADOS.

   1. EL COBRO DEL MARTES. La cola guarda el ESTADO de la fila, no una lista de
      operaciones: encolar REEMPLAZA la entrada que hubiera. Y quitarDeCola
      borraba de la cola todo lo que el servidor confirmara, POR LLAVE, sin
      mirar si lo que hay AHORA es lo mismo que se mando.

      t0 se manda P1 pagado; t1 MIENTRAS VIAJA Joan registra un abono de 50.000
      sobre ese mismo credito y la entrada pasa a ser pagado+abono; t2 llega la
      confirmacion de lo de t0 y se borra la entrada ENTERA. El abono se va sin
      haber subido nunca, y en la MISMA vuelta bajar() trae la fila sin el y la
      escribe encima. Lo unico que protegia el trabajo sin subir era volver a
      aplicar la cola encima, y ya no estaba en la cola.

      Cincuenta mil pesos, sin choque, sin aviso, con la pantalla impecable y en
      cero pendientes. Estaba escrito en RECETA-NUBE-CRM.md como [pierde_plata]
      y resulto estar en un sitio mas pequenio y mas grave del que decia.

      Cura: una entrada solo sale de la cola si lo que hay en ella es
      EXACTAMENTE lo que se mando; si cambio durante el viaje se queda, y se
      reapunta a la revision recien confirmada (con la vieja chocaria en cada
      vuelta, para siempre).

   2. EL FRENO DE BORRADOS. armarLote fabrica borrados por RESTA y el servidor
      los acepta sin choque. Enumerar los disparadores que dejan la cartera
      incompleta es una carrera que se pierde, asi que el freno no pregunta POR
      QUE faltan filas: mira CUANTAS. Dos topes -- 3 socios y 5% -- porque cada
      uno caza lo que al otro se le escapa. No decide: informa, y subir.html
      ensenia los nombres. Un borrado de verdad se confirma en un clic; uno
      fabricado por una cartera a medias no se confirma nunca.

   Y un centinela que protege mas que todo lo demas: ninguna funcion del modo
   equipo puede llamar a guardar(). modoEquipo() vacia DB a proposito, y un
   guardar() ahi escribiria esa DB vacia encima de la cartera de Joan. Hoy se
   cumple porque nadie lo ha roto, no porque algo lo impida.

   2.347 pruebas. */

/* v108 - 23-sep-2026. FASE C: PRESTAR DESDE LA CALLE.

   El espejo decia con todas las letras que no crea creditos: 'eso se hace en el
   computador'. Era verdad y era el hueco mas caro de la pantalla, porque es LA
   conversacion de venta entera -- 'te presto X, me devuelves Y el dia Z' -- y
   Joan la tiene de pie, delante del cliente, con el telefono en la mano.

   Ahora hay simulador en vivo (cupo, ganancia, total, dia de pago y efectiva
   anual con el aviso de usura), y el credito se registra desde el telefono.

   NINGUN NUMERO SE CALCULA AHI. El costo lo da M.calcularCosto, la fecha de
   corte M.calcularFechaCorte, el cupo P.cupoDelSocio y la efectiva anual
   app/creditos.js -- que resulto calcular EXACTAMENTE lo mismo que la
   eaEquivalente propia de crm.html, al decimal. O sea que crm.html lleva tiempo
   con una copia de una regla que ya vivia en el modulo compartido. El espejo no
   hace la tercera: usa el modulo, y hay una prueba que exige que las dos que ya
   existen sigan de acuerdo.

   Los dos topes del costo salen del motor (20% estandar, 50% techo), no
   escritos a mano: el techo se movio el 8-sep y el dia que vuelva a moverse
   esta pantalla se mueve sola.

   EL NUMERO DEL CREDITO LO EMITE LA NUBE, igual que el del cliente y por el
   mismo motivo. Sin senial no presta, y lo dice ANTES de llenar el formulario.

   Y LAS CIFRAS PEGADAS NO SE ADIVINAN. En el computador, el cuadro de pegar
   toma EL NUMERO MAS GRANDE del texto como capital; por ahi entro un credito de
   $29.961 (CR-0043), con un comprobante que traia otra cifra encima del monto
   real. Aca el celular si se rellena solo -- su forma no deja dudas -- pero el
   capital NUNCA: se ensenian las cifras encontradas y Joan toca la que es.
   Comprobado con el mensaje tipo que causo el fallo: ofrece 300.000 y 1.250.000,
   y descarta la cedula, que es de donde salio el 29.961.

   Las tres confirmaciones son las mismas del computador y en el mismo orden: el
   cupo antes de tocar nada, el costo por encima del estandar aparte y con el
   art. 305, y el resumen en pesos con el aviso de la cifra no redonda.

   2.369 pruebas. */

/* v109 - 23-sep-2026. FASE D (primera mitad): LAS FOTOS DEL CHAT EN LA CALLE.

   El hilo del espejo ya pintaba las fotos que manda un cliente, pero SIN
   manejador: salian como un '[foto]' que no hacia nada al tocarlo. El cliente
   mandaba el pantallazo de su pago -- que es la mitad de las conversaciones de
   cobro -- y Joan, en la calle, veia que existia y no podia abrirlo. Un boton
   inerte es peor que no tener boton, y quien lo escribio no lo vio nunca
   porque en el computador el MISMO hilo si pasa el manejador.

   La llamada vive en app/chat.js (fotoDelPanel), con las demas del chat, en vez
   de copiada en cada pantalla. Y el visor es el del CRM, con sus tres reglas:
   se comprueba la fuente con esFoto, se asigna como PROPIEDAD y nunca como
   texto de un atributo, y la capa es de esta misma pagina -- ni window.open ni
   document.write. Comprobado en navegador: la fuente envenenada del 22-sep se
   rechaza y no se crea capa.

   LO QUE NO ENTRO, Y NO POR FALTA DE TIEMPO: el comprobante fotografiado desde
   el telefono. sinFotos QUITA la foto de un comprobante de la sincronizacion a
   proposito, asi que una foto tomada en la calle se quedaria en ese telefono y
   desapareceria al resembrar el espejo. Mandarla necesita transporte propio
   -- como lo tienen las del chat, con su tabla y su trozo de los 500 MB -- y eso
   es una decision de Joan. La cabecera del espejo lo dice, con el porque, y hay
   prueba de que sinFotos sigue quitandola: si algun dia deja de hacerlo, el
   aviso estaria mintiendo.

   2.385 pruebas. */

/* v110 - 23-sep-2026. MANDARLE EL RECIBO AL CLIENTE (opcion B).

   Joan cobra en la calle y quiere dejarle la foto del recibo. Va POR EL CHAT y
   no colgada del credito, y la razon esta medida: sinFotos quita la foto de un
   comprobante de la sincronizacion A PROPOSITO, asi que una foto guardada
   dentro del credito se quedaria en ESE telefono y desapareceria al resembrar
   el espejo, sin error y sin aviso. El chat ya tiene transporte: tabla, tope,
   cortacircuito y su trozo de los 500 MB. El precio -- que queda en la
   conversacion y no colgada del credito -- se dice en pantalla.

   Y salio que FALTABA LA FUNCION. El chat con clientes tenia chat_foto_sesion
   (el cliente manda) y chat_foto_panel (Joan mira), y ninguna forma de que Joan
   mandara una foto -- tampoco desde el computador. El chat del EQUIPO si la
   tenia. base/20260923_foto_al_chat_del_cliente.sql trae la que faltaba,
   calcada de equipo_foto_responder, y NO duplica la regla del canal: el mensaje
   lo inserta chat_responder, donde esa regla ya vive.

   ESA MIGRACION NO ESTA APLICADA: hasta que Joan la pegue, el boton contesta
   que no existe la funcion. Esta dicho en el plan.

   La camara abre con capture=environment -- la trasera, directamente, no el
   carrete -- y se comprime a 900px/0,6 como todo el proyecto.

   2.402 pruebas. */

/* v111 - 26-sep-2026. DOS LINKS: UNO PARA EL PANEL, UNO PARA EL CLIENTE.

   Joan: 'quiero solo dos links, uno para el panel de control y otro para el
   cliente'.

   El del cliente YA era uno por diseno -- tugarantia.net, con un solo boton
   desde el 14-sep, y el cliente de siempre junta su historial desde adentro
   pegando su codigo en Perfil (vincular_cuenta). No se toco. Casi se toca: se
   leyo mal como un callejon sin salida hasta que aparecio vincularHistorial.

   El del panel NO existia: tugarantia.net/panel daba 404. Ahora es una puerta
   (panel/index.html) que manda a cada quien a su sitio. A Joan no se le mira el
   aparato sino el CAJON: la puerta comparte origen con crm.html, asi que ve si
   en este navegador esta la cartera. Si esta, el CRM completo; si no, el Panel
   en el bolsillo -- porque crm.html en cualquier otro aparato abre vacio, y ese
   vacio miente con un check verde.

   Y crm.html aprende #equipo, que abre directo la puerta del gerente y los
   asesores en vez del PIN de Joan.

   panel/index.html entra a la precarga: si faltara, un celular sin senial
   abriria el 404 viejo desde la cache.

   2.402 pruebas (mas las nuevas). */

/* v112 - 26-sep-2026. EL 80/20, PUBLICADO -- REGLA DE PLATA (suben tambien
   REGLAS_VIGENTES_DESDE y VERSION_APP).

   De cada peso de COSTO, 80 centavos son garantia del socio, pague cuando
   pague (antes 75 en fecha y 37,5 tarde). La mora no genera garantia en los
   creditos pedidos desde el 27-sep-2026; los pedidos antes siguen con su regla
   hasta terminarlos, y lo ya ganado no se toca (decisiones de Joan del 23 y el
   26-sep; punto 12 de los terminos).

   Toca motor.js, puente.js, socio.html, index.html (la escalera recalculada),
   legal/terminos.html (version del 27-sep), crm.html y espejo.html. Nada de
   esto sirve si el telefono sigue con la copia vieja: por eso el numero.

   2.463 pruebas. */
/* v113 - 26-sep-2026. PLATACHAT, PUBLICADA: la segunda marca de Tu Garantia
   entra al precache (platachat/ y las dos librerias nuevas de app/: las
   reglas y el proveedor de pagos). Sin esto la app no abre sin senal y su
   piel se quedaria congelada en la primera copia que bajara cada telefono.
   Toca tambien panel/crm.html: la bandeja ya no ofrece desembolsar una
   solicitud de PlataChat que el cliente no ha aceptado, y el total de una
   propuesta a dos o tres cortes es el que el cliente acepto. */
/* v114 - 26-sep-2026. LA BASE TIENE QUE CABER. Joan pidio cargar 18.190
   prospectos, y medido no caben: la cartera vive en el localStorage (unos 5
   millones de caracteres) y cada prospecto se guarda tres veces. Cargarlos
   todos habria hecho que guardar() salvara el libro tirando las fotos de los
   comprobantes. Ahora el CRM mide, carga los que caben, dice cuantos quedaron
   en el archivo y deshace la carga si aun asi no cupiera. Toca panel/crm.html
   y app/bases.js (cuantosCaben). */
/* v115 - 26-sep-2026. PLATACHAT SIN EL NUMERO DE JOAN. Joan lo quito de la app
   del cliente el 21-sep («nada de compartir mi numero») y PlataChat lo seguia
   publicando en tres sitios. Quien no puede entrar deja un recado
   (pedir_ayuda_clave, el de play/), que cae en la bandeja de recados del CRM.
   Toca platachat/index.html, platachat/sesion.js y platachat/borrar-cuenta.html. */
/* v116 - 1-oct-2026. EL QUE INVITA YA NO VE QUIEN PAGO. El paquete de cada
   cliente llevaba el nombre de pila de sus invitados y si pagaron, y la tarjeta
   decia «Te faltan N por pagar». La lista viaja vacia, la tarjeta solo dice
   cuanta gente trajo y la garantia que el motor de verdad le acredita. Toca
   app/puente.js, app/socio.html y panel/crm.html. */
/* v117 - 1-oct-2026. EL REGISTRO DE PLATACHAT ES EL DE play/, CON LA MARCA. Joan
   pidió que fuera «como el de garantía, muy moderno, que parezca que se escanea
   la cara y la cédula». En vez de copiar las dos mil líneas del registro,
   play/?marca=platachat#registro le pone la piel de PlataChat
   (platachat/piel-registro.css, nueva en la precarga), lo manda a la bandeja
   con la etiqueta de la app, sube las fotos ANTES de irse, y le pasa la sesión
   a PlataChat. Sin la marca, play/ no cambia. Toca play/index.html,
   platachat/index.html y platachat/sesion.js (fuera el alta de cuatro cajas). */
/* v118 - 1-oct-2026. EL MENU DEL PANEL SE PUEDE BAJAR. La barra lateral tenia
   alto fijo y overflow:hidden; con 16 botones, en la pantalla de Joan
   (1440x765) «Equipo» y «Ajustes» quedaban fuera y sin forma de llegar. Toca
   panel/crm.html. */
/* v119 - 1-oct-2026. COBRANZAS TRAE A LOS QUE TODAVIA NO LES TOCA. Un cliente
   le pago a Joan antes de tiempo y no aparecia en Cobranzas: los creditos al
   dia no estaban en ninguna tabla. Tercera tabla, sin casillas, con historia,
   nota y pago. Toca panel/crm.html. */
/* v120 - 1-oct-2026. LAS MONEDAS DE PLATACHAT EN PLATA DE VERDAD. Joan pidio
   brillo de plata, reflejo de luz y letras de plata. Las monedas y los
   lingotes van en capas de metal (bandas de espejo, campo hundido, signo en
   relieve), una franja de luz los cruza UNA vez al abrir Plata (no en bucle:
   WCAG 2.2.2), y la cifra, el nombre y la bienvenida van en letra de plata.
   Toca platachat/estilo.css y platachat/index.html; las capas nuevas llevan
   fill="none" de respaldo por si llega la pagina nueva con la hoja vieja. */
/* v121 - 1-oct-2026. LAS FOTOS AJENAS NO CORREN CODIGO EN EL CRM. Las fotos del
   registro y los comprobantes se pintaban crudos dentro de src y href; una
   «foto» con una comilla corria codigo al abrir «Ver datos». Ahora pasan por
   fotoSegura (solo base64 limpio de jpeg/png/webp/gif) y la ubicacion por
   Number(). Toca panel/crm.html. */
/* v122 - 1-oct-2026. EL BRILLO CONSTANTE Y LAS MONEDAS DE ORO DE PLATACHAT. Joan
   pidio brillo constante pero sutil y monedas de oro. La luz vuelve cada
   6,5 s, a media luz, con un boton de pausa (WCAG 2.2.2) que se guarda en el
   telefono; el oro es la garantia que no se gano pagando (gd.prestada: por
   los datos y por la gente traida), en su propia fila. Toca
   platachat/estilo.css y platachat/index.html. */
/* v123 - 1-oct-2026. EL CRM SUBE SOLO A LA NUBE (RECETA-NUBE-CRM.md, Etapa 1).
   Entra panel/nube-crm.js a la precarga: sin el, sin senal, el <script src>
   recibiria index.html por la caida de la rama de .js (el defecto v19, de
   arriba) y la subida no arrancaria sin decir nada. Joan sabe que esta en la
   version nueva porque la cinta del CRM dice «v2026-10-01». El celular dice
   cuando subio el computador (base/20261001_panel_ultima_subida.sql). Toca
   panel/crm.html, panel/nube-crm.js (nuevo), panel/espejo.html, panel/nube.js
   y panel/subir.html (la Etapa 0, en el mismo viaje). */
/* v124 - 2-oct-2026. LA BARRA NUEVA DEL CELULAR. Joan pidio manejar todo desde
   el celular, vertical y ordenado: la barra pasa a Hoy, Clientes, Registrados,
   Mensajes y Mas (Tanda, Quincena y Tu gente viven en Mas). Entra app/gente.js
   a la precarga: el espejo lo carga con un <script src> y, sin el en la cache,
   sin senal recibiria index.html por la caida de la rama de .js (el defecto
   v19) y «Tu gente» diria que falta el archivo. Los registrados se leen con
   base/20261002_panel_registros.sql, que Joan tiene que pegar; mientras no
   este, el celular dice «falta un paso en la nube». Toca panel/espejo.html y
   app/gente.js (nuevo). */
/* v125 - 2-oct-2026. LAS CIFRAS DEL CELULAR NO SE PARTEN. Visto en el sitio a
   375 px: en Tu gente «$2.000» salia «$2.00» y «0» en dos renglones, por la
   regla que parte las palabras largas de las tarjetas. Toca panel/espejo.html. */
/* v126 - 2-oct-2026. LOS REGISTRADOS SE REVISAN SOLOS. Joan pidio automatizar
   la revision de quien se registra (foto mala, datos que no cuadran, celular
   repetido). Nace app/revision-registro.js, las reglas, y entra a la precarga
   porque el espejo lo carga con un <script src> y la pestana Registrados se
   abre sin senal: sin el en la cache recibiria index.html por la caida de la
   rama de .js (el defecto v19). panel/revision.html (el computador) y
   app/revision-fotos.js NO entran: necesitan la nube para traer las fotos, y
   el CRM baja revision-fotos.js solo al tocar un boton de la ficha. Toca
   panel/crm.html (los dos botones de la ficha usan la pieza compartida y
   «Revisar a todos» en Registrados) y panel/espejo.html (las razones en cada
   tarjeta). */
/* v127 - 2-oct-2026 (noche). LA SEGUNDA VUELTA DE LA REVISION. Tres revisiones
   adversarias (ley, seguridad, reglas) corrigieron app/revision-registro.js:
   otra medida de la nitidez (la vieja llamaba borrosa a una cedula nitida de
   noche y no veia el pulso de la mano), la selfie con el brillo de la app,
   frases que afirmaban de mas y sospechas repetidas. El celular la tiene en
   la precarga, asi que sin subir la cache seguiria con las reglas viejas.
   Toca tambien panel/espejo.html (la linea de lo que se mira en el
   computador). Ningun archivo nuevo entra a la lista. */
/* v128 - 3-oct-2026. ABONO + PRORROGA EN UN SOLO PASO. Joan pidio poder
   anotar lo que abona un cliente y pasar el resto a la quincena siguiente
   (caso real: 200.000 sobre 400.000 vencido el 1-oct). La regla nace en
   app/puente.js (abonoConProrroga): mora, costo y lo que sobra a capital, con
   el abono anotado ANTES de la prorroga para que la quincena siguiente se
   cobre sobre el capital que quedo. El puente esta en la precarga del celular
   y del computador: sin subir la cache, una pantalla nueva le preguntaria a un
   puente viejo que no tiene la funcion. Ningun archivo nuevo entra a la
   lista. */
/* v129 - 3-oct-2026. LAS PANTALLAS DEL ABONO + PRORROGA. El boton
   «Abono y el resto pasa a la proxima quincena» en la hoja de cobro del
   computador (panel/crm.html: desglose, un solo guardar, recibo por WhatsApp
   con la plantilla nueva abonoProrroga, y «pago» en la ficha) y del celular
   (panel/espejo.html: la misma regla del puente y la misma linea de la cola
   que la prorroga). Las dos paginas estan en la precarga: sin subir la cache
   el celular seguiria con la hoja sin el boton. Ningun archivo nuevo entra a
   la lista. */
/* v130 - 3-oct-2026. LA REVISION DEL ABONO + PRORROGA. app/puente.js: la
   plata de mas del dia de la prorroga va a capital como parte de la misma
   entrega (ya no a «Queda debiendo», que cobraba de mas), el acuerdo pactado
   se cobra al precio prometido, y sin prorrogas dice cuanto va a capital
   antes del plan. panel/nube.js: la misma entrega anotada distinto en los dos
   aparatos es un choque y no suma dos abonos. panel/crm.html y
   panel/espejo.html: sus botones y textos, «Cumplio» con el precio congelado
   de verdad y el acuerdo cumplido en null. Los cuatro estan en la precarga:
   sin subir la cache, un celular con el puente viejo seguiria mandando a
   «Queda debiendo». Ningun archivo nuevo entra a la lista. */
/* v131 - 7-oct-2026. LOS HISTORIALES DE LOS CLIENTES SUBEN SOLOS. Joan pidio
   que «Subir historiales» fuera automatico. Nace panel/historiales-auto.js
   y ENTRA A LA PRECARGA: crm.html lo carga con un <script src> y, sin el en
   la cache, sin senal recibiria index.html por la caida de la rama de .js (el
   defecto v19) y la subida sola no arrancaria (crm.html lo dice en Ajustes a
   los 1,5 s). Sube solo el cliente cuyo paquete cambio, tras 90 s sin
   cambios, y nunca cambia el codigo de nadie. app/puente.js: migrarSocio
   acepta las cifras del grupo ya calculadas (el lote de 300 clientes pasa de
   ~2 s a ~40 ms); esta en la precarga de los tres aparatos y sin subir la
   cache seguirian con el puente de antes (que da lo mismo, mas lento). Toca
   tambien panel/crm.html (los enganches y el boton por la pieza nueva).
   Misma v131, segunda vuelta del mismo dia (nada de esto se habia publicado):
   la subida sola arranca en un computador solo despues de tocar el boton
   una vez ahi (y se pausa al importar un respaldo); dos fichas con el mismo
   celular o la misma cedula no suben, ni solas ni con el boton (la nube le
   pasaba a una el chat y la sesion de la otra); y no sube lo que guardar()
   no alcanzo a guardar. Ningun archivo nuevo entra a la lista. */
/* v132 - 7-oct-2026. UNA SOLA PUERTA: CELULAR Y CONTRASENA. Joan apago los
   codigos de acceso: app/socio.html entra con la cuenta (la misma que crea
   play/ al registrarse) y la cuenta del cliente antiguo ve su historial cuando
   Joan la junta con un toque. Nacen app/sesion-socio.js (la puerta),
   app/ver-como.js (el pase de un uso de «Ver la app como la ve el») y
   panel/una-puerta.js (las palabras del toque, en el CRM y el espejo), y
   ENTRAN A LA PRECARGA: socio.html, crm.html y espejo.html los cargan con un
   <script src> y, sin ellos en la cache, sin senal recibirian index.html por
   la caida de la rama de .js (el defecto v19) y la puerta no abriria. Cambian
   tambien app/socio.html, app/chat.js (el chat del socio va con su sesion),
   app/puente.js (la llave de la ficha en la nube), panel/crm.html,
   panel/espejo.html y panel/historiales-auto.js (ningun codigo viaja): sin
   subir la cache, un celular seguiria con la app que pide codigo, contra una
   nube que ya no lo acepta. */
/* v133 - 7-oct-2026 (segunda vuelta). LOS CIERRES DE LA PUERTA UNICA, despues
   de tres revisiones: la app del socio no abre el chat si la nube todavia no
   tiene la puerta, le avisa al que entraba con codigo, y «Salir» cierra solo
   su sesion (app/socio.html, app/sesion-socio.js); la bandeja de Joan advierte
   del hilo sin juntar (app/chat.js); el toque ya no pide el WhatsApp con el
   codigo, pide clave nueva cuando la cuenta es mas vieja que el registro,
   manda el nombre de la ficha, no pega solicitudes de cuentas sin juntar a
   ninguna ficha y deja por juntar lo que no junto (panel/crm.html,
   panel/espejo.html, panel/una-puerta.js); y la portada ya no pide codigo
   (index.html). Ningun archivo nuevo entra a la lista: sin subir la cache, un
   celular seguiria con el toque que pide una prueba que no existe. */
/* v134 - 7-oct-2026 (RECETA-UNA-PUERTA-PLAY.md). LA PUERTA UNICA EN play/ Y EN
   PLATACHAT: se fueron la caja de «pega el codigo que te dimos» de Perfil
   (play/index.html: tarjetaVincular y vincularHistorial) y la de «escribe tu
   cedula y tu codigo» de Yo (platachat/index.html: vincular()), las dos que
   llamaban a vincular_cuenta; y ninguna pantalla promete ya un codigo (la
   fachada, la solicitud aceptada, el aviso de la ficha nueva, la recuperacion
   de la contrasena, la puerta y Plata de PlataChat). Sube ANTES del SQL: con
   la cache vieja, un celular seguiria con la caja que, desde que corre
   base/20261007_una_puerta.sql, contesta «Tu sesion se vencio» (play/) o
   «No pude conectarme» (PlataChat) a un 403. Ningun archivo nuevo entra a la
   lista. */
/* v135 - 7-oct-2026 (tercera vuelta, la revision de play/ y PlataChat). Lo que
   la pantalla decia y no era: el registro de quien ya tenia cuenta mandaba a
   una caja de entrar y a un «Olvide mi contrasena» que no estaban en ese paso
   (ahora van como botones en el aviso); «Hoy tienes $0» a la cuenta sin juntar
   del cliente de anos; «Abre tu cuenta» a quien ya la abrio; y la promesa de
   «revisamos y juntamos» tambien al registro descartado o inexistente (ahora
   se pregunta a mi_registro). Cambian play/index.html y platachat/index.html;
   ningun archivo nuevo entra a la lista. Sin subir la cache, un celular
   seguiria con las frases de v134. */
/* v136 - 8-oct-2026 (con su segunda vuelta). LO QUE JOAN PIDIO REGISTRANDOSE
   EL MISMO, y lo que encontraron las tres revisiones (ley, telefono,
   seguridad). El registro: correo obligatorio, direccion opcional, sin la
   pregunta del acompanamiento (el aviso va una vez en el paso 1 y solo publica
   quien lo leyo, sin fotos), sin los comentarios de cada pregunta, los pesos
   con punto y coma al teclear, el respaldo de la cedula que dispara solo
   cuando ve el codigo y se guarda derecho, la selfie que se toma sola. Pedir:
   la calculadora sin precio (app/calculadora-solicitud.js, NUEVA, ENTRA A LA
   LISTA: la cargan play/, platachat/ e index.html con un <script src>), hasta
   seis meses, y las condiciones de cada propuesta con el recargo por atraso en
   pesos y su techo legal; aceptar sin constancia ya no se puede. La portada
   (index.html) sin precios ni «quincena». Los textos legales (NEXECO S.A.S.,
   sin datos de Joan) y el aviso del cambio de responsable en play/ y
   PlataChat. app/rostro-en-vivo.js (NUEVO, la selfie) entra tambien: play/ lo
   pide al llegar al paso del rostro; face-api y sus modelos (app/lib/rostro)
   se quedan fuera por lo mismo que zxing: pesan y casi nadie los usa sin senal.
   Cambian tambien app/cuenta.js, app/escaner-cedula.js, app/puente.js (el
   techo del recargo de los creditos con condiciones), app/cumplimiento.js,
   app/socio.html, panel/crm.html y panel/revision.html. Sin subir la cache, un
   celular seguiria con la calculadora que publicaba precio y aceptando
   propuestas sin constancia.
   13-oct-2026, en la misma version (v136 no habia salido todavia): el rayo de
   play/ rehecho. Joan: «se ve falso y no es continuo». Ahora es continuo (salta
   0,9 px por fotograma contra 6,5), sale del dedo en cuatro rayos con la yema
   encendida, chispas y una onda al tocar, y se ve tambien sobre fondo claro.
   15-oct-2026, tambien en v136 (sigue sin salir): EL GERENTE VENDE. Joan
   pidio que su gerente vea los registros de SU base (o los que Joan le
   asigne) y venda dentro de unos topes. panel/gerente-vende.js (NUEVO, ENTRA A
   LA LISTA: lo carga panel/crm.html con un <script src>) y panel/crm.html (la
   pestana «Registros» del gerente, los topes en Ajustes, el 👤 de Registrados
   y las filas del equipo que se desbordaban en el celular). Sin la cache
   nueva, el gerente veria la pestana diciendo que falta el archivo.
   16-oct-2026, v137: EL CREDITO A CUOTAS. Joan pidio registrar un credito ya
   partido en cuotas con el % y la fecha de cada una. Cambian app/motor.js
   (construirPlanACuotas), app/puente.js (el abono a una cuota, pagar todo
   antes, reprogramar, y el calendario que viaja al cliente), app/socio.html
   (la tarjeta del credito a cuotas: «Total de esta cuota», el calendario en
   pesos), panel/crm.html, panel/espejo.html, panel/nube.js y panel/subir.html.
   Sin la cache nueva, un celular con la socio.html vieja le diria al cliente
   «Total para saldar $455.000» de un credito de 845.000 y que pago una
   entrada que no existe.
   19-oct-2026, v138: LOS SIETE PUNTOS DE JOAN. «🔑 Mi contraseña» del equipo
   (panel/mi-clave.js, NUEVO); el CRM pregunta por las solicitudes al entrar y
   dice quien las pidio; el estimado del costo al 2% al mes, topado en la usura
   (app/calculadora-solicitud.js, que ahora carga tambien el CRM); el chat se
   ve (contadores, nombre, la causa real); el escaner ya no guarda el respaldo
   como frente; el telefono de verdad (app/aparato.js, NUEVO); y la gente de la
   portada dibujada por un ilustrador (play/gente/*.svg, NUEVOS: los .svg se
   sirven desde la cache, asi que sin precargarlos el primer arranque sin senal
   pintaria una imagen rota). Sin la cache nueva, el celular de William seguiria
   con el crm.html viejo, sin su boton de clave.
   Y el registro empieza por la cedula: play/index.html y app/escaner-cedula.js
   tienen que llegar JUNTOS (la pagina nueva llama EC.revisarExpedicion, que el
   escaner viejo no tiene, y EC.fotosPertenecen con el intento, que el viejo no
   conoce: la cedula escaneada antes del celular nunca saldria «Listo» ni
   subiria), con la politica del
   19-oct (legal/privacidad.html, VERSION_AUTORIZACION 2026-10-19 en
   app/cuenta.js y app/socio.html), que dice lo que ese registro hace. 
   20-oct-2026, tambien en v138 (sigue sin salir): LA CEDULA ES DE QUIEN DICE
   SU DOCUMENTO. La revision encontro que, con la cedula antes del celular, en
   un telefono prestado la cedula de una persona podia subir a la cuenta de
   otra. play/index.html y app/escaner-cedula.js vuelven a cambiar juntos: sin
   la cache nueva, un telefono con el escaner viejo seguiria atando las fotos
   al «intento» y no a la persona.
   21-oct-2026, tambien en v138 (sigue sin salir): LO DE UNA PERSONA NO
   TERMINA EN LA CUENTA DE OTRA. Cambiar de celular a mitad del registro lo
   empieza de cero; una respuesta lenta solo vale para quien la pidio (el tope
   de 30 s desbloquea, no corta); nada sensible sube sin la constancia de su
   autorizacion; y el «Salir» de PlataChat sale de verdad. play/index.html,
   platachat/index.html y platachat/sesion.js tienen que llegar JUNTOS: una
   pagina de PlataChat nueva con el sesion.js viejo seguiria guardando la
   sesion por su cuenta (SP.entrar) y un refresco tardio la resucitaria.*/
/* 21-oct-2026 — PARA LA QUE SIGA A v138 (esta rama NO sube el numero: lo sube
   quien integra). SE ACTUALIZA SOLA, SIN QUE NADIE PIERDA NADA.
   · app/actualizar.js, NUEVO: play/, app/socio.html y platachat/ buscan
     version nueva al abrir, al volver a la app y cada 30 min, y recargan SOLAS
     solo en un momento seguro (cada pagina tiene su lista blanca); el CRM y el
     espejo solo avisan. Entra a la precarga: las cinco paginas lo cargan con
     un <script src>.
   · CADA PAGINA DECLARA VERSION_SITIO = el numero de CACHE de abajo ('v139').
     AL SUBIR CACHE HAY QUE SUBIR VERSION_SITIO EN play/index.html,
     app/socio.html, platachat/index.html, panel/crm.html y panel/espejo.html:
     pruebas/se-actualiza-sola.test.js no deja pasar uno sin los otros. Es lo
     que le dice a una pagina abierta que ella es la vieja; sin eso, la
     primera apertura despues de publicar recargaria de gana.
   · La rama red-primero y la precarga piden con cache 'no-cache' (ver
     pedidoFresco y el install): siempre se pregunta al servidor con la ETag,
     asi que la ventana de 10 min de max-age ya no mezcla una pagina nueva con
     un .js viejo (lo que las notas de v138 piden: «tienen que llegar
     JUNTOS»), y lo que no cambio baja como un 304 de pocos bytes en vez de
     los ~1,9 MB que bajaba cada telefono en cada publicacion con 'reload'.
   · CORRECCION a la nota del 14-sep (SUBIR EL NUMERO NO BASTA): desde Chrome
     68 la busqueda de sw.js ya no pasa por la cache HTTP aunque falte
     updateViaCache (developer.chrome.com/blog/fresher-sw). Lo que de verdad
     llenaba la cache nueva con archivos viejos era la precarga; se deja
     updateViaCache:'none' porque en Safari no se verifico. */
/* 21/22-oct-2026, v139: EL LOTE 1, INTEGRADO (rama l1-integrado: l1-garantia,
   l1-instalar, l1-actualizar, l1-escaner y l1-ocr, en ese orden). Lo que trae:
   · LA GARANTIA EN UNA LINEA: app/socio.html (Inicio la dice una vez; Mi
     garantia pliega el detalle) e index.html («el primero ya te da cupo»).
   · INSTALARLA PASO A PASO: app/instalar.js (NUEVO, en la precarga) y
     app/socio.html; play/ deja de ofrecerse para instalar y salta a https;
     index.html y descargas/ ya no mandan al APK.
   · SE ACTUALIZA SOLA: app/actualizar.js (NUEVO, en la precarga), las cinco
     paginas con VERSION_SITIO = 'v139', y la red-primero y la precarga con
     'no-cache' (ver la nota de arriba).
   · EL ESCANER: las dos caras de la cedula ACOSTADAS y la foto del MEJOR
     cuadro (app/escaner-captura.js, NUEVO, en la precarga; app/escaner-
     cedula.js cambia: franjaDeBarras, saturados, el marco sin modo de pie).
   · LO QUE SE VE EN LA CEDULA LLENA «REVISA TUS DATOS»: app/ocr-cedula.js
     (NUEVO, en la precarga) y el motor en app/lib/ocr/ (Tesseract.js 7 y el
     espanol, ~6 MB, FUERA de la precarga: play/ lo pide con rel=prefetch al
     disparar el respaldo, y solo quien escanea lo paga). Las letras leen el
     recorte de la foto que se guarda por el enganche del escaner
     (alTomarLaCedula), con su giro y su marco.
   TIENEN QUE LLEGAR JUNTOS play/index.html, app/escaner-cedula.js,
   app/escaner-captura.js, app/ocr-cedula.js, app/lib/ocr/*, app/actualizar.js
   y app/instalar.js, y por eso sube el numero:
   · play/ nueva con el escaner-cedula.js viejo: sin franjaDeBarras el lector
     se come el recorte 4K entero en cada lectura (la memoria que tumba la
     pestana) y sin `saturados` la linterna no se apaga con el reflejo;
   · play/ nueva sin escaner-captura.js: cae a la cuenta de antes, sin mejor
     cuadro ni linterna, y las letras leen el sexto cuadro quieto (el que
     pidio Joan que no se tomara);
   · ocr-cedula.js sin SU app/lib/ocr/ (las rutas y la version del nucleo
     van atadas, ORIGEN.md): el motor no arranca y la persona teclea todo,
     con la pantalla habiendole dicho que se lo llenabamos;
   · las cinco paginas sin actualizar.js no se enteran de la version nueva
     sino por el camino viejo, y socio.html sin instalar.js no explica como
     instalarla.
   Sin subir la cache, un telefono con v138 seguiria con el escaner de pie y
   ningun archivo de este lote.
   21-oct-2026, la verificacion del lote (MISMA v139: el lote sigue sin
   publicar, y lo que cambia viaja con el): las letras solo con la amarilla
   PROBADA y la marca con la foto (play/index.html, app/ocr-cedula.js); la
   recarga sola nunca con una escritura en camino ni con una caja de solo
   lectura, y un modo sin momento seguro no promete «se pone sola»
   (app/actualizar.js y las tres paginas del cliente). app/sesion-socio.js y
   platachat/sesion.js devuelven la promesa del aviso de salida para que la
   pagina la cuente; con uno viejo la pagina no la cuenta y sale igual:
   mezclarlos no rompe nada.
   22-oct-2026, la segunda verificacion (MISMA v139): la franja de «version
   nueva» se vuelve a decidir sola cuando cambia la pantalla o sale/termina
   una escritura, y «Actualizar ahora» espera lo que va en camino y pregunta
   si hay algo escrito (app/actualizar.js y las tres paginas del cliente:
   ocupado y volverAMirar). Mezclarlos tampoco rompe: una pagina nueva con el
   actualizar.js viejo no llama volverAMirar (lo pregunta antes), y una vieja
   con el nuevo frena el boton con su lista blanca (salvo en el modo «nunca»,
   que queda como estaba).
   22-oct-2026, la tercera verificacion (MISMA v139): al terminar lo que
   esperaba, «Actualizar ahora» ya no recarga solo encima de la respuesta (un
   «no» de la base se perdia); dice «ya termino» con el boton. Solo cambia
   app/actualizar.js: con paginas de cualquiera de las dos vueltas funciona
   igual.
   23-oct-2026, la cuarta verificacion (MISMA v139): y sin tocar el boton,
   igual: si lo que la persona mando termina con la app oculta o recien
   vuelta, la recarga sola espera a que lo vea (el mismo «ya termino»). Solo
   cambia app/actualizar.js; las paginas ya llaman volverAMirar al empezar.
   23-oct-2026, la quinta verificacion (MISMA v139): «la vio» se prueba
   despues de la respuesta (un toque o 5 min a la vista), en
   app/actualizar.js; y el escaner con la cedula dificil (PDF417 gastado,
   frente liso, poca luz sin linterna) en app/escaner-captura.js,
   app/escaner-cedula.js y play/index.html. Mezclarlos no rompe: la pagina
   pregunta por calidadDeGris, franjaComoLaDelCodigo y NITIDEZ_MIN_FRENTE
   antes de usarlos (sin ellos, la mediana y la puerta de siempre), y una
   pagina vieja no manda las opciones nuevas.
   22-oct-2026, la sexta verificacion (MISMA v139): la franja de barras es DE
   LA TARJETA (el frente sobre una mesa de rayas pasaba por respaldo), en
   app/escaner-cedula.js y play/index.html. Mezclarlos no rompe: la pagina
   nueva le pasa a franjaDeBarras y franjaComoLaDelCodigo las filas del marco
   como dato de mas (un escaner-cedula.js viejo no lo mira y queda como
   estaba), y con una pagina vieja el escaner-cedula.js nuevo ya descarta la
   franja que toca el borde y supone el 6 % de aire. La cura viaja en
   escaner-cedula.js.
   23-oct-2026, la septima verificacion (MISMA v139): las columnas del aire
   tambien son mesa (el frente sobre rayas finas de contraste alto pasaba por
   respaldo por la franja o por el patron), en app/escaner-cedula.js y
   play/index.html. Mezclarlos no rompe: la pagina nueva le pasa las columnas
   del marco como dato de mas (un escaner-cedula.js viejo no lo mira y queda
   como estaba) y pregunta por franjaComoLaDelCodigo antes de usarla para la
   banda; con una pagina vieja, el escaner-cedula.js nuevo ya cuenta la franja
   desde el piso de la tarjeta (pruebas/el-frente-sobre-rayas-finas.test.js,
   «sin las columnas») y su patron ya no vota con rayas que siguen arriba y
   abajo. La cura viaja en escaner-cedula.js.
   23-oct-2026, EL LOTE DEL 27-OCT (rama publicar-27, MISMA v139: nada de esto
   se publico nunca, y v139 tampoco). Al lote 1 se le juntan abono-pactado
   (el CRM, el espejo, panel/nube.js, panel/nube-crm.js, app/puente.js y
   app/socio.html), nube-sola (el CRM, el espejo y sus .js de panel/),
   rostro-selfie (play/, app/rostro-en-vivo.js, app/cuenta.js, la politica y
   el CRM: la selfie con los ojos usa el modelo chico de app/lib/rostro/, que
   ya estaba en el sitio y, como face-api y el detector, NO entra: play/ los
   pide al llegar al paso y la cache los guarda al pasar), cuentas-pago
   (app/bancos-colombia.js y app/cuentas-pago.js NUEVOS, en la precarga;
   play/, platachat/, app/socio.html, app/puente.js,
   app/calculadora-solicitud.js, app/cumplimiento.js, la politica y el CRM) y
   claves-clientes (platachat/index.html y platachat/sesion.js: «Cambiar mi
   contrasena»; play/ y el CRM). Ningun archivo nuevo fuera de esos dos: todo
   lo demas ya estaba en la precarga y viaja con este mismo numero. Mezclarlos
   no rompe: cada pagina pregunta por CP, por SP.cambiarClave y por el
   detector de ojos antes de usarlos (sin ellos, el paso de las cuentas se
   salta, la contrasena dice que falta sesion.js y la selfie sale sin ojos).
   23-oct-2026 — y el CRM pregunta por PUENTE.pactarProximoPago antes de
   abrir «Ajustar el proximo pago»: el primer F5 despues de publicar pasa
   todavia por este service worker viejo (v138, fetch con la cache HTTP de
   10 min) y puede traer el crm.html nuevo con el app/puente.js de antes; el
   boton revento con un TypeError mudo, y ahora dice que se recargue
   (pruebas/abono-pactado.test.js). Con ese mismo puente viejo, el pie de la
   lista de Creditos ya no dice que toda la cartera «te deja $0 · 0%» y la
   hoja del abono ya no promete una fecha «abajo» sin casillas: las dos dicen
   que se recargue (23-oct-2026, misma prueba).
   23-oct-2026 — y el espejo y subir.html preguntan por NUBE.PACTOS antes de
   decidir un choque con un pago acordado: con el panel/nube.js de main (sin
   la regla «el pago acordado viaja entero con su lado»), «Mandar lo mio
   encima» copiaba el pacto de la nube a lo del celular y le sumaba el abono
   que el pacto no conocia (675.000 de capital por 625.000 prestados), y la
   cola lo subia. Sin PACTOS la tarjeta no deja decidir y pide recargar
   (pruebas/pacto-en-la-nube.test.js, N8). Lo que el codigo no alcanza es un
   espejo de main ENTERO (abierto sin senal, o suspendido desde antes): para
   eso la receta pide recargar el Panel del bolsillo con senal.
   Lo que una pagina precargada carga con <script src> o <link> esta en la
   lista de abajo, y todo lo de la lista existe:
   pruebas/el-lote-del-27-junto.test.js, seccion 4.
   23-oct-2026 — LA PÁGINA NUEVA YA NO CORRE CON UN .JS VIEJO, DE RAÍZ (misma
   v139). Las tres rejas de arriba (e0ae61a, a12dae4, 1d0267f) tapaban UNA
   función cada una; la clase entera sale de dos ventanas: (1) la caché HTTP
   de GitHub Pages (max-age=600) le da a la página recién bajada un .js de
   hasta 10 min antes, porque el v138 pide con fetch(req) a secas y un F5 solo
   revalida la página, no sus .js; (2) con señal floja el v138 contesta el .js
   que no bajó con el de SU caché. La nota del 21-oct («'no-cache' ... ya no
   mezcla») vale con ESTE service worker mandando; mientras manda el v138, que
   es el que sirve el primer F5 después de publicar, las dos siguen abiertas.
   LA SOLUCIÓN: la versión en la dirección. Cada .js propio que cambió desde
   lo publicado se pide como …/archivo.js?v=139, con la MISMA dirección en
   todas las páginas (y en los cargarScript y URL_… que lo piden a mano), y
   aquí se precarga con esa misma dirección. Ninguna caché tiene nada viejo
   con ese nombre: la HTTP nunca lo vio, el v138 tampoco (y no usa
   ignoreSearch), y si este ya se instaló, el caches.match del v138 lo
   encuentra en la caché nueva (mira todas). Lo que no cambió sigue con su
   dirección de siempre: se revalida con un 304 de pocos bytes en vez de
   bajarse entero en cada publicación.
   Lo que queda es que NO llegue (el v138 contesta index.html a lo que no
   guardó): para eso cada uno de esos .js firma al empezar (TG_LLEGARON) y cada
   página que escribe empieza su bloque grande con «¿LLEGÓ LO QUE PEDÍ?»: si
   uno no firmó, la pantalla dice que se recargue y no arranca. index.html no
   la lleva: no escribe nada que importe y su bloque ya se corta solo.
   POR QUÉ ESTA Y NO SOLO EL APRETÓN DE MANOS: una firma sola DETECTA la
   mezcla pero no la evita. Con el v138 mandando, el F5 volvería a sacar el .js
   viejo de la caché HTTP durante 10 min, y la pantalla de «recarga» volvería
   después de cada recarga; sin señal, la app quedaría muda hasta tenerla. Con
   la dirección nueva el primer F5 ya trae todo nuevo, y la firma solo salta
   cuando de verdad falta un archivo.
   POR QUÉ NO ignoreSearch: con él, una página de la próxima versión (?v=140)
   abierta sin señal bajo ESTE service worker encontraría el ?v=139 guardado
   aquí: la misma mezcla, una publicación más tarde. La coincidencia exacta es
   la reja.
   LA REGLA PARA LO QUE SIGUE: al cambiar un .js propio que ya estaba
   publicado, su ?v= sube al número de CACHE de esa publicación en TODAS las
   páginas que lo piden y en ARCHIVOS, y el archivo conserva su firma antes
   de su código (primero y no al final: si más abajo revienta en algún
   teléfono, eso no es mezcla, y frenar la página por eso la dejaría en
   «recarga» para siempre). La guardia de las páginas es UNA copia: si
   cambias una, cámbialas todas.
   pruebas/la-pagina-nueva-no-corre-con-un-js-viejo.test.js compara
   contra origin/main (lo publicado), no deja pasar uno sin lo otro, y simula
   el teléfono con v138 (el sw.js de main de verdad, la caché HTTP de 10 min y
   la señal floja) para cada página y cada .js que cambió. Las rejas de las
   tres rondas se quedan como segunda capa. */
/* 23-oct-2026, MISMA v139 (el lote sigue sin publicar): LA MARCA DE ORO. Los
   cuatro app/icono-*.png CAMBIAN CON EL MISMO NOMBRE (el manifiesto y el APK los
   nombran así) y van caché-primero: llegan porque la v139 se instala de cero
   frente a la v138 publicada, con la precarga en 'no-cache'. Un teléfono que ya
   instaló esta v139 desde la copia de prueba se queda con los íconos de antes
   hasta la próxima versión. Entra app/marca.svg (NUEVO, en la precarga): la G
   y la palabra en imagen, para las páginas que no llevan los moldes en línea
   (legal/, descargas/, play/borrar-cuenta.html y la configuración de socio). */
/* 23-oct-2026, MISMA v139 (el lote sigue sin publicar): sin señal, lo que no
   es una navegación y no está guardado ya no recibe index.html (ver el fetch,
   «SOLO PARA UNA NAVEGACIÓN»). El número no sube porque v139 no está en
   ninguna dirección pública: el único teléfono con v139 (la copia de prueba
   del 23-oct) recibe este sw.js por sus bytes, que es lo que el navegador
   compara, y la precarga pide con 'no-cache', así que su caché se refresca
   con el mismo nombre. Nada quedó envenenado en disco: el HTML servido como
   .js nunca se guardó bajo la dirección del .js (solo se guarda lo que llegó
   de la red). */
/* v140 — 30-oct-2026. EL LOTE DEL VIERNES: chat-1 (el chat se mueve solo en
   el CRM, en el celular de Joan y en la app del cliente) y «el gerente
   agrega» (William agrega prospectos a mano y por archivo, y descarga su
   base). Entran DOS archivos nuevos a la precarga: app/chat-vivo.js SIN
   versión en la dirección (es nuevo: no hay copia vieja con la que
   mezclarse, y las tres páginas lo piden igual, como vigila
   pruebas/las-tres-pantallas-el-mismo-reloj.test.js; el día que cambie,
   ahí sí lleva ?v=), y panel/agregar-prospectos.js?v=140, que crm.html pide
   con versión y firma al llegar. Ningún .js ya publicado cambió frente a
   v139 (git diff 5c61d08 -- app panel platachat play), así que ninguna otra
   dirección se mueve: lo que dice ?v=139 sigue siendo ese mismo archivo, y
   se revalida con un 304 en vez de bajarse entero. Cambian páginas
   (panel/crm.html, panel/espejo.html y app/socio.html), y VERSION_SITIO sube
   a v140 en las cinco que se actualizan solas. */
/* v141 — el lote que sigue al del viernes 30-oct: «TU FONDO DE PENSIONES».
   El paso opcional del registro (play/), la tarjeta «Tu historia laboral» de
   la app (app/socio.html), «📄 Fondo de pensiones» en el CRM (panel/crm.html)
   y la política (legal/privacidad.html). Entran TRES archivos nuevos a la
   precarga, SIN versión en la dirección (son nuevos: no hay copia vieja con
   la que mezclarse, y las páginas los piden fuera del guardián: si no
   llegan, el paso, la tarjeta y el bloque del CRM no aparecen y todo sigue
   como antes): app/fondos-pension.js, app/historia-laboral.js y
   panel/historia-laboral-crm.js. app/cumplimiento.js sí cambia (lo que la
   app recoge y lo que se borra con la cuenta), así que pasa a ?v=141 en
   play/index.html, en play/borrar-cuenta.html y aquí. La base va ANTES:
   base/20261103_el_fondo_de_pensiones.sql (sin ella, lo que el cliente
   sube se queda en su teléfono y la pantalla lo dice). VERSION_SITIO sube a
   v141 en las cinco páginas que se actualizan solas.
   28-oct-2026 (arreglador final, R1) — y app/motor.js también cambia: el tramo
   M1 de TRAMOS_MORA decía «gestión con referencias» (la Ley 2300, art. 4,
   prohíbe cobrar a través de ellas). Estaba publicado sin versión en la
   dirección, así que desde aquí lo piden con ?v=141 las siete páginas que lo
   cargan (app/socio.html, play/, platachat/, panel/crm.html, espejo.html,
   subir.html y traer.html), firma al llegar como puente.js, y se precarga así.
   Y por lo mismo app/cuenta.js (el «para qué» de las referencias y el título
   de su paso decían que se las llamaría o que responden por la deuda) y
   app/revision-registro.js (dos notas del CRM decían «para que lo sepas si
   algún día hay que llamarla»): pasan a ?v=141 en todas las páginas que los
   piden (revision-registro.js estrena la firma, y panel/revision.html, que no
   pedía nada con versión, estrena la guardia), y aquí. */
/* v142 — «CERRAR EL CRÉDITO CON LO QUE JOAN DIGA» (30-oct-2026). «Se lo
   perdoné» cierra el crédito con cualquier monto, en los cuatro tipos
   (quincenal, a cuotas, plan del §8 y pago acordado): la plata va primero al
   capital, lo que no alcanza de capital es pérdida y se cuenta aparte («Capital
   perdido», al lado de «Descuentos dados»). Cambian dos .js ya publicados:
   app/puente.js (la ley: cierreConPerdon y las cuentas del capital perdido) y
   panel/nube.js (la condonación del cierre viaja con su plan, y capitalPerdido
   es un campo pisable). Los dos pasan a ?v=142 en todas las páginas que los
   piden (puente.js: app/socio.html, panel/crm.html, panel/espejo.html,
   panel/subir.html, panel/traer.html y platachat/; nube.js: panel/crm.html,
   panel/espejo.html, panel/subir.html y panel/traer.html), firman al llegar
   como siempre, y se precargan así. Cambian páginas (panel/crm.html,
   panel/espejo.html, panel/subir.html) y VERSION_SITIO sube a v142 en las cinco
   que se actualizan solas. No hay base nueva: la nube guarda la condonación tal
   cual (jsonb) y no la valida en el servidor.
   31-oct-2026, la revisión del mismo lote: UN CIERRE CON PÉRDIDA NO ES UN PAGO
   (cerroConPerdida en app/puente.js). Cambian dos .js más ya publicados, y los
   dos estrenan la firma de llegada y se precargan con ?v=142:
   app/comisiones.js (ni «el cliente pagó su primer crédito» ni la recurrencia
   de un crédito cerrado perdiendo capital), que pide solo panel/crm.html, y
   app/gente.js («Tu gente» cuenta lo pagado con la misma vara que la garantía
   por referidos), que pide solo panel/espejo.html. Cambia también
   app/socio.html (Historial e insignias: «Cerrado», no «Pagado en fecha»), que
   ya iba en v142.
   31-oct-2026, la segunda revisión: el castigo de los 20 días cae solo si el
   crédito llegó abierto a los 20 días (el cierre con pérdida termina el
   tramo, como cualquier cierre), lo bloqueado del asesor se suelta con el
   primer crédito que el cliente pague de verdad después, el riesgo sugerido
   no marca al cliente (decisión 4 de Joan), y después de cerrar con pérdida
   el CRM ofrece 'cierre' («tu crédito quedó cerrado»), no el recibo de
   «gracias por tu cumplimiento», y el celular no lo mete en «Pagaron ayer».
   Los mismos archivos, ya en v142: nada sube de versión.
   OJO al integrar: la rama registro-tope (otra sesión, sin publicar) también
   pensaba en v142. La que se publique de segunda sube a v143.
   3-nov-2026, el mismo lote: LA CÉDULA QUE FALTA SE DICE. Joan: «no veo las fotos
   de la cédula» (un registro con solo el rostro). Con el permiso dado y sin ninguna
   foto, «Continuar» y «Prefiero escribir mis datos» pasaban callados; ahora se
   avisa una vez, también al dejar «Tu rostro», y se puede seguir: NO se bloquea,
   decisión de Joan del 3-nov (Decreto 1377, art. 6). La bandeja anota qué fotos
   tomó y cómo se leyó su cédula (fotos_tomadas, cedula_leida_con), y el CRM dice
   lo que se sabe y trae «💬 Pedirle las fotos por el chat». Cambian dos páginas,
   play/index.html y panel/crm.html, ya en v142, y ningún .js publicado: nada
   sube de versión. No hay base nueva: registrar_abierto guarda esos pares de
   texto como cualquier otro.
   4-nov-2026, la revisión del mismo lote: EL TERCER CAMINO DE «GRACIAS POR CUMPLIR».
   El 📲 de asesor y gerente abría con «ya quedó registrado tu pago» para todo el
   que cerró su crédito, hasta con $0. Cambian dos .js más ya publicados, y los dos
   estrenan la firma de llegada y se precargan con ?v=142: app/gestion-asesor.js (la
   plantilla) y app/etapas.js (la etapa se lee «Cerró su crédito»; la llave sigue
   siendo PAGADO). Los dos los pide solo panel/crm.html. Y un abono del otro aparato
   que el cierre no conocía baja la pérdida (app/puente.js, ya en v142). «Pagado» se
   va del detalle, del Calendario y de los diálogos de borrar, y del celular; en el
   §8 la cuota exacta escrita también ofrece «Se lo perdoné» (panel/crm.html y
   panel/espejo.html, ya en v142). Y el CRM no
   afirma de la cédula que falta lo que no se sabe, «Volver» tras «Tomar las fotos»
   regresa a «Tu rostro», y un pasaporte se llama pasaporte: dos páginas, play/index.html
   y panel/crm.html, ya en v142, y ningún .js publicado.
   9-nov-2026, la segunda ronda de la revisión, y main (04e6ac2) junto en la rama: la
   salida de la puerta del PIN, traer.html y el chat del equipo vienen de main, que
   está en v141, así que publicar esto es publicar v142 encima de lo que ya hay.
   Cambian páginas, todas ya en v142: panel/crm.html (PlataChat como en main, la fila
   «Cédula leída», la ficha con lo que dijo la base, la marca de la fila, «Revisar la
   cartera», la galería, el WhatsApp del cierre con cuál crédito, el detalle a 390 px,
   el botón después de la casilla, el capital perdido en total), panel/espejo.html (la
   tarjeta del choque, «volvieron», el total, {credito}), panel/subir.html (la tarjeta
   del choque) y play/index.html (la vuelta de la cámara tras «Tomar las fotos»; su
   VERSION_PLAY sube al 9-nov). Y un .js ya en v142 y sin publicar: app/puente.js (un
   solo perdón del cierre cuenta, un «Pagó todo» de v141 no se lee como cierre con
   pérdida, y exporta condonacionVigente). Nada más sube de versión. No hay base nueva.
   4-nov-2026, v143 — LOS DEFECTOS DE PLATA YA VIVOS (E1 del plan del CRM en la nube). Una
   pestaña vieja ya no pisa un cobro: guardar() se niega y lo dice. Dos abonos iguales son
   dos, porque el abono suelto nace con id. El cupo sale igual en todos los aparatos: el
   puntero de la foto viaja, y una foto de verdad pasa a una marca; ninguna foto sube. El
   PIN y la fecha del último respaldo son de cada aparato: lo que baja no los quita y lo
   que sube no los lleva. En un aparato sin cartera, la puerta de crm.html es la de main (su
   salida «Traer mi cartera», que ganó al juntar el 9-nov); de esta rama queda que una sesión
   guardada no abre ahí un CRM en $0.
   Cambian dos .js ya publicados, y los dos ya firmaban al llegar: panel/nube.js, que piden
   panel/crm.html, panel/espejo.html, panel/subir.html y panel/traer.html, y
   panel/nube-crm.js, que pide solo panel/crm.html (cambió una nota; la regla mira el
   texto). Pasan a ?v=143 en esas páginas y en la precarga. Cambian páginas (crm, espejo,
   subir y traer) y VERSION_SITIO sube a v143 en las cinco que se actualizan solas. No hay
   base nueva: la nube guarda los punteros y las marcas tal cual (jsonb).
   OJO: tiene que publicarse ANTES del SQL del PIN (E2), y con la cola del iPhone en cero:
   el computador resube una vez las fichas con fotos.
   9-nov-2026, v143 junto con lote-v142 (765281a), que se publica antes, el mar 10-nov: la
   revisión de E1 y lo que v142 dejó pendiente. En la nube: un abono de antes empareja
   contando cuántas veces está; el pago acordado y la prórroga cuentan los repetidos; el
   mismo día y monto con id en los dos aparatos se pregunta («Dejar lo de la nube» deja uno
   solo); la foto de un cruce deshecho no vuelve. En una pestaña vieja: la nube se toca
   solo si guardar() entró, ningún diálogo dice «✓ registrado» tras negarse, una pintada no
   saca la franja, la franja se va cuando algo entra, y la puerta relee antes de comparar
   el PIN. «Traer» no le quita a un aparato con cartera su PIN ni la fecha del respaldo, y
   el aviso del PIN que viaja ya no manda a subir los ajustes (desde v143 el PIN no sube).
   Del cierre con pérdida: un «Se lo perdoné» de v141 con gananciaPago 0 no se lee como
   pérdida; lo que sobra se pregunta cada vez (decisión de Joan) y hasta entonces no cuenta
   en ninguna cifra; el plan del §8 con un abono suelto ya cierra.
   Cambia un .js más, ya publicado y que ya firmaba al llegar: app/puente.js, que piden
   app/socio.html, panel/crm.html, panel/espejo.html, panel/subir.html, panel/traer.html y
   platachat/index.html: pasa a ?v=143 en esas páginas y en la precarga. panel/nube.js y
   panel/nube-crm.js ya estaban en ?v=143. CACHE y VERSION_SITIO ya decían v143. No hay base
   nueva: sobranteDecidido es un campo más del crédito (jsonb). La regla de los ?v= se mide
   contra lo que estará publicado: TG_PUBLICADO=lote-v142.
   9-nov-2026, v143 (tercera tanda de E1): LA REGLA DE JOAN, ENTERA. «Que me pregunte cada
   vez» vale para todo crédito cerrado cuyo cierre no conoció un abono del otro aparato, haya
   o no capital perdido: con «Se lo perdoné» sin pérdida o con «Pagó todo», esa plata se
   esfumaba de todas las cifras. Hasta que Joan decida, no cuenta en ninguna y las del cierre
   quedan como se anotaron (también la pérdida: un abono menor que ella ya no la baja solo,
   como en v142). Tres respuestas, solo las que tienen sentido: «Es plata nueva: lo cobro»
   (capital perdido, mora y costo perdonados, en ese orden; el resto a su favor), «Queda a
   su favor» y «Era la misma plata» (nueva: no suma nada). La decisión guarda su cifra y su
   cierre, viaja con el crédito y, contra nada del otro lado, ya no es choque; dos distintas
   sí, y las tarjetas dicen cuál es cuál. Los créditos ya cerrados con v141 o v142 que tengan
   un abono así empiezan a preguntar: el Tablero los nombra. Y lo que dejó la revisión: en el
   celular, «Lo que registraste hoy» suma su total; en una pestaña vieja, «Listo: quedaron
   anotados» y «Listo: … antes de ese cruce» callan si no quedó nada; un disco ilegible no
   abre solo un CRM en $0; «Traer» conserva el PIN de un aparato con cartera y PIN propio
   aunque la nube traiga uno de antes de v143, y dice qué PIN pedirá el CRM; y un crédito
   cerrado dice «Capital prestado».
   Cambian app/puente.js y panel/nube.js, que ya iban en ?v=143, y las páginas crm, espejo,
   subir y traer. CACHE y VERSION_SITIO ya decían v143. No hay base nueva: la decisión es
   el mismo campo sobranteDecidido, con su cifra y su cierre (jsonb).
   9-nov-2026, v143 (cuarta tanda de E1): QUE LA PANTALLA DIGA LO QUE HACE LA CUENTA. El
   celular dice «Capital prestado» en un crédito cerrado sin pérdida, como el computador. En
   el detalle del CRM, la lista de abonos dice de cada abono que el cierre no conoció lo que
   es: por decidir, cobrado (cuánto volvió a capital y cuánto es ganancia), a su favor o «era
   la misma plata»; ya no lo llama «capital que vuelve». «Entró de verdad» dice que el perdón
   se cobró con la plata del otro aparato, en vez de «$0 perdonados». La ayuda de «Queda a su
   favor» nombra solo lo que hubo. Los créditos del aviso del Tablero van en el color de la
   alerta y su código no se parte, y los botones de la caja miden 44 px en pantalla chica. Y
   un hueco que hoy no se alcanza: con cuotas, lo cobrado de esa plata cae en la quincena de
   su descuento (antes bajaba el descuento y no sumaba a ninguna ganancia).
   Cambian app/puente.js, que ya iba en ?v=143 (no sube nada), y las páginas crm y espejo.
   No hay base nueva.
   OJO, distinto de v142: app/comisiones.js y app/gente.js (referidos, racha y «Créditos que
   pagó») preguntan cerroConPerdida, que lee perdidaDelCierre. En v142 un abono del celular
   que cubría la pérdida la bajaba solo, y el cierre dejaba de contar como pérdida. Desde v143
   ese cierre sigue contando como pérdida (la comisión espera, y no cuenta como pago para el
   referido, la racha ni «Créditos que pagó») hasta que Joan escoja «Lo cobro». Es lo
   prudente: puede ser la misma plata.
   9-nov-2026, v143 (la propuesta conectada): LA APP INSTALADA VE Y ACEPTA SU PROPUESTA.
   Una clienta pidió en play/, Joan le mandó una propuesta, y su app (app/socio.html)
   solo decía «Nos falta un paso de nuestro lado»: esa página nunca preguntaba por la
   solicitud. Ahora la cuenta sin juntar (arriba de todo) y la junta (arriba de Inicio)
   dicen en qué va —pidió, hay una propuesta esperando su respuesta, o aceptó y a dónde
   se le consigna— y dejan aceptar con «Las condiciones de este crédito», «¿A dónde te
   consignamos?» y la casilla, con las mismas funciones de la base que play/ (mismos
   parámetros, mismo orden, mismos respaldos sin la migración): la misma constancia.
   Entra un .js NUEVO, app/propuesta-en-la-app.js, con ?v=143 en la dirección (firma al
   llegar, y socio.html no arranca sin él), y cambia uno publicado, app/sesion-socio.js
   (textoSinJuntar dice primero lo de su crédito), que pasa a ?v=143 en socio.html y en
   la precarga. socio.html pide además app/bancos-colombia.js y app/cuentas-pago.js, que
   no cambiaron y ya estaban en la precarga. No hay base nueva.
   Y en el CRM (panel/crm.html, la misma tanda): la ficha trae «Lo que pidió» —cada
   solicitud abierta de esa persona, de la ficha y de su registro, con lo pedido, lo
   propuesto, en qué va y los botones de la bandeja; aceptada, «Registrar el crédito
   con lo que aceptó» (crearDesdeSolicitud)— y dice si la cuenta de su registro no está
   junta, con el botón de juntar de siempre (nunca la junta sola). «＋ Nuevo crédito»,
   «＋ Con garantía» y el formulario de Créditos avisan ANTES si hay una propuesta
   abierta, con las dos salidas. Y al crear la ficha desde una solicitud se ofrece
   juntar su cuenta. Solo cambia la página: ningún .js del CRM sube de versión.
   Y lo que el CRM promete: «en su app la ve» y «cuando la acepte desde su app» solo se
   dicen de las solicitudes que su app puede mostrar (las que quedaron con su celular:
   mi_solicitud busca por ahí). De las que quedaron con la cédula de una ficha (pedidas
   desde una cuenta junta) se dice que su app no las ve, en la bandeja, en la ficha, al
   proponer y al tratar de desembolsar.
   10-nov-2026, v143 (el remate de la propuesta conectada, tras la revisión del 10-nov):
   UNA SOLICITUD, UN CRÉDITO. Con la app mostrando «Acepto», un crédito registrado a
   mano dejaba la propuesta abierta, y si ella la aceptaba después salía un segundo
   crédito por lo mismo. Ahora el CRM, después de un crédito a mano, pregunta si cierra
   la propuesta. El aviso de antes también encuentra las propuestas por el celular del
   formulario, aunque no haya ficha todavía. Y la ficha y «Registrar el crédito con lo
   que aceptó» dicen si ya hay un crédito registrado después de esa propuesta, y para
   registrar otro piden un sí explícito.
   LA PROPUESTA VENCIDA. Las propuestas viejas que nadie contestó le habrían salido de
   golpe con «Acepto», con su fecha de pago ya pasada. En la app, una propuesta cuya
   fecha de pago (o primera cuota) ya llegó no se acepta: se dice, y se pide una nueva
   por el chat. En el CRM se marca «Vencida» en la bandeja y en la ficha, y registrarla
   pide un sí explícito. Ni play/ ni la base lo frenan todavía.
   Y tres arreglos más en la app: «Aceptaste» va arriba de las condiciones; la cuenta
   junta sin señal ya no le dice «No pude ver…» a quien nunca pidió nada; y un segundo
   «Acepto» después de una respuesta perdida le pregunta a la base antes de decir que
   no quedó. Cambian app/propuesta-en-la-app.js y app/sesion-socio.js, que ya estaban
   en ?v=143 (en socio.html y en la precarga), y la página app/socio.html
   (VERSION_APP 2026-11-10). En el CRM solo cambia la página. No hay base nueva. */
/* 13-nov-2026, v144 — SALE DESPUÉS DE v143 (primero lote-v142, luego plata-e1 y la
   propuesta conectada, que van juntas en v143). Es lote-v144: la propuesta conectada
   más mapa-clientes, v144-solicitudes y v144-cedula. Lo que trae:
   · EL MAPA (panel/crm.html, la pestaña «🗺️ Mapa»): los clientes por departamento y
     municipio, y «🏁 Conquistas», los municipios donde ya hay clientes. Entran tres
     archivos NUEVOS que pide solo crm.html: panel/mapa-lugares.js,
     panel/mapa-clientes.js y panel/mapa-clientes.css. Llevan ?v=143 desde que nacieron
     y nunca se publicaron, así que no hay copia vieja con la que mezclarse; están en la
     precarga. El JSON de panel/mapa/ (~570 KB) no se precarga: se pide al abrir la
     pestaña.
   · LA PESTAÑA «📨 SOLICITUDES» (panel/crm.html): la bandeja sale de Socios a su propia
     pestaña, la segunda del menú, agrupada por lo que toca hacer (proponer, desembolsar,
     vencidas, esperando que acepten, pegadas del WhatsApp). Lo que se sabe del día del
     registro se dice como del registro («🪪 Se registró sin la cédula»); «⚠️ Falta su
     cédula» solo cuando la nube confirma que no la tiene (archivos_de_registro, una vez
     por persona), porque la cédula que el cliente sube después no queda en el registro
     ni en la ficha. El número del menú cuenta las nuevas, las aceptadas y las de
     propuesta vencida. Cuando alguien pide, el Tablero dice «🔔 Fulano pidió $X» y
     el título del navegador suma las que no se han mirado; lo visto vive en el
     localStorage de ese navegador (tg_solicitudes_vistas), nunca en la cartera ni en la
     nube, y otra pestaña del CRM abierta se entera. Con el CRM escondido el reloj solo
     pregunta por el chat: la solicitud nueva se ve al volver. Los recados de «Olvidé
     mi contraseña» se quedan en Socios, con su número.
   · VENTAS CON COMERCIAL (panel/crm.html): «🚀 Comercial» deja de ser pestaña. Lo de
     invitar vive en «📈 Ventas», debajo del embudo («🚀 Invitar a la app»), con los
     mismos ids y la misma autorización; irA('comercial') abre Ventas. El menú del
     equipo no cambia. En el CRM solo cambia la página: ningún .js suyo sube.
   · FALTA LA CÉDULA (app/socio.html y play/index.html): «Tu información está
     incompleta: falta la foto de tu cédula», con «Subir mi cédula», sin frenar nada.
     Entra un .js NUEVO, app/falta-la-cedula.js, con ?v=144 (firma al llegar), que piden
     las dos páginas. app/propuesta-en-la-app.js, que sale en v143 con ?v=143, cambia
     (extraPropuesta) y pasa a ?v=144 en socio.html y en la precarga. VERSION_APP y
     VERSION_PLAY quedan en 2026-11-13.
   · LA PROPUESTA QUINCENAL A CUOTAS (rama propuesta-a-cuotas, 13-nov). Joan: «al momento
     de hacer la contrapropuesta no me permite la opción de cuotas y elegir el número de
     cuotas y las fechas, solo me lo permite con créditos con garantía». En el CRM,
     «✏️ Proponer» tiene tres formas: «Un solo pago», «A cuotas» (la nueva: el crédito
     quincenal a cuotas, de 2 a 6, la última a no más de 186 días, con la fecha y el % de
     cada cuota, con el mismo formulario y el mismo motor del registro a cuotas de
     📊 Créditos) y «Con garantía · mensual» (el préstamo con garantía, que se llamaba
     «A cuotas · con garantía»). Desembolsarla registra el mismo crédito que el registro a
     cuotas, con las fechas y los % aceptados, o no registra nada si el motor de ese día
     no da peso por peso lo aceptado. La ficha y 📨 Solicitudes la dicen en una línea. El
     cliente la lee en pesos (app/calculadora-solicitud.js, condiciones): la garantía del
     quincenal cuota por cuota y el recargo sobre el capital de la cuota. Cambia un .js
     ya publicado, app/calculadora-solicitud.js, que pasa de ?v=139 a ?v=144 en las cinco
     páginas que lo piden (app/socio.html, play/, platachat/, index.html y el CRM) y en la
     precarga; PlataChat sube su VERSION_APP a 2026-11-13 (socio.html y play/ ya estaban
     en esa fecha). CACHE y VERSION_SITIO no cambian: ya dicen v144.
     Y lo que arregló la revisión del 13-nov: «A cuotas» pide el mismo sí aparte del
     registro a cuotas cuando una cuota pasa del estándar (confirmaCostoAltoDeCuotas);
     a 390 px la vista previa se lee entera, un renglón por cuota en vez de la tabla que
     cortaba Capital, Costo y Total (también en el registro a cuotas de 📊 Créditos, que
     tenía la misma), y las filas de fecha, % y capital ya no se salen de la caja;
     «Proponer» abre en «A cuotas» cuando lo pedido pasa de 60 días y no hay propuesta,
     y «Un solo pago» arranca en 60 días como mucho; VERSION_CONDICIONES sube a
     2026-11-13 y el CRM marca como descuadre una quincenal a cuotas aceptada con la
     versión vieja (una página con la calculadora de antes la leyó como la del préstamo
     con garantía). app/calculadora-solicitud.js vuelve a cambiar, pero sigue en ?v=144:
     v144 no ha salido, así que no hay otra copia publicada con ese número.
   CACHE y VERSION_SITIO suben a v144 en las cinco páginas que se actualizan solas.
   HAY BASE NUEVA, SIN APLICAR: base/20261113_falta_tu_cedula.sql (la función de sesión
   mis_fotos_del_registro). Joan la pega entera en el SQL Editor y le da Run; se puede
   correr dos veces y termina con una tabla de 6 filas en true. Después: Settings → API →
   Reload schema. Para comprobarla otro día: base/comprobar_20261113_falta_tu_cedula.sql
   (solo mira). Sin ella la app no muestra la tarjeta (no dice nada falso); lo demás de
   v144 no la necesita.
   Y OTRA, TAMBIÉN SIN APLICAR, que va DESPUÉS de esa: base/20261113b_propuesta_quincenal_
   a_cuotas.sql (contrapropuesta_quincenal_a_cuotas, la que guarda la propuesta a cuotas,
   y la revisión de sus cifras). Joan la pega entera en el SQL Editor y le da Run; se
   puede correr dos veces, no toca ninguna función que ya exista ni ninguna fila, y
   termina con una tabla de 8 filas en true. Después: Settings → API → Reload schema.
   Para comprobarla otro día: base/comprobar_20261113b_propuesta_quincenal_a_cuotas.sql
   (solo mira). Sin ella, «Mandarle esta propuesta» de «A cuotas» dice que falta ese
   archivo y no manda nada; «Un solo pago» y «Con garantía · mensual» siguen como siempre.
   La regla de los ?v= se mide contra lo que estará publicado antes:
   TG_PUBLICADO=propuesta-conectada. */
/* 13-nov-2026, v145 — SALE DESPUÉS DE v144 (main = 431f488). Es lote-v145: v145-chat y
   v145-mapa. Joan: «quiero que desde la pestaña de solicitudes yo le pueda escribir al
   cliente y no tenga que recurrir a whatsapp, y quiero que se mejore el mapa ya que no
   se ven los municipios». Lo que trae:
   · «💬 ESCRIBIRLE» DESDE «📨 SOLICITUDES» (panel/crm.html, rama v145-chat): cada fila
     abre el MISMO cuadro de 💬 Chat encima de la pestaña, sin cambiar de pestaña, con el
     hilo que la base usa para esa solicitud: con celular (play/, PlataChat) se le
     pregunta a la nube (chat_hilo_de_celular), como en 📥 Registrados, y una cuenta sin
     juntar abre su hilo '0'+celular, nunca el de la ficha dueña del número (también la
     que llega sin columna celular y con la «cédula» igual al celular, como las de play/
     de antes del 8-oct: esa también se le pregunta a la nube); sin celular (socio.html),
     la llave con que nació; la pegada de un WhatsApp con ficha, el hilo de
     la ficha; sin ficha no hay chat y el botón lo dice y deja WhatsApp. La fila dice
     «· N sin leer» con la lista que ya trae 💬 Chat. El mismo botón sale en «Lo que
     pidió» de la ficha y en el 🔔 del Tablero; no sale en modo #equipo. Después de
     «Mandarle esta propuesta» (un solo pago, a cuotas y con garantía) sale «💬 Avisarle
     por el chat» con el mensaje ESCRITO en pesos y fechas, sin %: no se manda nada hasta
     que Joan toca «Enviar», y se abre en «Créditos nuevos» aunque haya algo sin leer en
     Cobranzas (una oferta de crédito no sale por donde aplica la Ley 2300). A PlataChat,
     con un solo pago o a cuotas, no: la base ya le escribe la propuesta en su chat, y
     sale «💬 Ver su chat» con el cuadro vacío. Al celular del cliente no le llega aviso:
     lo ve al abrir la app, y la pantalla lo dice.
   · EL MAPA DEJA VER LOS MUNICIPIOS (rama v145-mapa): nombre y cifra de cada municipio
     con clientes al abrir un departamento; en Colombia y en Conquistas, los nombres que
     caben y un globito al pasar o tocar; los municipios con clientes marcados encima de
     los departamentos; bordes y escala de color medidos (3:1 o más); Bogotá dentro de
     Cundinamarca (y otros 5 huecos), sin sumar al total; zoom con ＋/－, rueda,
     pellizco y arrastre que no roba el scroll de la página; y «Buscar municipio…».
     Siempre el «1–2», nunca puntos de personas. panel/mapa-clientes.js y
     panel/mapa-clientes.css cambian después de salir en v144 con ?v=143: pasan a ?v=145
     en crm.html y en la precarga. panel/mapa-lugares.js no cambió y sigue en ?v=143.
     El JSON de panel/mapa/ se regeneró con nombre NUEVO (lleva una «b»; ~600 KB) y
     sigue sin ir en la precarga; el de v144 se queda en el repo para un CRM v144 que
     siga abierto y se puede borrar cuando v145 lleve unos días publicado.
   · «🔗 JUNTAR Y DESEMBOLSAR» (panel/crm.html, rama juntar-y-desembolsar). Joan: «no
     quiero ir a otra página para registrar el crédito ya que el cliente aceptó». La fila
     de una solicitud de cuenta sin juntar ya no avisa «júntale la cuenta en 📥
     Registrados y pídele que la vuelva a mandar»: abre «¿Es la misma persona?» con la
     ficha de ese celular y el registro de la cuenta (el MISMO toque de siempre, mirando,
     nunca solo), y si la nube junta sigue con el crédito que aceptó en la misma
     pantalla. Volverla a mandar sobraba: juntada la cuenta, socioDeSolicitud ya pega la
     misma solicitud a la ficha. Si la nube no junta, o pide la clave nueva, no se
     registra nada. Y el final del desembolso quincenal desde una solicitud (de un pago o
     a cuotas; el con garantía no) dice cuánto girar y a dónde («💸 Ya puedes girarle…»).
     La revisión adversaria (17 hallazgos verificados) dejó: el toque usa SOLO el registro
     que la solicitud nombra (lo pide a la nube si no está traído); una cuenta sin
     registro propio (la nube le quitó el registro_id) lo dice arriba, no se cruza y
     ofrece la clave nueva; arriba del toque, qué preguntarle por teléfono (qué pidió y a
     qué cuenta, sin dictárselo); panel/una-puerta.js ya no llama «lo normal» a una
     cuenta abierta días DESPUÉS del registro (y por eso pasa a ?v=145 en crm.html,
     espejo.html y la precarga, con la firma de llegada que lleva todo .js versionado); la mesa de cruce encuentra el registro
     traído de 📨 Solicitudes; un toque abierto por otra puerta olvida lo pendiente;
     aceptada antes de una clave nueva se pregunta antes de desembolsar; y los avisos
     dicen lo que pasó de verdad (anotada o no, propuesta o no, con garantía).
   CACHE y VERSION_SITIO suben a v145 en las cinco páginas que se actualizan solas. Ni
   app/socio.html ni play/ ni PlataChat cambian más que su VERSION_SITIO: VERSION_APP y
   VERSION_PLAY se quedan en 2026-11-13. NO HAY BASE NUEVA. La regla de los ?v= se mide
   contra lo publicado: TG_PUBLICADO=main. */
/* 13-nov-2026 (noche), v146 — SALE DESPUÉS DE v145 (main = 610ab7a). Rama
   v146-subir-y-juntar. Con un cliente real, el primer cliente real del botón: Joan tocó «🔗
   Juntar y desembolsar», lo llamó, tocó «juntar» y le salió «No la junté: este
   computador todavía no subió el historial de esta ficha…», con la instrucción de ir a
   Ajustes → Avanzado → ☁ Subir historiales. Joan: «yo no quiero estar subiendo cosas a
   la nube manualmente… quiero registrar un crédito que fue hecho desde la parte de
   contrapropuesta».
   · SU FICHA SUBE SOLA AL TOCAR (panel/crm.html): el toque de «¿Es la misma persona?»,
     la mesa («compararlos») y «🔗 Juntar su cuenta» de la ficha corren primero la
     subida automática (HistorialesAuto.vuelta(true), lo mismo que el clic en la línea
     de Ajustes, con todas sus puertas) y después juntan POR LA NUBE como siempre; con
     la cuenta junta sigue el crédito que aceptó y el «💸 Ya puedes girarle…».
   · El crédito NUNCA se registra sin juntar: la nube es la que mira la clave nueva, el
     recado abierto, el celular ya junto con otra ficha y la ficha junta con otra
     cuenta. (Un intento lo registraba sin juntar; la revisión adversaria mostró que así
     cobraba un impostor. Otro ponía un botón «☁ Subir su ficha ahora»: era subir a mano,
     y subía a todos aunque la cartera no estuviera comprobada. Los dos se quitaron.)
   · Si este computador no puede subir la ficha —la misma puerta de la subida sola:
     cartera sin comprobar (un respaldo recién importado), la nube con algo más nuevo,
     fichas en discusión, la cartera sin guardar, sin conexión— o si otra ficha tiene su
     mismo celular o cédula, el cuadro lo dice ANTES de que Joan llame, con el porqué
     (las palabras de la línea de Ajustes) y sin ofrecer nada que termine juntando. Si
     la comparación con la nube viene en camino, el toque la espera.
   · Lo que la nube contesta tarde se pinta solo en el modal que lo pidió: la respuesta
     de un cliente ya no pinta su «juntar» en el modal de otro.
   · vigilar.yml escribe el TAP: si algo sale rojo en GitHub, herramientas/anotar-rojos.js
     lo deja en anotaciones que se leen sin iniciar sesión (la v145 salió roja allá y
     verde aquí, y el porqué no se pudo leer).
   Solo cambia panel/crm.html (ningún .js de la página nuevo ni cambiado: sin ?v=
   nuevos). CACHE y VERSION_SITIO suben a v146 en las cinco páginas que se actualizan
   solas. NO HAY BASE NUEVA. La regla de los ?v= se mide contra lo publicado:
   TG_PUBLICADO=main. */
/* 14-nov-2026, v147 — SALE DESPUÉS DE v146 (main = e5088b4). Rama v147-revision.
   PRIMERO, LO QUE PIDIÓ JOAN ESTA MAÑANA: con 23 fichas en discusión (tocadas en el computador
   y en el celular) los historiales no le subían a NADIE y «Juntar y desembolsar» no podía subir
   la ficha del cliente, así que el crédito aceptado no se podía registrar. Joan: «eso de subir
   a la nube manualmente quítalo, quiero que sea automático».
   · historiales-auto.js (?v=147): CLIENTE POR CLIENTE. Con la cartera sin comprobar entera,
     suben solos los clientes que coinciden con la nube y esperan solo los de la discusión (o
     con algo más nuevo allá), contados en la línea. Un ajuste en discusión sigue frenando a
     todos. Y subirUna(socioId): la ficha que Joan está juntando sube sola, aunque esté en
     discusión, con todas las demás puertas (sello, lo no guardado, señal, conexión, el freno
     de la clave, la cartera emparejada).
   · crm.html: el toque usa subirUna y después junta POR LA NUBE como siempre (la nube sigue
     mirando la identidad, y el crédito sigue esperando a que junte). Si su ficha es de las que
     están en discusión, el cuadro lo dice antes: su app va a mostrar lo de este computador.
   · La revisión adversaria de ESTO, antes de publicar (7 hallazgos reales, ninguno registraba
     sin juntar): los que esperan siguen ocupando su fila (la ficha cuyo celular es su llave
     no sube y no le quita la unión); la ficha que Joan juntó deja de esperar (SUELTAS), así
     el crédito que se le registra le llega a su app aunque los demás esperen; quien trajo a
     uno de los que esperan también espera (su garantía cuenta si su referido pagó); el «Ojo»
     del cuadro ya no calla con la comparación vencida (la espera antes de ofrecer el toque, y
     el toque vuelve a mirar); la clave nueva sube su ficha en el momento («una hora después
     se junta sola» no era verdad); y la línea no trae la nube entera cada 5 min para nada.
   Pruebas: pruebas/cliente-por-cliente.test.js (su bloque 4 es la revisión) y los dos últimos
   bloques de juntar-y-desembolsar.
   · La SEGUNDA revisión, también antes de publicar: 5 hallazgos comprobados, los 8 que no
     alcanzó a comprobar y 1 de sus 4 menores (ninguno registraba sin juntar). La ficha sin
     cédula cuya llave es la fila de otra espera (y la nube la cuida también, con
     base/20261224_una_fila_una_persona.sql). La suelta
     caduca a las 12 h. Con un respaldo importado esperan todos, como antes, y el «Ojo» nombra
     el respaldo, no el celular. Un respaldo que entra con una subida en el aire no se mezcla
     con ella. El cuadro ya no se queda en «Comparando…» si la nube falla la segunda vez. La
     mesa de cruce, «🔗 Juntar su cuenta» y la clave nueva desde la ficha dicen el «Ojo». «Se
     junta sola desde las HH:MM» solo si su ficha subió. El crédito registrado a quien ya
     tenía la cuenta junta dice si su app todavía no lo muestra. Y la línea no cuenta como
     «cliente que trajo a otro» a una ficha borrada.
     Pruebas: la-suelta-caduca, el-ojo-tras-un-respaldo, la-fila-de-la-ficha-sin-cedula,
     respaldo-con-subida-en-el-aire, el-respaldo-pausa-cliente-por-cliente,
     el-cuadro-no-se-queda-comparando, el-ojo-en-todas-las-puertas y el bloque 5 de
     cliente-por-cliente.
   Y lo que la revisión adversaria le encontró a «su ficha sube sola al tocar» ya publicada, y
   el rojo de GitHub:
   · Lo de ESTE toque se toma al tocar (el cuadro, la revisión, la solicitud pendiente): si
     mientras sube su ficha Joan cierra el cuadro, dice «No es la misma persona» o abre el de
     otro cliente, el toque NO junta al terminar y lo dice; y no se sigue con una solicitud que
     se abrió durante la espera (seguirTrasJuntar con solEsperada).
   · La mesa decide con la llave de ANTES del cruce: si la nube ya conoce la ficha por ella
     (una ficha antigua sin cédula a la que el cruce le carga la cédula), junta con ella como
     en v145 y registra; si no, sube la ficha ya cruzada y junta con la llave y el nombre de
     ahora. En v146 subía y juntaba con la de antes: no juntaba, no registraba, y decía que
     la nube «todavía no la confirmó».
   · Con la clave de sincronización (o la llave anon) rechazada, el toque no insiste: cada
     vuelta por orden de Joan gastaba un intento del freno que la nube les da a todos.
   · La comparación con la nube se espera 60 s como mucho, y el botón dice «Comparando…».
   · El cuadro que no deja juntar habla del crédito solo si hay uno aceptado.
   · pruebas/el-fondo-de-pensiones.test.js: el rojo de GitHub (la anotación de la v146 lo
     nombró). Esperaba 400 vueltas a la huella del pantallazo, y en GitHub, con menos núcleos
     y el mapa pesado al lado, no alcanzaban; ahora espera hasta 15 s. La app estaba bien.
   Cambian panel/crm.html y panel/historiales-auto.js (su ?v= sube a 147, en crm.html y en la
   lista de abajo). CACHE y VERSION_SITIO suben a v147. NO HAY BASE NUEVA. La regla de los ?v=
   se mide contra lo publicado: TG_PUBLICADO=main. */
/* 14-nov-2026, v148 — SALE DESPUÉS DE v147 (main = 463a30f). Rama v148-en-persona.
   CON EL CLIENTE AL LADO. Joan, con un cliente sentado a su lado, no pudo registrarle el
   crédito que aceptó: «¿Es la misma persona?» solo ofrecía Cerrar («sigue sin tener un botón
   para registrar»). A «si la nube no logra juntar la cuenta, ¿el botón igual debe registrar
   el crédito?» contestó «Sí, registrarlo igual»: él lo verifica en persona. Esto deshace,
   SOLO para ese caso, «el crédito solo con la cuenta junta» del 13-nov.
   · crm.html: cuando juntar no se puede ahora (la ficha no sube, la nube pide la clave nueva
     o su hora) o la nube ya dijo que no a esa solicitud, el cuadro ofrece «✍️ Está conmigo:
     registrar el crédito sin juntar». Abre tres casillas (su cédula; la propuesta aceptada en
     SU celular; la cuenta a la que se le gira, dicha por él), y sin las tres no registra. Con
     ellas, crearDesdeSolicitud con todas sus rejas (constancia, vencida, cuotas, cupo); el
     crédito lleva `sinJuntar`, y la ficha queda por juntar con el registro de la solicitud
     (se junta sola cuando la nube la deje, con todo lo que la nube mira).
   · No se ofrece con la ficha junta con OTRA cuenta (esa cuenta vería el crédito), ni al
     equipo. Juntar sigue siendo lo primero, y su botón dice ahora que también registra.
   Pruebas: pruebas/con-el-cliente-al-lado.test.js (17, fallan con v147), y la guarda de
   juntar-y-desembolsar dice ahora que el ÚNICO camino sin juntar es el de las tres casillas.
   Solo cambia panel/crm.html (ningún .js de la página nuevo ni cambiado: sin ?v= nuevos).
   CACHE y VERSION_SITIO suben a v148. NO HAY BASE NUEVA. TG_PUBLICADO=main. */
/* 14-nov-2026, v149 — SALE DESPUÉS DE v148 (main = 6e359e2). Rama pista-niveles.
   LA PISTA DE LOS MUNDOS. Joan: «quiero que la página del cliente tenga una pestaña con una
   pista interactiva donde muestra el nivel, que se vea más gamificado… como si cada nivel
   fuera un mundo diferente». Vio tres tandas de bocetos y eligió: «Sí, la A así».
   · app/socio.html: una sexta pestaña, «Pista», entre Mi garantía e Historial. Abre en el
     mundo del nivel del cliente (una isla que flota, con la pista encima) y lo pone en el
     punto de su garantía. Cada crédito pagado es una piedra; con sello si se pagó en la
     fecha. Al tocar un mundo, una hoja con lo que lo abre.
   · Es crédito: nada invita a pedir («Pedir no suma: suma pagar»); el nivel no cambia el
     crédito, y la hoja lo dice leyendo al motor; la garantía no se llama plata, y no se
     muestra a nadie más. «Te faltan» es la frase de Inicio y «en fecha», la del Historial.
   · app/pista-niveles.js y app/pista-niveles.css, NUEVOS: sin versión en la dirección (ver
     la lista de abajo). Si no llegan, la pestaña no se ofrece y la app abre igual.
   · La barra de abajo pasa a seis pestañas: cada una mide su palabra (pista-niveles.css).
   Pruebas: pruebas/pista-niveles.test.js (70). No se tocan motor.js ni puente.js.
   SALE SIN HABERSE VISTO EN UN TELÉFONO DE VERDAD: solo en Chrome sin ventana, en claro y
   en oscuro. Si algo se ve mal, se deshace con un revert de esta versión: es adorno.
   CACHE y VERSION_SITIO suben a v149. NO HAY BASE NUEVA. TG_PUBLICADO=main.
   OJO CON EL NÚMERO: la rama mapa-detallado también preparó «v149» y no ha salido. La que
   salga segunda toma el número siguiente (su nota lo dice igual). */
/* 14-nov-2026, v150 — SALE DESPUÉS DE v149 (main = 8861c76). Rama mapa-detallado.
   EL MAPA, MUCHO MÁS DETALLADO. Joan: «mejorar el mapa del crm que se vea mucho más
   detallado». Con tres bocetos delante escogió Bogotá y la Sabana por localidades, con las
   calles de OpenStreetMap debajo. En una cartera que nace en la Sabana, la mitad de los
   clientes caía en «Bogotá» como una sola mancha, pintada hasta el páramo de Sumapaz.
   · BOGOTÁ POR DENTRO (panel/mapa-clientes.js): tocar Bogotá, en el mapa o en una lista, la
     ABRE en sus 20 localidades con sus vecinos de la Sabana (borde fino), en Departamentos y
     en Conquistas. Una localidad se conquista como un municipio; Bogotá sigue contando como
     UNO de los 1.122 (la cifra de Colombia no salta). El zoom llega ahí a 1,4 km, y el
     buscador encuentra localidades y barrios.
   · LA LOCALIDAD (panel/mapa-lugares.js) sale de «Ciudad» y de «Barrio», que el registro
     pide obligatorio y el mapa no miraba, con la lista oficial de barrios (Catastro y
     Planeación de Bogotá). NO ADIVINA: un barrio que está en dos localidades («Lisboa»), uno
     vago («sur») o uno que no casa con la ciudad queda «sin localidad», se dice por qué, y
     sigue contando en Bogotá. Zonas, nunca puntos: el barrio no se pinta ni se cuenta, y el
     GPS, la IP y la dirección siguen sin leerse.
   · EL «1–2», UN PISO MÁS ABAJO: las localidades pasan por las mismas funciones, y el total
     de Bogotá es ahora la suma de lo que se ve de sus partes (va en rango si alguna dice
     «1–2»): exacto, dejaba despejar una localidad restando.
   · LAS CALLES: teselas de tile.openstreetmap.org, en gris y debajo de las zonas, solo en
     Bogotá y en Departamentos, con su crédito sobre el mapa y un botón para quitarlas. De
     la cartera no sale nada: cada tesela pide una ventana (z/x/y), con lo que manda
     cualquier imagen (la IP, el navegador y el sitio de donde viene, que OpenStreetMap
     pide). Son de otro origen: este service worker las deja pasar y NO las guarda (sus
     condiciones no dejan guardarlas para usar sin señal). Es un servidor gratis y sin
     garantía: si no contesta, el mapa sigue igual sin calles y lo dice; si un día bloquea
     al sitio, lo que suele llegar son imágenes que lo dicen: se ven, y el botón las quita.
   · El archivo de Bogotá (NUEVO, en panel/mapa/, 126 KB; lo arma herramientas/mapa-bogota.js,
     ver panel/mapa/FUENTES.md): no va en la precarga —por eso aquí no se nombra: una prueba
     vigila que no se cuele—; se pide junto al de Colombia al abrir la pestaña, y sin él no
     hay mapa (con reintentar, que ahora sí vuelve a la red: ver abajo).
   panel/mapa-lugares.js, panel/mapa-clientes.js y panel/mapa-clientes.css cambian después de
   publicados: pasan a ?v=150 en crm.html y en ARCHIVOS.
   Pruebas: pruebas/mapa-bogota.test.js (139, nuevas) y cuatro de mapa-clientes.test.js que
   cambian a propósito (tocar Bogotá ya no la marca: la abre).
   LA REVISIÓN ANTES DE PUBLICAR (14-nov) cambió esto, cada cosa con su prueba:
   · Bogotá se CONQUISTA con lo que se ve de los que pagaron en sus partes. Si los rangos
     no alcanzan a decirlo, dice «falta 1 o ninguno» (pintada «con clientes», no cuenta
     como conquistada): con su cifra exacta se despejaba una localidad restando.
   · El barrio del registro solo vale si el registro también es de Bogotá: «Compartir» de
     Soacha no es Ciudad Bolívar.
   · Lo que solo se PARECE a un nombre de la lista ya no ubica («Modelo», «Sosiego»):
     medido quitando cada nombre de Catastro, eso se equivocaba en uno de cada cuatro.
     «Perdomo» y «Niza» a secas quedan sin localidad («Perdomo, Ciudad Bolívar» sí).
   · Lo de dentro de un paréntesis oficial que no es un nombre («(ASD)», «(CALLE 131A)»)
     ya no es una llave; el contorno ya no entra y sale por un borde de adentro.
   · En pantalla: más de 36 teselas bajan un zoom en vez de dejar el mapa sin calles; las
     que vuelven a hacer falta antes de 700 ms no se quitan; buscar un municipio de fuera
     desde Bogotá en Conquistas lo busca en Colombia; el globito no se queda en Sumapaz;
     las etiquetas fijas de Bogotá ceden si no caben; una localidad sin ubicados dice
     cuántos «sin localidad» pueden ser de ella.
   · Y 26 pruebas para lo que ninguna miraba (sección 8): de 51 mutaciones nuevas del
     código del mapa, 36 pasaban sin que nada se cayera. Ahora cada una tira alguna.
   LA SEGUNDA REVISIÓN (15-nov), sobre esto mismo, cambió esto otro, también con su prueba:
   · Lo demás cuenta igual con coma que sin ella: «Patio Bonito Bosa» y «Suba Compartir» ya
     no caen en la localidad escrita (Patio Bonito es de Kennedy; Compartir, de Ciudad
     Bolívar): no casan, como «Patio Bonito, Bosa». Con «de» delante («Portal de Suba»)
     sigue siendo la del nombre.
   · Seis localidades se llaman también como un barrio de OTRA, y en «Barrio» eso
     confundía: «Sumapaz, Torre 3» caía en el páramo y «Santa Fe, Antonio Nariño», en Bosa.
     (En «Ciudad», el nombre de una localidad es esa localidad: a propósito.) Una de esas vale sola si otro trozo la
     confirma («Las Cruces, Santa Fe») o dice «Localidad de…»; dos localidades escritas que
     solo casan en una tercera no casan (un barrido de todos los pares lo vigila).
   · El barrio del registro se lee con la ciudad del registro (registro «Suba» + «Patio
     Bonito»: no casa, aunque la ficha diga Bogotá) y se tira solo si esa ciudad es OTRO
     municipio o un departamento; la pestaña dice cuál. Una errata («Bogtá») o un sector
     («Engativá Pueblo») ya no lo tiran.
   · La cola se quita en dos tiempos: «Tunjuelito Rural Manzana 4» es de Usme, no de la
     localidad Tunjuelito. Y «parte alta/baja/media» es cola: «Rocío parte baja» es Santa
     Fe. El archivo de Bogotá se rehízo (y otra vez en la tercera revisión: abajo).
   · En pantalla: una proyección rota ya no cuelga la pestaña pidiendo teselas; el buscador
     lee un barrio como se lee la ficha; Sumapaz («fuera de esta ventana») sin ubicados dice
     cuántos «sin localidad» pueden ser de ahí, como las demás.
   · Cada uno de esos 23 arreglos, deshecho uno a uno, tira al menos una prueba.
   LA TERCERA REVISIÓN (15-nov) encontró que la segunda había abierto puertas nuevas, y las
   cerró, también con su prueba (sección 9 de pruebas/mapa-bogota.test.js):
   · Ensanchar la localidad escrita con los barrios que se llaman como ella y cruzarla
     después con el barrio la dejaba caer en OTRA: «La Esperanza, San Cristóbal» salía en
     Usaquén (allá hay un barrio «San Cristóbal») y «Teusaquillo Altos de Suba», en Suba.
     Ahora la localidad escrita va sola siempre que otra cosa del texto diga algo, y se
     ensancha solo cuando nada más dice nada («Narnia, Santa Fe»: Santa Fe, Bosa o Los
     Mártires). Con una delante y otra detrás, el barrio de en medio va con una de las dos.
   · Y un último candado: si el cliente escribió el nombre de una localidad, la que sale
     tiene que ser una de las que escribió; si no, no casa. Un barrido de 622.350 textos
     (cada barrio de la lista con cada localidad, en nueve formas) da 0 fuera de lo escrito,
     salvo «Santa Fe, Bosa 37»: es el barrio oficial «Bosa 37», que es de Bosa.
   · El registro con una ciudad que no se reconoce («Soacha Compartir», «Soacah», «Faca»)
     ya no presta su barrio: no reconocerla no prueba que sea Bogotá. Tampoco una que el
     buscador da por otro municipio, aunque se llame como una localidad: «Candelaria,
     Valle» y «Ciudad Bolívar, Antioquia» son de allá («Candelaria» a secas sigue siendo la
     localidad). Lo presta una errata de «Bogotá» a una letra («Bogtá», «Bogtoa») si ningún
     municipio queda igual de cerca («Sogota» también es Socotá; «Bonita», a dos, no es
     errata), y un barrio de la lista («Engativá Pueblo»), que cuenta como una cosa dicha
     más («Engativá Pueblo» + «Compartir» no casa).
   · «Tunjuelito Rural parte alta» (y con «II» o «sector 2») vuelve a ser de Usme, y «Páramo
     Urbano I Manzana 4», de Usaquén (esa «I» no es una letra de la dirección). Un nombre
     oficial con su cola cae donde dice el nombre: «Bochica II parte alta» es de Engativá,
     no «Bochica» en dos. El archivo de Bogotá guarda de cada nombre oficial solo el entero
     y su punta: los pasos de en medio («santa cecilia sector», de «Santa Cecilia Sector
     I») eran más vagos que el nombre y escogían una de cuatro. Se rehízo: 2.766 llaves,
     225 en más de una localidad.
   · Lo que no casa da como opciones lo que se escribió, no los barrios que se llaman como
     la localidad: esas opciones suman en «pueden ser de aquí».
   · Más textos quedan «sin localidad», a propósito: es lo que pide no adivinar. La nota de
     la pestaña da las razones (la cuarta revisión la completó: abajo).
   · Dos ramas que no cambiaban nada en 635.000 textos se quitaron.
   LA CUARTA REVISIÓN (15-nov) confirmó seis cosas más. Cada una tiene su prueba (sección 10
   de pruebas/mapa-bogota.test.js):
   · «Casa 12, Tunjuelito Rural» caía en Tunjuelito: quitada la cola («rural»), quedaba esa
     localidad pegada al final. Ya no se toma si, con su cola y con lo que tenga delante, es
     un barrio de la lista que no está en ella: es de Usme. Igual «Casa 12, San Rafael Usme
     Rural I», que es de San Cristóbal y caía en Usme.
   · «casa 5» o «torre 2» detrás del barrio lo escondían, y ganaba la localidad escrita:
     «Patio Bonito casa 5, Bosa» salía en Bosa, y «Patio Bonito, Bosa» no casa. Ahora la
     casa o la torre con lo de la dirección detrás se quita («La Torre 2» y «Villa de la
     Torre 2» siguen siendo esos barrios).
   · Un registro con un departamento que se llama como un barrio de aquí («Santander»,
     «Quindío», «Magdalena») prestaba su barrio: «Centro» salía en Antonio Nariño. Se tira,
     como «Cundinamarca». La tercera vuelta había quitado esa comprobación creyéndola de
     sobra, y no lo era.
   · «Bogotá - Soacha», en «Ciudad» o en el registro: el buscador de municipios lo pone en
     Bogotá por el primer trozo, y «Compartir» salía en Ciudad Bolívar. Ahora es «otro
     municipio», como «Soacha - Compartir» en «Barrio», y la fila dice que deje en «Ciudad»
     solo el municipio donde vive. «Bogotá, Cundinamarca», «Bogotá, Colombia» y «Bogotá -
     Kennedy» siguen siendo Bogotá.
   · La pestaña decía «Ese barrio está en varias localidades» de «Centro histórico, La
     Candelaria», y aconsejaba escribir la localidad al lado, que ya estaba. La duda es
     otra: «La Candelaria» se llama también como un barrio de Suba (y lo mismo Santa Fe, San
     Cristóbal, Antonio Nariño, Sumapaz y «Rafael Uribe»). Ahora la fila lo dice y aconseja
     ponerla en «Ciudad» (cómo, lo corrigió la quinta revisión: abajo).
   · La nota de los sin localidad no nombraba lo escrito en «Barrio» que no casa entre sí
     («Patio Bonito, Bosa»), ni el barrio del registro que se tiró. Ahora da todas las
     razones: sin barrio (o el del registro es de otra ciudad), fuera de la lista o en
     varias localidades, la localidad escrita que se llama como un barrio de otra, lo
     escrito que apunta a localidades distintas, u otro municipio.
   · Medido: los 622.350 textos de la tercera vuelta dan lo mismo (0 fuera de lo escrito,
     salvo «Santa Fe, Bosa 37»). De 625.542 textos cambian 11, todos de una llave rara del
     Catastro («Villa Gladis Sector La»), y ninguno hacia «ubicado». El archivo de Bogotá no
     cambia: rehecha la lista con esto, salen las mismas 2.766 llaves.
   LA QUINTA REVISIÓN (15-nov) confirmó seis cosas más. Cada una tiene su prueba (sección 11):
   · «Cundinamarca casa 5» o «Colombia torre 2» en «Barrio» caían en Puente Aranda o en
     Barrios Unidos, que tienen barrios con esos nombres: quitada la dirección, quedaba el
     departamento o el país. Ahora no valen, igual que «Cundinamarca» sola, que ya no se
     sabía. El barrio Cundinamarca de la lista sigue con su llave.
   · La dirección DELANTE del barrio («Mz 4 Lt 12 Patio Bonito, Bosa», «Casa 5 Patio
     Bonito», «Torre 3 Apto 402 Timiza») lo escondía, y ganaba la localidad escrita, como
     con la casa detrás. Ahora se quita también, y lo que queda cuenta de último («Casa
     Blanca» no se toca: no sigue un número). Con eso, «Lote 5 Tunjuelito Rural» y «Casa 12,
     Tunjuelito Rural sector», que quedaban sin saberse, son de Usme.
   · «Bogotá - Soacha Cundinamarca», en «Ciudad» o en el registro, volvía a prestar el
     barrio: con el departamento pegado no se veía Soacha. Se quita, como al buscar el
     municipio. «Ciudad Bolívar Antioquia» es el de Antioquia, y un departamento que no es el
     suyo («Soacha Boyacá») no lo vuelve Bogotá.
   · Un municipio que se llama como un barrio de aquí («Bogotá - Madrid», «Bogotá -
     Florencia») se tomaba siempre por el barrio, y «Compartir» salía en Ciudad Bolívar.
     Ahora decide lo escrito en «Barrio»: si casa con el barrio de ese nombre («Madrid» o
     «Quiroga», de Rafael Uribe Uribe), es el barrio; si no, es el otro municipio; si no
     dice nada, no se escoge.
   · Los dos consejos de la pestaña («ponla en Ciudad») sacaban de Bogotá a quien los
     siguiera con Santa Fe, San Cristóbal o Ciudad Bolívar: solas en «Ciudad» son también
     municipios de Antioquia y de Bolívar, y el cliente pasaba a «sin ubicar». Ahora dicen
     «Bogotá - Santa Fe», que deja en Bogotá y en su localidad a las veinte (una prueba las
     recorre por el camino entero del mapa), y el de arriba avisa por qué no sola.
   · Los barridos cazaron tres cosas que la primera versión de estos arreglos rompía, y
     quedaron bien antes de publicar: «Colombia II» y «Cundinamarca II» (la cola de un nombre,
     no una dirección) volvían a quedar sin llave, y «Usaquén Colombia II» caía en Usaquén;
     quitar varios pares de delante de un tirón se comía parte del nombre oficial («Mz 4 Lote
     95A Anexo Soratama»); y «Candelaria Boyacá» pasaba a otro municipio.
   · Medido: los 622.350 textos de la tercera vuelta dan lo mismo (0 fuera de lo escrito,
     salvo «Santa Fe, Bosa 37»), y los 625.468 de la cuarta no cambian en nada. Con la
     dirección delante (232.344 textos: cuatro direcciones, cada llave sola y con cada
     localidad), 0 caen fuera de su llave y de lo escrito, y los que no dan lo mismo que sin
     la dirección siguen sin localidad, salvo la localidad homónima escrita dos veces («Mz 4
     La Candelaria, La Candelaria» sale en La Candelaria; sin la dirección queda en duda).
     En «Ciudad», de 401.070 «Bogotá - <municipio que se llama como un barrio>» con cada
     barrio, los ubicados caen todos donde los dos barrios casan («Bogotá - Colombia» es el
     país y sigue siendo Bogotá). El archivo de Bogotá no cambia: las mismas 2.766 llaves.
   · La fila de «Ciudad» con otro municipio dice además, cuando ese nombre es también un
     barrio de aquí («Bogotá - Madrid»), que si es el barrio va en «Barrio».
   LA SEXTA REVISIÓN (15-nov) confirmó siete cosas; cuatro quedan arregladas, cada una con su
   prueba (sección 12), y tres quedan escritas abajo:
   · Una dirección pegada al municipio lo escondía: «Casa 5 Soacha, Compartir», «Compartir,
     Soacha casa 5» o «Mz 4 Lt 12 Mosquera, Villa Nueva» caían en Ciudad Bolívar o en
     Kennedy. Ahora la dirección se quita, delante o detrás, y es «otro municipio», en
     «Barrio», en «Ciudad» y en el registro: «Soacha casa 5» da lo mismo que «Soacha, casa 5».
     El barrio de aquí que se llama como un municipio sigue siendo el barrio («Madrid casa 5»;
     «Cabrera Colombia», que es de Chapinero: lo cazó el barrido de esta vuelta).
   · «Bogotá - Soacha Cundinamarca Colombia»: el país detrás del departamento escondía a
     Soacha, y «Compartir» volvía a Ciudad Bolívar. Se quita.
   · «Bogotá - Restrepo Santander» + «Policarpa» salía en otro municipio (el Restrepo del
     Meta) por un arreglo de la quinta. Con un departamento que no es el suyo, el nombre que
     es también un barrio de aquí sigue ahora la regla del barrio: es Antonio Nariño.
     «Florencia Boyacá» en «Barrio» ya no es el municipio del Caquetá.
   · En «Ciudad», «Kennedy Cundinamarca», «Engativá Cund» o «Kennedy Colombia» no se leían
     como esa localidad, y decidía el barrio solo («Compartir» caía en Ciudad Bolívar en vez
     de chocar). Ahora sí; solo en «Ciudad», porque en «Barrio» «Cundinamarca» y «Colombia»
     son también barrios de la lista.
   · Medido: con el municipio y su dirección (590.964 textos: 222 municipios, los de
     Cundinamarca y los que se llaman como un barrio de aquí, en nueve formas y con 121
     barrios de la lista, en «Barrio» y en «Ciudad»), 324.847 pasan a dar lo mismo que sin la
     dirección (antes caían en una localidad o en duda) y ninguno cambia a peor. Los 625.512
     textos de antes, los 622.350 de la tercera vuelta, los 802.140 de «Ciudad», los de la
     dirección delante y detrás y el archivo de Bogotá dan lo mismo que en la quinta. Lo que
     ya venía y no cambia: «Cabrera Colombia, 1 de mayo» sale en San Cristóbal (sin el país,
     choca con el barrio Cabrera, de Chapinero).
   · Quedan, sabidas, y van aparte:
     - el municipio con algo más pegado detrás que no es una dirección («Soacha Ciudad
       Verde, Compartir», «Bogotá - Soacha sur» + «Compartir») cae en Bogotá. Leer el
       municipio por el principio del texto lo arreglaría, pero 40 barrios de la lista
       empiezan por el nombre de un municipio («Prado Veraniego», «Bello Horizonte», «Ospina
       Pérez»), y escritos con cualquier cosa detrás saldrían de Bogotá;
     - una dirección de calle delante del barrio, con la localidad en «Ciudad» («Kennedy» +
       «Cl 72 # 80-20 Bachué»), y una localidad pegada al barrio detrás de la casa («Casa 5
       Bosa Piamonte» con «Kennedy») dejan ganar a la localidad de «Ciudad»;
     - la localidad homónima escrita dos veces con la dirección («Mz 4 La Candelaria, La
       Candelaria») sale en La Candelaria, y sin la dirección queda en duda.
   · De 97 mutaciones (cada arreglo de la segunda a la sexta revisión, deshecho uno a uno),
     96 tiran alguna prueba. La que no, «dos localidades pegadas que solo casan en una
     tercera», ya la para el último candado: quitarla solo cambia las opciones de un texto con
     dos localidades y un barrio en medio.
   · Queda, y viene de antes: un barrio de una sola palabra de cuatro letras con su número
     detrás («Roma 2, Bosa») deja ganar a la localidad escrita, porque la llave que queda al
     quitarle la cola es demasiado corta para usarse.
   CACHE y VERSION_SITIO suben a v150. NO HAY BASE NUEVA. TG_PUBLICADO=main.
   EL NÚMERO: esta rama había preparado «v149» y salió segunda: ese número lo tomó la pestaña
   «Pista» (su nota, arriba, lo avisaba). Por eso es v150. Las dos van en esta versión y no
   se pisan: de lo de la Pista aquí solo cambia VERSION_SITIO (app/socio.html no tiene otra
   línea distinta), y de la precarga, las tres del mapa. La suite corrió con las dos juntas.
   LA RAMA CACHÉ-PRIMERO YA NO GUARDA UN ERROR (lo encontró la revisión antes de publicar):
   guardaba cualquier respuesta, y un 503 o un 404 en la primera bajada de un archivo
   quedaba servido desde aquí, sin volver a la red, hasta la versión siguiente: «↻
   Reintentar» no podía arreglar nada. Ahora solo guarda lo que llegó bien (res.ok); lo
   demás se entrega y se olvida, y el pedido siguiente vuelve al servidor. Vale desde que
   manda ESTE sw.js: en la primera apertura después de publicar todavía manda el de v149,
   que guarda cualquier respuesta, y un error en esa ventana sigue saliendo en «↻
   Reintentar» unos segundos, hasta que este se activa (skipWaiting) y borra esa caché.
   PARA DESHACER CON ESTA ENCIMA: la nota de v149 dice que la Pista se deshace con un revert
   de su versión, y `git revert 8861c76` ahora choca en las cinco VERSION_SITIO y en CACHE.
   Se revierten 3c8e306 y 99b9670 (un choque en ARCHIVOS: se quita el bloque de la Pista),
   8861c76 se deja, y se sale con v151. El mapa, igual: se revierte su commit; CACHE y
   VERSION_SITIO, que el revert deja en v149, suben a v151, y los tres archivos del mapa,
   que el revert devuelve a ?v=143 y ?v=145, pasan también a ?v=151 en crm.html, en
   ARCHIVOS y en lo que espera pruebas/mapa-clientes.test.js (la regla de la nota de v139:
   sin eso, dos pruebas en rojo). El número nunca baja:
   app/actualizar.js solo avisa de una versión nueva cuando la caché es MAYOR que la página. */
/* 16-nov-2026, v151 — SALE DESPUÉS DE v150 (main = 8d13167). Rama v151-pestana.
   UNA FICHA CON «Bogotá, Colombia.» DEJABA LA PESTAÑA DEL MAPA EN BLANCO, PARA TODOS.
   Con el punto detrás («Bogotá, Colombia.»), o con «DC», «D.C.», «Distrito Capital», una
   coma, un signo o un emoji después del país, en «Ciudad» o en la ciudad del registro, la
   función que quita el país (ubicar, en panel/mapa-lugares.js) no quitaba nada y se volvía a
   llamar a sí misma sin fin: el navegador cortaba con un error y la pestaña no se dibujaba.
   Venía del 9-nov y estaba publicado. Lo encontró la segunda revisión del municipio en una
   punta (rama mapa-detallado, sin publicar), y sale solo, antes, porque tumba la pestaña.
   · Ahora la expresión quita también lo que va detrás del país, y ubicar solo vuelve a
     llamarse si quitarlo acortó el texto. Lo que no sabe quitar («D.T. y C.», «Mpio») se
     queda como estaba (sin ubicar, como en v150), pero ya no tumba nada.
   · Medido contra v150: cambian solo los textos que tumbaban la pestaña, que ahora salen
     en Bogotá (o en su municipio: «Soacha, Colombia.» es Soacha, como sin el punto); lo
     demás da lo mismo (cifras en el commit).
   · Pruebas: dos nuevas al final de pruebas/mapa-bogota.test.js (sección 13); deshacer
     cada parte del arreglo tira alguna.
   Solo cambia panel/mapa-lugares.js: pasa a ?v=151 en crm.html, en ARCHIVOS y en lo que
   espera pruebas/mapa-clientes.test.js; mapa-clientes.js y su hoja siguen en ?v=150.
   CACHE y VERSION_SITIO suben a v151. NO HAY BASE NUEVA. TG_PUBLICADO=main.
   EL MUNICIPIO EN UNA PUNTA («Soacha Ciudad Verde, Compartir», el límite que dejó v150) NO
   va en esta versión: sigue en la rama mapa-detallado y saldrá con el número que esté libre.
   PARA DESHACER: se revierte el commit de v151; CACHE y VERSION_SITIO, que el revert deja en
   v150, suben a v152, y mapa-lugares.js, que vuelve a ?v=150, pasa a ?v=152 en crm.html, en
   ARCHIVOS y en su prueba (la regla de la nota de v139). Donde la nota de v150 dice «se sale
   con v151», es la siguiente libre. El número nunca baja. */
/* 17-nov-2026, v152 — SALE DESPUÉS DE v151 (main = a4ee149). Rama v152-punta.
   EL MUNICIPIO AL PRINCIPIO DEL BARRIO O DE «CIUDAD»: «Soacha Ciudad Verde, Compartir» ES SOACHA.
   El límite que dejó v150: con «Bogotá» en «Ciudad» y «Soacha Ciudad Verde, Compartir» en
   «Barrio», el cliente caía en Ciudad Bolívar (por el Compartir de Bogotá); «Bogotá - Soacha
   sur» con un barrio, igual. Ahora, si ningún trozo nombra un municipio entero (lo de v151, que
   no cambia), se mira el PRINCIPIO de cada trozo: «Soacha Ciudad Verde», «Mosquera centro»,
   «Chía centro». El cliente queda «sin localidad» con su porqué («el barrio nombra otro
   municipio: Soacha»), como si hubiera escrito «Soacha, Ciudad Verde».
   · Solo municipios de CUNDINAMARCA: quien escribe «Bogotá» y vive en otro municipio vive casi
     siempre en uno que la rodea, y los conjuntos de Bogotá se llaman como ciudades de otras
     partes («Toledo Etapa 2», «Málaga Real»). Se leen 96 de los 116; los otros 20 son un barrio
     de aquí o un pedazo de uno («Madrid II», «El Horizonte Vía a Cota Salitre», «Antonio
     Nariño», «Venecia», «San Francisco») y se quedan como en v151.
   · Los candados. Lo escrito aparte manda: una localidad nombrada en CUALQUIER parte del barrio,
     de «Ciudad» o de la ciudad del registro («Soacha sur, Kennedy 8», «vivo en Bosa», «Bogotá -
     Kennedy 8», «Bogotá - Soacha sur» + «Piamonte, Bosa»), o el municipio de «Ciudad». Lo de
     detrás del municipio tiene que PARECER UN NOMBRE DE SITIO: no vale si trae una palabra
     gramatical («y», «a», «al», «ya», «no», «mi»: una lista cerrada, el idioma no tiene más), un
     verbo de vivir o trabajar («Mosquera trabajo»), una distancia («10 min», «2 cuadras») o una
     cercanía, también en diminutivo («cerquita», «ladito», «juntico»); «la» y «de» sí valen
     («Soacha La Despensa»). Otro municipio detrás no se escoge («San Mateo Soacha», «Soacha
     Mosquera»), ni dos trozos con dos municipios, ni un trozo de más de 12 palabras (es una
     frase, y la cuenta crecía con el cubo del largo).
   · La lectura al FINAL del texto («Compartir Soacha») NO va: la tercera revisión del 16-nov
     encontró que depende de listas de palabras que nunca acaban («Portal de Toledo, Timiza»,
     «Bosa, cerquita a Soacha», «trabajando en Funza»). Sigue como en v151. Tampoco se leen,
     y quedan como en v151: la dirección delante («Calle 5 # 3-20 Soacha Ciudad Verde»), el
     departamento delante («Cundinamarca Soacha…») y «Bogotá Soacha sur» sin guion.
   · Límites conocidos, en la dirección de v151: «Sureña, La Calera rural» es La Calera (v151 ya
     decía La Calera de «Sureña, La Calera»; la vía a La Calera tiene veredas de Chapinero), y
     «Soacha Bosques de San Mateo» no se lee (San Mateo es también un municipio de Boyacá).
   · Como en v151 con el nombre solo: «Bogotá - Girardot centro» (o Jerusalén, o Ricaurte, que
     son también barrios de aquí) con un barrio que no es el suyo es el municipio.
   · De paso: «Colombia Bogotá» en «Ciudad» era Colombia, el municipio del Huila (venía de
     v150): ahora es Bogotá, como «Colombia - Bogotá».
   · Medido contra v151: ver el commit.
   Solo cambia panel/mapa-lugares.js: pasa a ?v=152 en crm.html, en ARCHIVOS y en lo que espera
   pruebas/mapa-clientes.test.js; mapa-clientes.js y su hoja siguen en ?v=150.
   CACHE y VERSION_SITIO suben a v152. NO HAY BASE NUEVA. TG_PUBLICADO=main.
   PARA DESHACER: se revierte el commit de v152; CACHE y VERSION_SITIO, que el revert deja en
   v151, suben a v153, y mapa-lugares.js, que vuelve a ?v=151, pasa a ?v=153 en crm.html, en
   ARCHIVOS y en su prueba (la regla de la nota de v139). El número nunca baja. */
/* 20-nov-2026, v153 — SALE DESPUÉS DE v152 (main = 2d318f6). Rama v153-portada, encima de
   portada-sin-como-entrar (65b09e5).
   LA PORTADA SIN LA FRANJA «CÓMO ENTRAR». Joan, 17-nov: «mucha informacion que el cliente no
   leera, mas simplificado». Se va la franja del final de index.html y el «Entrar» de la cabecera
   lleva directo a play/. Lo que la franja decía ya se dice donde hace falta: que la cuenta se abre
   sola y cada solicitud se revisa a mano (arriba, en la portada), y que quien ya era cliente entra
   sin ningún código (en la fachada de play/, al registrarse).
   · Es el plan B del 18-nov: las fotos de la gente de «Para qué te sirve» iban a salir en esta
     versión, pero la clave de Cloudflare no estaba el jueves 19-nov a las 20:00. Salen aparte,
     con la siguiente libre (receta: RECETA-FOTOS-GENTE.md, fuera de git).
   Solo cambian index.html y dos pruebas (dos-links, una-puerta-cierres-socio). index.html está en
   ARCHIVOS, así que sube el CACHE: ningún teléfono se queda con la franja vieja.
   CACHE y VERSION_SITIO suben a v153. NO HAY BASE NUEVA. TG_PUBLICADO=main.
   PARA DESHACER: se revierten este commit y 65b09e5; CACHE y VERSION_SITIO, que el revert deja
   en v152, suben a la siguiente libre. El número nunca baja. */
/* 18-nov-2026, v154 — rama navidad, PUBLICADA EL VIE 20-NOV encima de v153 (la portada).
   Estaba prevista para el mié 25-nov, sola; Joan la adelantó: «cuando termines publica
   todo», y escogió «Portada + Navidad + barra». La Navidad igual no se ve hasta el mar
   1-dic (se prende sola); desde hoy solo se ve la barra de la garantía, el quinto commit.
   CACHE y VERSION_SITIO suben a v154.
   NAVIDAD, DEL 1-DIC AL 7-ENE. Joan, 18-nov: «que tengamos en la plataforma un diseño de
   temporada navideña hasta el 7 de enero». Escogió el boceto 18-A, el alumbrado («Sí, lo
   recomendado»): una guirnalda de focos que cuelga de la cabecera y «¡Feliz Navidad!»
   junto al chip del nivel.
   · app/temporada.js y app/temporada.css, NUEVOS (sin versión): se prende sola el mar
     1-dic a las 00:00 y se apaga sola el vie 8-ene a las 00:00, en hora de Colombia
     leída del reloj del teléfono (sin señal también). Vuelve sola cada diciembre.
   · Una línea de hoja y una de guion en app/socio.html, play/index.html e index.html, más
     VERSION_APP y VERSION_PLAY al 2026-11-18 (la prueba de las fechas lo exige). Ningún
     otro HTML cambia: la guirnalda cuelga del .wrap de la cabecera por CSS.
   · pruebas/pedir-a-la-medida.test.js: la lista de guiones de index.html suma
     app/temporada.js.
   · Ningún texto promete nada (ni regalos, ni bonos, ni rifas: Ley 643); los focos no
     titilan si el teléfono pide menos movimiento; sin filtros: dos imágenes que se repiten.
   · Para verla antes del 1-dic en un teléfono: …/app/socio.html?temporada=navidad.
   · 18-nov, SEGUNDO COMMIT DE LA RAMA: NAVIDAD EN TODA LA APP. Joan: «desde la calculadora
     hasta el logo que aparece al comienzo de la aplicacion todo tenga tematica y decoracion
     navideña». Escogió el boceto A, «Pino y oro»: gorro de Papá Noel en la G (bienvenida y
     cabecera), lluvia de oro y «¡Feliz Navidad!» en la bienvenida, rama de pino con bolas en
     las tarjetas de laca, acebo en las de papel y en la pestaña encendida, y la perilla de
     las calculadoras como bola de árbol (roja, azul, de oro). Todo en app/temporada.css; el
     saludo de la bienvenida lo pone temporada.js. Ni los botones de pedir ni la Pista se
     adornan. En diciembre el deslizador de la calculadora pierde el relleno rojo a la
     izquierda de la perilla (Joan lo sabe). Ningún archivo nuevo: la precarga no cambia.
   · 18-nov, TERCER COMMIT: TAMBIÉN play/ Y LA PORTADA. A la pregunta de si el pino iba también
     en las tarjetas de play/ y de la portada, Joan: «Sí, también». En play/, la rama en sus
     seis tarjetas de laca y el acebo en las de papel; en la portada, la rama en la caja de la
     calculadora. En la app y en play/ llevan también las tarjetas que van en una caja con id:
     el resultado de la calculadora de la app y la historia laboral, que el segundo commit
     dejaba sin adorno. Y una regla para todas: la tarjeta que abre con un aviso (el ámbar de
     la propuesta, el de los datos personales, un error; no el verde de «Listo») va sin
     adorno, porque lo que pide atención no compite con un adorno. Tampoco se adorna el aviso
     ámbar de la portada («haz la cuenta»). Solo cambia app/temporada.css; las páginas, en
     comentarios.
   · 20-nov, CUARTO COMMIT: LOS DIBUJOS, PULIDOS. Joan: «sigue puliendo los graficos». Se
     redibujaron los cuatro que flojeaban: el pino (las agujas iban en hileras iguales y se
     veían como una cremallera), el gorro (ahora con peluche), los focos (con forma de foco
     navideño y casquillo verde) y el acebo (dos verdes, sin el borde claro de calcomanía).
     Mismos sitios, tamaños y reglas: solo cambian los dibujos de app/temporada.css.
   · 20-nov, QUINTO COMMIT: LA BARRA DE LA GARANTÍA ES UN ELIXIR. NO ES DE TEMPORADA: se
     queda todo el año. Joan: «mejora la barra de garantia … que sea como una materia azul
     con energia … que se vea como ese elixir». Escogió el boceto B de tres: la tarjeta «Tu
     garantía» de Inicio pasa a la laca, y la barra es un líquido azul en un tubo con aro de
     oro, con ondas, burbujas, un brillo que la cruza y un destello en la punta. El riel de la
     Pista es el mismo. El largo sigue siendo la garantía real. Toca app/socio.html
     (VERSION_APP 2026-11-20) y app/pista-niveles.css; la hoja va caché-primero, así que sale
     con el CACHE nuevo. Pruebas: pruebas/elixir.test.js. Para deshacer solo la barra, se
     revierte este commit.
   Pruebas: pruebas/temporada.test.js. NO HAY BASE NUEVA. No se tocan motor.js ni puente.js.
   PARA DESHACER: se quitan las seis líneas de las páginas (o se revierten los cuatro primeros
   commits; el quinto no es de temporada) y se sale con el número siguiente; si solo molesta la fecha, cambia navidad() en temporada.js. */
/* 16-nov-2026, v155 — rama misiones, PUBLICADA EL VIE 20-NOV dentro de v155, JUNTO con la
   Pista completa (ver su nota, abajo). Estaba prevista para el lun 7-dic, después de
   invita-y-crece (lun 30-nov) y de cadenas (jue 3-dic). Joan la adelantó el 20-nov
   («Todo hoy»), así que esas dos ramas se mezclan ahora encima de esta. pista-niveles.js
   va con ?v=155 (aquí y en socio.html).
   LAS MISIONES. Joan: «en los niveles vamos a motivar más el cliente como con misiones…
   que se sienta más interesante subir de nivel». Plan decidido el 16-nov («Sí, las
   recomendadas») y bocetos aprobados ese día («Sí, así»).
   · Dentro de la Pista (D7-A): las misiones de la quincena (pagar en la fecha ★, y
     «Madrugador», 2 días antes ★★), el perfil (★ con 5, 10 y los 13 datos que no son
     sensibles), las rachas de 3, 6 y 12 y la mejor racha.
   · Cada 3 estrellas aparece una cosa en la isla (bandera, árbol, banca, farol, puesto
     de mercado…). Las estrellas NO son plata, no suben el cupo ni mueven el nivel (D1-A).
   · Un título por mundo, el personaje en la pista (moto, bici, carro, bus o a pie), la
     llegada a un mundo nuevo (una sola vez) con su imagen para WhatsApp sin montos, y el
     álbum «Tus islas».
   · «Invita a alguien» está APAGADA hasta el abogado (D4, jue 26-nov). «Abona al
     capital» no está: el paquete no trae la fecha de los abonos.
   · La insignia «Primer crédito» pasa a «Primer crédito pagado» (D3).
   Archivos: app/misiones.js y app/misiones.css NUEVOS; app/pista-niveles.js cambia
   (?v=); app/socio.html. Pruebas: pruebas/misiones.test.js. NO HAY BASE NUEVA: el
   personaje y el último mundo visto se guardan en el teléfono. */
/* 18-nov-2026, v155 — rama pista-completa, ENCIMA de misiones, PUBLICADA EL VIE 20-NOV dentro
   de v155. Estaba prevista para el lun 7-dic. Joan: «sube lo de navidad desde ya y los
   ajustes que tienes subelo» («Todo hoy»). La Navidad (app/temporada.js) ya estaba en main
   desde v154. pista-niveles.js va con ?v=155 (aquí y en socio.html). misiones.js y
   misiones.css salen por primera vez: sin versión.
   LA PISTA COMPLETA. Joan, 18-nov: «quiero que las pistas se vean todas incluso la ultima,
   para que el cliente vea hasta que nivel puede llegar y los beneficios… indica como puedes
   subir de nivel mas rapido… mejora los graficos tambien». Decidido ese día («Sí, lo
   recomendado», P1 a P7).
   · Los nueve mundos a la vista y en color, con lo que abre cada uno (sale del motor: el
     cupo desde, y el techo de CUPO_MAXIMO) y lo que falta para el siguiente. El último ya no
     va velado: «Misterio · Todos los mundos», con su medalla de ocho puntas.
   · El hito del millón, entre el mundo donde se alcanza y el siguiente: el préstamo con
     garantía a cuotas, en pesos (simularPrestamoRespaldado), que solo respalda la garantía
     GANADA. No es un mundo y no invita a pedir.
   · «Cómo subir más rápido»: completar los datos (los sensibles, aparte y sin botón), pagar
     en la fecha (de cada $1.000 de costo, $800 se vuelven garantía) e invitar ($5.000
     cuando el invitado paga, hasta la garantía ganada). Pedir más no sube, y lo dice.
   · Más luz en los dibujos: rayos y motas en UNA capa que se mueve con transform, sin
     filtros; quieta con «menos movimiento» y apagada en el álbum (nueve islas a la vez).
   · DICIEMBRE, solo si llegó app/temporada.js (rama navidad; sin él no sale nada):
     «Diciembre puntual» (los cortes de diciembre pagados en la fecha dejan un árbol en la
     isla desde el 1 de enero, y se queda) y la tarjeta de Navidad para WhatsApp (la isla,
     el nombre de pila y el saludo; ni montos ni nada del crédito). La tarjeta sale en
     temporada, que desde v155 arranca el 20-nov.
   · El préstamo con garantía ya no dice «costo mensual fijo» en Inicio ni en la
     calculadora: lo fijo es la cuota. Queda el texto de motor.js, que va con la próxima
     versión del motor (su ?v= se sube en todas las páginas que lo piden).
   Archivos: app/pista-niveles.js (?v=) y .css, app/misiones.js y .css, app/socio.html.
   Pruebas: pruebas/pista-niveles.test.js y pruebas/misiones.test.js. NO HAY BASE NUEVA. No
   se tocan motor.js ni puente.js. */
/* 20-nov-2026, v155 — LA NAVIDAD SE PRENDE DESDE YA. El mismo día que salió v154, después
   de ver la barra en su celular («Se ve bien»), Joan pidió: «sube lo de navidad desde ya y
   los ajustes que tienes subelo». Escogió «Todo hoy», y que los años siguientes también
   arranque el 20-nov («Desde el 20-nov»).
   · app/temporada.js: navidad() cuenta del 20-nov (PRIMER_DIA_NOVIEMBRE) al 7-ene, todos
     los años, en hora de Colombia. Antes era del 1-dic.
   · Como el guion cambió, va con ?v=155 en las tres páginas que lo piden (app/socio.html,
     play/index.html e index.html) y aquí en ARCHIVOS. Así un teléfono que tenía v154 no se
     queda con el guion de antes y la guirnalda apagada hasta diciembre. La hoja no cambia
     de dirección. Con versión, el guion entra en «¿LLEGÓ LO QUE PEDÍ?»: si no llega, la app
     y play/ piden recargar, como con todo guion con versión. La portada no tiene ese freno.
   · VERSION_APP sigue en 2026-11-20 (la fecha de v154; lo que distingue es el número del
     sello, v155). VERSION_PLAY sube al 2026-11-20.
   · Pruebas: pruebas/temporada.test.js (la fecha, y el guion con versión).
   · Y SALEN LA PISTA COMPLETA Y LAS MISIONES (las dos notas de arriba), que estaban para el
     lun 7-dic. Se salta la prueba en un Android barato del jue 3-dic: la hace Joan en su
     celular apenas salga. pista-niveles.js pasa de ?v=150 a ?v=155 (aquí y en socio.html);
     misiones.js y misiones.css, nuevos, van sin versión. En la mezcla solo chocaron estas
     notas y el bloque de VERSION_APP. La tarjeta de Navidad de la Pista sale en temporada,
     así que también desde el 20-nov; «Diciembre puntual», desde el 1-dic. Invitar sigue
     apagado como misión hasta el abogado.
   NO HAY BASE NUEVA. No se tocan motor.js ni puente.js.
   PARA DESHACER SOLO LA FECHA: se quita el noviembre de navidad() en temporada.js, el guion
   lleva el ?v= nuevo y se sale con el número siguiente. PARA DESHACER LA PISTA COMPLETA Y
   LAS MISIONES: se revierte la mezcla (git revert -m 1), y CACHE, VERSION_SITIO y el ?v= de
   pista-niveles.js suben al número siguiente. */
/* 23-nov-2026, v156 — SALE DESPUÉS DE v155 (main = d74a250). Rama v156-dos-creditos.
   DOS CRÉDITOS ABIERTOS, A Y B, Y LA BIENVENIDA QUE DICE TODAS LAS CUOTAS.
   · La app (app/socio.html). Joan, mirando la app de una clienta desde el CRM: «ella tiene dos
     creditos activos pero desde la app de cliente al inicio le aparece solo para pagar un
     credito, separacelo por credito A Y B». Inicio pintaba el PRIMER crédito sin pagar del
     paquete, y el paquete viaja del más nuevo al más viejo: salía el último que pidió y el otro,
     el que vence primero, no aparecía. Ahora, con dos o más abiertos, hay un renglón por crédito
     arriba (con la suma) y una tarjeta por crédito abajo, cada una con su letra y «el que
     recibiste el…»; la A es el que recibió primero. Cada cifra es la misma que diría la app con
     ese crédito solo: no hay ninguna cuenta de plata nueva. Con un solo crédito, todo igual.
   · El CRM (panel/crm.html). La bienvenida de un crédito a cuotas decía solo la primera cuota.
     Hay una plantilla nueva, «Bienvenida · crédito a cuotas», con un renglón por cuota (valor y
     fecha, leídos del plan guardado: los mismos de «Tus cuotas» en la app). La escoge sola.
   Cambian app/socio.html, panel/crm.html y tres pruebas (dos nuevas). Los dos .html van a la
   red primero y están en ARCHIVOS: por eso sube el CACHE.
   CACHE y VERSION_SITIO suben a v156; VERSION_APP, al 23-nov. NO HAY BASE NUEVA. TG_PUBLICADO=main.
   PARA DESHACER: se revierte el commit; CACHE y VERSION_SITIO, que el revert deja en v155, suben
   a la siguiente libre. El número nunca baja. */
/* 23-nov-2026, v157 — SALE DESPUÉS DE v156 (main = ede7e74). Rama v157-pista-unica.
   LA PISTA ÚNICA: UNA PESTAÑA, EL RECORRIDO POR MUNDO, LA ESTELA AZUL, EL NOMBRE Y EL CARRITO.
   Joan: «quiero que la pestaña de tu garantia, pista y la pestaña de historial se unifiquen en
   una sola pestaña y que se llame pista, que desde la pista se vea el historial que tiene y en
   que pista estaba ese historial… que se vea como una llamita azul por donde paso… que no sea
   una letra si no el nombre de la persona… y que cada vez que entre la persona a la pista se vea
   una animacion de un pequeño carrito pasando por la pista como mostrando el historial y que en
   cada parada sea un pago y pare por un segundo mostrando ese pago con lo que le sumo de garantia».
   · La barra de abajo tiene cuatro pestañas (Inicio, Calculadora, Pista, Chat). «Mi garantía» e
     «Historial» son pestañitas DENTRO de Pista (subPista, en app/socio.html) y por dentro siguen
     siendo las mismas pantallas, con sus reglas de «se actualiza sola». La pestaña ya no nace
     oculta: sin pista-niveles.js abre en Mi garantía.
   · «Tu recorrido»: todos los pagos, agrupados por el mundo donde cayó cada uno, con lo que sumó
     a la garantía y en cuánto quedó. Reemplaza a «Tus pagos en <mundo>» (los últimos cuatro).
   · Lo recorrido es una estela azul (el azul del elixir) con llamitas, y el marcador lleva el
     primer nombre en una placa, no la inicial.
   · El repaso: al ENTRAR a la Pista, un carrito recorre los mundos por los que pasó, para un
     segundo en cada uno de los últimos ocho pagos y dice lo que sumó. Con «Saltar». No corre con
     «menos movimiento», ni encima de la llegada a un mundo, ni cuando la pestaña se repinta por
     dentro. Sin filtros: por cuadro cambian un transform y el trazado de la estela.
   · La Navidad reconoce la Pista por su mundo pintado (#pnHero) y ya no por la pestaña
     encendida: Mi garantía e Historial siguen con su adorno (app/temporada.css).
   Cambian app/pista-niveles.js (a ?v=157 en app/socio.html y en ARCHIVOS), app/pista-niveles.css,
   app/socio.html y app/temporada.css, y sus pruebas (una nueva: pista-unica).
   CACHE y VERSION_SITIO suben a v157. NO HAY BASE NUEVA. TG_PUBLICADO=main.
   PARA DESHACER: se revierte el commit; CACHE, VERSION_SITIO y el ?v= de pista-niveles.js, que el
   revert deja en v156 y en 155, suben al número siguiente. El número nunca baja. */
/* v158 — 24-nov-2026 — LA GENTE DE LA PORTADA, EN FOTO. Joan, el 18-nov: «estas animaciones
   mejoralas, que parezcan personas reales»; escogió fotos hechas con IA y, el 24-nov, la
   opción a color entre doce candidatas puestas al lado de los dibujos.
   · play/gente/varas.webp, eliges.webp y ayuda.webp (NUEVOS, 336 px, sin EXIF ni XMP)
     reemplazan a los tres .svg de Open Peeps, que quedan en la historia de git.
   · Son personas que no existen, hechas en Higgsfield con Nano Banana 2.1. La nota de la
     tarjeta pasa a «Fotos creadas con IA: no son clientes ni testimonios.».
   · La regla del 16-sep («el cliente es cualquiera») se cumple ahora con variedad: tres
     personas distintas en edad, género y tono de piel.
   · .gente-esc gana object-fit:cover. pruebas/gente-en-foto.test.js reemplaza a
     pruebas/gente-ilustrada.test.js.
   Cambian play/index.html, play/estilo.css y la precarga. CACHE y VERSION_SITIO suben a v158.
   NO HAY BASE NUEVA. TG_PUBLICADO=main.
   PARA DESHACER: se revierte el commit (vuelven los .svg); CACHE y VERSION_SITIO suben al
   número siguiente. El número nunca baja. */
/* v159 — 24-nov-2026 — CRUZAR UN REGISTRO CON UNA FICHA QUE JOAN ESCOGE. Joan: «no puedo cruzar
   al cliente… no me da la opcion de cruzar ya que se acaba de registrar».
   El puente solo propone una ficha por cédula, por celular o por dos palabras del nombre. Con
   una ficha vieja de otro número, sin cédula y de nombre corto, 📥 Registrados ofrecía un solo
   botón: abrirle una ficha NUEVA (dos clientes donde hay una persona, y la app sin historial).
   · En esa fila sale además «🔗 Ya es cliente: buscar su ficha»: Joan la busca por nombre,
     celular, cédula o código, y pasa a la mesa de cruce de siempre, que es la que cruza.
   · La lista de parecidos gana «Es otro cliente mío · buscar su ficha».
   Solo cambia panel/crm.html. Pruebas: pruebas/cruce-a-mano.test.js.
   CACHE y VERSION_SITIO suben a v159. NO HAY BASE NUEVA. TG_PUBLICADO=main.
   PARA DESHACER: se revierte el commit; CACHE y VERSION_SITIO suben al número siguiente. El
   número nunca baja. */
/* v160 — 24-nov-2026 — LA SESIÓN DEL CLIENTE NO SE CAE, Y «DIARIO» / «OTRO» EN EL DÍA DE PAGO.
   Joan: «quiero que el cliente siempre este conectado a la app… que la cuenta siempre permanesca
   abierta» y «si el cliente selecciona otro… que seleccione la fecha o las fechas en un
   calendario, tambien deja la opcion semanal o la opcion diaria».
   · app/sesion-socio.js: al renovar la sesión, un 429 («muchos intentos») o un 408 ya no se
     toman por sesión muerta: la app muestra lo último que tenía y reintenta. Y si OTRA pestaña
     ya renovó (el token de renovar se usa una sola vez), se sigue con la sesión que esa pestaña
     dejó guardada en el teléfono en vez de pedir la contraseña. Una clave nueva o «Salir»
     siguen cerrándola. app/socio.html le presta lo guardado (CFG.releer).
   · app/cuenta.js: «Qué día te pagan» gana «Diario» y «Otro» («Semanal» ya estaba). «Otro»
     abre los días del mes en play/ y el valor viaja en el MISMO campo («Otro: 5 y 20»): el
     registro manda 39 de los 40 pares que guarda registrar_abierto, y un campo nuevo sería el
     que se bota callado. «Otro» sin días no pasa.
   · panel/crm.html: «¿Es la misma persona?» dice ARRIBA cuando la cuenta no se junta con un
     toque (se abrió antes del registro, o tiene un recado de contraseña abierto): los dos pasos
     —clave nueva al número de la ficha, y una hora— estaban al final de la ventana y Joan no
     los vio («sigue sin permitir juntar las cuentas»). La regla de la nube no cambia.
   Cambian app/sesion-socio.js (?v=160), app/cuenta.js (?v=160, en las seis páginas que lo
   piden), app/socio.html, play/index.html, play/estilo.css y panel/crm.html. Pruebas nuevas:
   pruebas/sesion-que-no-se-cae.test.js, pruebas/dia-de-pago.test.js y
   pruebas/juntar-dice-los-dos-pasos.test.js.
   CACHE y VERSION_SITIO suben a v160. NO HAY BASE NUEVA. TG_PUBLICADO=main.
   PARA DESHACER: se revierte el commit; CACHE y VERSION_SITIO suben al número siguiente. El
   número nunca baja. */
/* v162 — 23-nov-2026 — EL CRM EN UN CELULAR, SOLO PARA MIRAR (etapa U1 de
   RECETA-PLAN-UN-SOLO-CRM.md). Joan: «quiero poder abrir el crm desde mi celular… tener toda
   la informacion actualizada en mi telefono, no quiero subir nada a la nube de forma manual».
   Lo que abría su iPhone era el Panel en el bolsillo, otra pantalla con su propia copia.
   · panel/crm-remoto.js, NUEVO: en un celular sin cartera, la puerta de crm.html pide correo y
     contraseña de la nube (no el PIN, que es de la gaveta de cada navegador). La cartera llega
     con panel_traer, se arma en la MEMORIA de la página y se va al cerrar: la gaveta del CRM
     (joan_socios_v1) nunca se crea en el celular. Vuelve a traer cada 5 minutos y al volver
     a la página.
   · Solo mira. Tres rejas: una acción cuyo nombre no está en la lista de mirar no corre;
     guardar() se niega y la pantalla vuelve a lo de la nube; y nadie puede escribir la gaveta
     por ningún camino. WhatsApp no se abre desde ahí (no quedaría anotado).
   · No llegan prospectos, bases ni papeleras, ni el PIN del computador. Solicitudes, Chat,
     Registrados, Ventas, Bases y Ajustes abren y dicen que por ahora se miran en el computador.
   · En un computador no cambia nada: la decisión es por el tipo de aparato, nunca por el ancho.
   Cambian panel/crm.html (ocho enganches) y entra panel/crm-remoto.js?v=162 a la precarga.
   Pruebas nuevas: pruebas/crm-remoto.test.js. CACHE y VERSION_SITIO suben a v162.
   24-nov-2026, SEGUNDA PARTE (misma versión, todavía sin publicar): CÓMO SE VE EN EL TELÉFONO.
   Joan: «hay muchas pestañas que no me aparecen desde el celular… modificalo».
   · panel/crm-movil.css, NUEVA: la hoja del teléfono. Llega apagada (<link media="not all">)
     y solo se enciende en un celular o una tableta con el menú de Joan; en un computador,
     nunca, ni con la ventana angosta; en el celular de un gerente o un asesor, tampoco.
     Créditos, Clientes, la cola del Tablero y Cobranzas pasan de tabla ancha a una ficha por
     fila; los cuadros van a pantalla completa; los botones, a 44 px.
   · panel/crm-movil.js, NUEVO: abajo quedan fijas Tablero, Créditos, Clientes y Cobranzas, y
     el quinto puesto es «Más», que abre las otras trece pestañas encima de lo que se está
     viendo. Son los mismos botones de crm.html, movidos: ninguno se copia.
   · Lo que no se puede, no se ve: en un celular que solo mira, crm-remoto.js ESCONDE los
     botones que escriben («＋ Nuevo crédito», «Pago», borrar, WhatsApp, subir fotos) con la
     MISMA regla que ya los frenaba, y deja de solo lectura los campos cuyo cambio no se oye.
     Las seis pestañas que todavía no se miran llevan la marca «PC» en el menú. Cinco frases
     de crm.html que explicaban botones escondidos cambian en ese modo (soloMirar()).
   · Los rótulos de las fichas van por la posición de la columna: pruebas/crm-movil.test.js
     pinta las seis tablas y compara sus <th> con la hoja.
   Entran a la precarga panel/crm-movil.js?v=162 y panel/crm-movil.css?v=162.
   24-nov-2026, TERCERA PARTE (misma versión, sin publicar). Joan: «no quiero tener que
   ingresar con correo… solo quiero que sea ingresar con mi numero de celular y la contraseña…
   quiero que el CRM siempre este abierto en mi celular… que se vea la hora y fecha de registro».
   · La puerta del celular pide CELULAR y contraseña. Es la cuenta de ese celular (la misma de
     la app: CuentaSocio.correoDeTelefono); quién es dueño lo decide el servidor (panel_duenos).
     Un celular que no esté anotado entra a Supabase, panel_traer lo rechaza, y la puerta lo
     dice y cierra esa sesión. «Entrar con correo» queda como salida.
   · SIEMPRE ABIERTO: la marca de la puerta ya no vence a la medianoche. Cierra «Salir», o que
     el servidor diga que la sesión no vale. Si al abrir no hay señal, no pide la contraseña:
     ofrece «Reintentar» y entra sola cuando vuelve.
   · 📥 Registrados y «👁 Ver datos» dicen el día Y LA HORA del registro, en la hora del aparato
     (antes solo el día, y cortado en UTC: después de las 7 p. m. salía el día siguiente).
   PARA QUE JOAN ENTRE CON SU CELULAR falta un paso suyo, una vez, en Supabase: anotar la
   cuenta de su celular en panel_duenos. No es base nueva: es una fila.
   NO HAY BASE NUEVA. TG_PUBLICADO=main.
   PARA DESHACER: se revierte el commit; CACHE y VERSION_SITIO suben al número siguiente. El
   número nunca baja.
   NACIÓ COMO v158: las fotos de la portada salieron primero con ese número (24-nov-2026),
   así que esta entrega pasa a v159.
   Y DE v159 A v162 (24-nov-2026): antes salieron el cruce a mano (v159) y la sesión del cliente
   con el día de pago (v160), y v161 quedó apartado para los extractos. Las tres piezas del
   celular (crm-remoto.js, crm-movil.js y crm-movil.css) van con ?v=162.
   Y TRES COSAS MÁS, del 24-nov por la noche, para que «siempre abierto» sea verdad:
   · LA SESIÓN DEL DUEÑO NO SE CAE POR LA SEÑAL. panel/nube.js (refrescar) borraba la sesión ante
     CUALQUIER fallo al renovarla: la señal que se cae justo después del 401, un 429 o un 5xx
     dejaban el teléfono pidiendo la contraseña. Ahora solo se borra si el servidor dice que no
     (400, 401, 403); lo demás sale con su `sin_red` o su estado y la puerta reintenta sola.
     panel/nube.js pasa a ?v=162 en crm, espejo, subir y traer, y en la precarga.
     Pruebas: pruebas/la-sesion-del-dueno-no-se-cae.test.js.
   · «SOY JOAN» EN UN CELULAR LLEVA AL CRM. panel/index.html mandaba al Panel en el bolsillo a
     todo el que no tuviera la cartera en su navegador: el CRM del celular existía y nadie
     llegaba a él. Ahora, sin cartera, un celular o una tableta van a crm.html (que la trae de
     la nube, para mirar) y la nota ofrece el Panel en el bolsillo para registrar un cobro; un
     computador sin cartera sigue yendo al Panel en el bolsillo. Pruebas: dos-links.test.js.
   · EL CELULAR QUE GUARDA UNA COPIA lo dice y ofrece «Ver lo de hoy». Si alguna vez se trajo la
     cartera a un teléfono (traer.html), su PIN abre esa copia, la de aquel día, y nada lo
     decía. Ahora la puerta lo dice y, con el CRM ya abierto, una franja arriba de todo. «Ver lo
     de hoy» pasa a celular y contraseña y trae la cartera de la nube para mirar; la copia no se
     toca, y la elección se recuerda en ese aparato hasta «Volver a la copia de este celular».
     Cambian panel/crm-remoto.js y UNA línea de panel/crm.html (pintarSalidaDeLaPuerta).
   · «COBRAR», A UN TOQUE. Como ahora el CRM es lo primero que abre el celular, y ahí solo se
     mira, la franja de arriba lleva «Cobrar» y la puerta un enlace: los dos abren el Panel en
     el bolsillo (espejo.html), que es donde se registra un cobro en la calle.
   Nada de esto necesita base nueva. */
/* v163 — 24-nov-2026 — EL CRM EN EL CELULAR, SEGUNDA TANDA: REGISTRADOS, FECHAS Y TRAER.HTML.
   Joan: «tanto para crm de pc como de celular… quiero que se vea la hora y fecha de registro».
   · 📥 REGISTRADOS ABRE EN EL CELULAR. Estaba tapada: todo lo que pinta crm.html ahí se pregunta
     con la clave del computador, que el celular no tiene. panel/crm-remoto.js pinta su propia
     lista con la SESIÓN del dueño (panel_registros, base/20261002_panel_registros.sql, la que ya
     usa el Panel en el bolsillo): quién se registró, el día y la HORA, de dónde, si su cédula no
     cuadra, si ya es cliente y qué pidió. A propósito no trae fotos ni datos completos: la
     pantalla dice que eso se mira en el computador. Nada queda en el disco del teléfono, y
     nunca se pregunta con la clave (clave_ok cuenta los intentos de todos los aparatos).
     «🔎 Revisar a todos» (revision.html, que pide la clave) se esconde en el celular.
   · PLANTILLAS Y EQUIPO DICEN DE QUÉ DÍA SON. Esas dos listas no suben solas desde el
     computador (solo con ☁ Subir): en el celular podían ser de hace meses sin que nada lo
     dijera. Ahora cada pestaña lo dice, con la fecha que trae el paquete. El arreglo de fondo
     (que suban solas) toca el motor de sincronización y va aparte.
   · PANEL/TRAER.HTML YA NO ESCRIBE LA CARTERA EN UN CELULAR. Era el punto de la etapa U1 que
     tenía que salir con el CRM del celular: desde v143 la nube no trae el PIN, así que traer
     la cartera a un teléfono la dejaba guardada ahí, abriendo con el PIN de fábrica. En un
     celular la página lo dice arriba, con dos botones (al CRM y al Panel en el bolsillo), y
     «Traer» queda apagado; mirar y bajar el respaldo siguen sirviendo al que ya tenía una copia.
     En un computador no cambia nada.
   Cambia panel/crm-remoto.js (?v=163 en crm.html y en la precarga). Sin base nueva.
   Pruebas: pruebas/crm-remoto.test.js (tres grupos nuevos) y pruebas/traer-en-un-celular.test.js.
   PARA DESHACER: se revierte el commit; CACHE y VERSION_SITIO suben al número siguiente. El
   número nunca baja. */
/* v164 — 24-nov-2026 — EN EL CELULAR, SOCIOS Y CICLOS YA NO SE DESLIZAN DE LADO.
   Eran las cinco tablas que quedaban anchas en la hoja del teléfono (560 a 637 px dentro de
   364, medido): «Cartera por tramo», «Niveles», «Revisión de la migración» y «Perfiles por
   completar» en Socios, y la de Ciclos. Ahora cada fila es una ficha con sus rótulos, como
   Créditos y Clientes (panel/crm-movil.css, bloque 4b). Los rótulos van por la posición de la
   columna: pruebas/crm-movil.test.js pinta las cinco y compara sus <th> con la hoja.
   Y una frase: en un celular que solo mira, «Revisión de la migración» ya no dice «Te faltan
   N por revisar» (ahí no hay cómo): dice cuántos hay sin revisar y que se hace en el computador.
   Cambia panel/crm-movil.css y una frase de panel/crm.html. La hoja y su pieza (crm-movil.js, que
   no cambia) van siempre con el mismo número: las dos pasan a ?v=164 en crm.html y en la precarga.
   En el computador no cambia nada: la hoja sigue apagada ahí (comprobado píxel a píxel).
   PARA DESHACER: se revierte el commit; CACHE y VERSION_SITIO suben al número siguiente. El
   número nunca baja. */
/* v165 — 24-nov-2026 — EL COMPUTADOR SUBE SOLAS SU CONFIGURACIÓN, SUS PLANTILLAS Y SU EQUIPO.
   Hasta hoy esas tres solo llegaban a la nube cuando Joan tocaba ☁ Subir a mano, y el CRM del
   celular mostraba las de la última vez: plantillas, equipo y tasa podían ser de hace meses.
   · panel/nube-crm.js: `config`, `plantillas` y `equipo` entran a lo que sube solo, con una regla
     distinta a la de todo lo demás: EL COMPUTADOR MANDA (CLAVES_DEL_PC). No se congelan nunca,
     porque un ajuste congelado no es de ningún cliente y deja esperando la publicación del
     equipo y los historiales de TODOS. Al emparejar se toma la revisión de la nube y se sube lo
     de acá encima; si al subir chocan (otro navegador hizo ☁ Subir primero), se anota la revisión
     del servidor y se reintenta a los 1,5 s, a lo más tres veces seguidas. Su único autor es este
     CRM: el Panel en el bolsillo no escribe ajustes y lo del gerente llega por otra puerta.
     El PIN no viaja (armarLote ya le pasaba configQueViaja a `config`); al emparejar, `config` se
     compara también así, sin el PIN. La primera subida le quita a la copia de la nube el PIN
     viejo, si todavía lo tenía de antes de v143.
   · panel/crm-remoto.js: en el celular que mira, en los ajustes manda la nube ENTERA. Al juntar
     ganaba lo que ya había, campo por campo, y nadie desaparecía: alguien que el computador
     retiró seguía «activo» en el celular. Y la nota de fecha de Plantillas y Equipo ya no manda
     a tocar ☁ Subir: dice de cuándo son y que suben solas con el CRM abierto en el computador.
   · panel/espejo.html y la cinta del CRM: tres frases decían que las plantillas no suben solas.
   Cambian panel/nube-crm.js y panel/crm-remoto.js (?v=165 en crm.html y en la precarga).
   Sin base nueva: panel_empujar ya aceptaba cualquier ajuste con su control de revisiones.
   Pruebas: pruebas/el-pc-sube-sus-ajustes.test.js («la prueba del PC» del plan: publicar no se
   frena), con diez roturas a propósito cazadas una por una.
   OJO AL PUBLICAR: el CRM del computador no se recarga solo. Hasta que Joan lo recargue, su
   computador sigue con el motor de antes y las tres no suben.
   PARA DESHACER: se revierte el commit; CACHE y VERSION_SITIO suben al número siguiente. Lo que
   ya subió a la nube se queda (es lo del computador); el número nunca baja. */
/* v166 — 24-nov-2026 — «¿AÚN SIN RESPUESTA?»: DEL CHAT AL WHATSAPP DE SERVICIO AL CLIENTE.
   Joan: «quiero que pongas mi numero de telefono para garantia como numero de contacto de
   servicio al cliente por ahora, en caso de que no le den respuesta desde la aplicacion entonses
   que exista el boton que lo redirija a mi whatsapp».
   El 22-sep había pedido lo contrario («nada de compartir mi numero») y el WhatsApp del negocio
   se quitó del registro. Por eso el número no vuelve a estar a la vista: sale SOLO un botón, y
   SOLO cuando la persona escribió por el chat y nadie de la casa le contestó en 15 minutos.
   · app/sin-respuesta.js, NUEVO (lo piden la app y el registro): la regla. Cuenta desde el PRIMER mensaje
     sin respuesta; lo que cuenta como respuesta es que conteste una PERSONA (una respuesta
     automática no); en el enlace no viaja ningún dato de la persona.
   · app/socio.html: usa el contacto oficial de siempre (NEGOCIO_OFICIAL), que no sale nunca de
     un enlace. play/index.html: el mismo número (WA_SERVICIO; una prueba compara los dos), y no
     sale en PlataChat, que es otra marca.
   · Se vuelve a mirar con el reloj, llegue algo o no: justo cuando nadie contesta, nada repinta.
   Ese WhatsApp es para ATENDER a quien ya escribió: no para ofrecer crédito ni para cobrar.
   app/chat.js NO se toca (lo cargan cinco páginas y se pide sin versión): la regla va en un
   archivo nuevo, app/sin-respuesta.js?v=166, que entra a la precarga. Sin base nueva.
   Pruebas: pruebas/sin-respuesta-whatsapp.test.js.
   PARA DESHACER: se revierte el commit; CACHE y VERSION_SITIO suben al número siguiente. El
   número nunca baja. */
/* v167 — 25-nov-2026 — TRAER EN UN COMPUTADOR: EL PIN DE ESTE APARATO SE ESCOGE ANTES DE TRAER.
   Era el punto que faltaba de la etapa U1 (RECETA-PLAN-UN-SOLO-CRM.md). Desde v143 el PIN no viaja
   por la nube, así que panel/traer.html, en un computador nuevo, dejaba la cartera entera abriendo
   con el PIN de fábrica y solo decía «cámbialo apenas entres».
   · panel/traer.html: cuando el paquete no trae PIN y el aparato no tiene uno suyo, el paso 5
     muestra dos casillas y la página NO escribe hasta que se escoja un PIN (de 4 a 6 números; ni el
     de fábrica ni su continuación, ni un número repetido). Ese es el que queda guardado con la
     cartera. La reja está en el botón y otra vez donde se escribe: si el aparato cambió desde que
     se miró y quedaría con el de fábrica, se niega.
   · Lo que NO cambia: si el paquete trae un PIN de antes de v143, manda ese; si el aparato ya tiene
     cartera y PIN suyo, lo conserva; en un celular la página sigue sin traer.
   · El PIN no se pinta nunca, y las casillas se vacían al terminar.
   Ningún .js cambió: no hay direcciones nuevas. Sin base nueva.
   Pruebas: pruebas/traer-escoge-su-pin.test.js (18); cinco de antes describían «arranca con el de
   fábrica» y ahora dicen la regla nueva, con la razón escrita.
   PARA DESHACER: se revierte el commit; CACHE y VERSION_SITIO suben al número siguiente. El
   número nunca baja. */
/* v168 — 25-nov-2026 — 📥 SOLICITUDES EN EL CELULAR, MIRANDO.
   Joan quiere en el celular «toda la informacion que podria yo encontrar en el crm del
   computador». La pestaña de Solicitudes seguía tapada en el teléfono: la bandeja se lee con la
   clave del computador, que el celular no tiene (y no debe tener).
   · base/20261125_solicitudes_en_el_celular.sql, NUEVO: panel_solicitudes, la bandeja para la
     SESIÓN del dueño. Devuelve solo lo que la tarjeta pinta (quién pidió, cuándo, cuánto, qué se le
     propuso, si ya aceptó); nunca la cuenta del desembolso, lo que declaró, el celular del gerente
     ni la tasa. Corre el reloj de las vencidas antes de contestar, como el computador.
     HAY QUE CORRERLO en el SQL Editor (y Reload schema). Mientras no, la pestaña dice cuál
     archivo falta, y no insiste sola contra una función que no existe.
   · panel/crm-remoto.js: la pestaña se abre con su lista, agrupada por lo que toca hacer (responder,
     desembolsar, esperar al cliente), con el día y la hora de cada una, «Llamar» y el número de las
     que le tocan a Joan en el botón del menú. Solo se MIRA: responder y desembolsar siguen en el
     computador, y la pantalla lo dice. Nada queda guardado en el teléfono.
   Cambia panel/crm-remoto.js (?v=168 en crm.html y en la precarga).
   Pruebas: pruebas/crm-remoto.test.js (dos grupos nuevos) y
   pruebas/solicitudes-en-el-celular-postgres.test.js (la función, llamada en un PostgreSQL de
   verdad con todas las migraciones; sin TG_PG_BIN esa parte se salta).
   PARA DESHACER: se revierte el commit; CACHE y VERSION_SITIO suben al número siguiente. La
   función de la base puede quedarse: sin esta página nadie la llama. El número nunca baja. */
/* v169 — 25-nov-2026 — EL CHAT DEL CELULAR, CON TU SESIÓN.
   El chat del Panel en el bolsillo (clientes y equipo, con su lista, su hilo, sus fotos y su
   número de sin leer) existe desde el 26-oct, pero solo funcionaba en un teléfono con la CLAVE
   del computador guardada. El de Joan entra con su sesión y no la tiene: la pestaña decía «este
   teléfono todavía no tiene la conexión y la clave». Los clientes escribían y nadie contestaba
   (de ahí el botón «¿Aún sin respuesta?» de v166, que es un parche).
   · base/20261125b_el_chat_con_tu_sesion.sql, NUEVO: once gemelas `panel_…` de las funciones
     del chat. Preguntan panel_es_dueno() y llaman a la función DE SIEMPRE con la clave que la
     base ya guarda: no copian ningún cuerpo, y la clave no sale de la base. Borrar una
     conversación entera (chat_olvidar) NO tiene gemela: sigue en el computador.
     HAY QUE CORRERLO en el SQL Editor (y Reload schema). Mientras no, el chat dice cuál falta.
   · panel/chat-de-sesion.js, NUEVO: arma la conexión del chat para quien entró con su sesión;
     el mismo pedido de app/chat.js sale por NubeTuGarantia.rpc, sin la clave en el cuerpo.
     app/chat.js NO se toca.
   · panel/espejo.html: chatCfg() usa la clave si la hay (como siempre) y, si no, la sesión.
     Sin haber entrado lo dice, con el botón «Entrar con mi correo».
   · panel/crm-remoto.js: en el CRM del celular (que solo mira) la pestaña Chat ya no dice «en
     tu computador»: dice que está en el Panel en el bolsillo y lleva allá.
   Entra panel/chat-de-sesion.js?v=169 a la precarga; panel/crm-remoto.js va con ?v=169.
   Pruebas: pruebas/el-chat-con-tu-sesion.test.js y, llamando en un PostgreSQL de verdad,
   pruebas/el-chat-con-tu-sesion-postgres.test.js (sin TG_PG_BIN esa parte se salta).
   PARA DESHACER: se revierte el commit; CACHE y VERSION_SITIO suben al número siguiente. Las
   funciones de la base pueden quedarse: sin esta página nadie las llama. El número nunca baja. */
/* v170 — 25-nov-2026 — TUS EXTRACTOS, TAMBIÉN PARA EL EMPLEADO, Y QUÉ PLATAFORMAS USA.
   (Se armó el 24-nov como v161 y quedó apartado esperando su SQL; mientras tanto salieron
   v162 a v169, así que sale con el número siguiente. Donde abajo decía v161, es v170.)
   Joan, el 24-nov: «si indica que es empleado entonses seria bueno pedir los estractos
   bancarios y que el cliente pueda indicar que plataformas usa como nequi, daviplata,
   nubank, lulo bank u otros… para poder dar con un analisis de riesgo mucho mas acertado y
   que el cliente sepa que es para medir el nivel de riego… todo esto opcional».
   Los extractos se construyeron el 13-nov en la rama v145-extractos, para quien NO era
   empleado, y nunca se publicaron. Salen hoy, traídos enteros sobre la v160, con dos cambios:
   ya no dependen de la ocupación, y el cliente marca qué plataformas usa. Lo demás es lo
   del 13-nov, y su nota de entonces va debajo tal cual (donde dice v145, hoy es v170;
   donde dice «solo si la ocupación no es Empleado», hoy es para todos):
   ---------------------------------------------------------------------------------
   13-nov-2026 — TUS EXTRACTOS (rama v145-extractos; sale con lote-v145, que es quien
   sube CACHE y VERSION_SITIO: esta nota no trae número propio). Joan: «quiero validar
   si el cliente no es empleado que pueda subir los estractos bancarios». Lo que trae:
   · EL PASO «Tus extractos» en play/ (después de «De qué vives» y del fondo de
     pensiones), solo si la ocupación no es «Empleado», opcional y con «Lo hago
     después»: la autorización aparte y sin marcar, los extractos de los últimos 3
     meses de Nequi, Daviplata o el banco en PDF (hasta 3), pantallazos (hasta 5) o
     «📋 Pegar», y nunca la clave. Lo escogido espera en el teléfono y sube con la
     sesión al abrir la cuenta; la cola sobrevive a salir a la app del banco.
   · LA TARJETA «Sube tus extractos» en el Perfil de play/ y en Inicio de
     app/socio.html: el «después» de verdad, para ver lo que subió y quitarlo.
   · EN EL CRM: un bloque en 📥 Registrados, el chip «📄 Subió extractos» en 📨
     Solicitudes y, en la ficha que viene de un registro, los archivos y el resumen
     de Joan (cuánto le entra al mes y si es regular, guardado en la ficha). Solo
     Joan, con su clave. «🗑 Borrar sus extractos» y «🚫 Borrar a alguien que lo
     pidió» se los llevan, con el resumen de toda ficha con ese celular.
   · LA POLÍTICA (sección «extractos», y «no hacemos perfiles» dicho como es) y los
     términos (los extractos tampoco suben la garantía prestada), con la fecha de
     publicación 19-nov-2026, que es también la versión de la autorización
     (app/extractos.js, VERSION_AUTORIZACION). Si el lote sale otro día, se mueven las
     tres juntas: pruebas/los-extractos.test.js lo dice.
   Entran dos .js NUEVOS con ?v=145 (firman al llegar), en la precarga de abajo:
   app/extractos.js (lo piden play/ y app/socio.html, después de historia-laboral.js,
   del que toma lo puro) y panel/extractos-crm.js (lo pide crm.html, después del
   bloque grande). Cambia un .js ya publicado, app/cumplimiento.js (las filas de los
   extractos en lo que se le declararía a Google Play): pasa de ?v=141 a ?v=145 en
   play/ y en la precarga. VERSION_PLAY y VERSION_APP siguen en 2026-11-13 (la fecha
   del cambio). HAY BASE NUEVA, SIN APLICAR: base/20261113c_los_extractos.sql, que va
   después de todo lo de base/; termina en una tabla de 12 filas en true; después,
   Settings → API → Reload schema; para mirarla otro día,
   base/comprobar_20261113c_los_extractos.sql. Sin ella el paso no aparece (play/ le
   pregunta a la base y con un 404 lo quita, y lo dice), la tarjeta tampoco, y el CRM
   dice que falta el archivo: nada se rompe.
   ---------------------------------------------------------------------------------
   CACHE y VERSION_SITIO suben a v170. HAY BASE NUEVA, SIN APLICAR (la corre Joan):
   base/20261113c_los_extractos.sql y, después, base/20261124_plataformas_del_extracto.sql.
   Sin ellas el paso no aparece y nada se rompe. TG_PUBLICADO=main.
   PARA DESHACER: se revierte el commit; CACHE y VERSION_SITIO suben al número siguiente. El
   número nunca baja.
   =================================================================================
   26-nov-2026 — v171: LA CUENTA QUEDA ABIERTA EN ESTE TELÉFONO.
   Joan, con la foto de «Ya tienes una cuenta con este celular, pero esa contraseña no es
   la suya»: «la app les pide contraseña y ya despues no pueden ingresar… quiero que sea
   sencillo ingresar y registrarse como en cualquier otra app y que quede guardado el
   usuario y contraseña en el telefono del cliente para que siempre este abierta… que
   exista algun boton de guardar».
   LA CAUSA no era un daño: play/ guardaba la sesión en sessionStorage a propósito (17-sep,
   por los teléfonos prestados). Al cerrar el navegador la cuenta se cerraba; la persona
   volvía, no recordaba la contraseña, la portada le mostraba primero «Abre tu cuenta»,
   llenaba los nueve pasos otra vez y al final se estrellaba contra esa pantalla. La app
   instalada ya se quedaba abierta desde el 20-ago; la página por donde TODOS entran, no.
   QUÉ CAMBIA, y solo en Tu Garantía (PlataChat ya guarda la suya, platachat/sesion.js):
   · play/ deja la sesión en el teléfono (localStorage, play_cuenta_abierta) y la renueva
     sola: al volver, la cuenta abre sin pedir nada. Con el token vencido y sin señal no
     se cierra; solo un «no» del servidor la da por cerrada, y entonces la portada trae
     «Entrar» PRIMERO, con el celular ya puesto.
   · La casilla «Dejar mi cuenta abierta en este teléfono» (el «botón de guardar»): nace
     marcada, en «Entrar» y en el último paso del registro. Desmarcada, todo queda como
     antes: la respuesta al teléfono prestado del 17-sep.
   · La CONTRASEÑA no se guarda en el sitio: se le ofrece al llavero del teléfono (el
     «¿Guardar contraseña?» de Chrome y Android), y «Entrar» es un formulario de verdad
     para que el del iPhone también la ofrezca.
   · Quien ya entró alguna vez en este teléfono ve «Hola de nuevo» con su celular; el que
     no, tiene «Ya tengo cuenta: entrar» al lado de «Abrir mi cuenta».
   · UNA SOLA CADENA: el token de renovar sirve una vez, y Supabase cierra la cuenta en
     todas partes si le llega uno de dos vueltas atrás. app/socio.html toma la sesión de
     play/ en la misma pestaña: ahora le devuelve lo que renueva y toma lo que play/
     renueva; la pieza mira lo guardado ANTES de renovar. Y el «Salir» de la app y el de
     PlataChat también borran la cuenta que play/ dejó abierta.
   Entra un .js NUEVO con ?v=171 (firma al llegar), en la precarga de abajo:
   app/cuenta-abierta.js (lo pide play/, después de cuenta.js). VERSION_PLAY y VERSION_APP
   pasan a 2026-11-26. NO HAY BASE NUEVA. Lo que esto NO arregla: quien ya olvidó su
   contraseña sigue necesitando el recado («Olvidé mi contraseña» → 🔑 en el CRM) hasta
   que exista el código por SMS.
   CACHE y VERSION_SITIO suben a v171. TG_PUBLICADO=main.
   PARA DESHACER: se revierte el commit; CACHE y VERSION_SITIO suben al número siguiente. El
   número nunca baja.
   =================================================================================
   30-nov-2026 — v172: INVITAR CON CÓDIGO, Y EL PAGO A QUIEN INVITA (EL ANFITRIÓN).
   (Armada el 27-nov; sale el 30-nov, el día en que entró su base.)
   Joan (24 al 27-nov): cada cliente tiene un código para invitar (app/invitar.js); quien
   entra con él arranca con $50.000 de cupo, sumados a lo de sus datos sin pasar de
   $100.000; y a quien invita se le paga en plata, a mano y una sola vez por persona
   ($10.000 desde un primer crédito de $100.000, $5.000 si fue menor), el primer lunes
   hábil del mes siguiente a que su invitado pague completo y a tiempo su primer crédito.
   El abogado dio el visto bueno al texto el 27-nov; legal/privacidad.html y
   legal/terminos.html (punto 12, nuevo) llevan la fecha en que sale, el 30-nov.
   QUÉ CAMBIA:
   · play/: «Vienes de parte de Laura», el cupo del código y DOS casillas aparte y sin
     marcar en el último paso (que quien invitó vea el primer nombre y lo que falta; que
     sepa cuando se pague a tiempo el primer crédito).
   · app/socio.html: el código para invitar en Mi garantía, «Tu gente» y «Lo que ganaste
     invitando».
   · panel/crm.html: la pestaña 🎟 Invitaciones (panel/invitaciones-crm.js), con «Ya le
     pagué»: nada se paga solo.
   Entran dos .js NUEVOS en la precarga de abajo: app/invitar.js y
   panel/invitaciones-crm.js. Suben de ?v=170 a ?v=172 motor, puente, pista-niveles,
   gente y cumplimiento (el mapa de datos y lo que se borra con la cuenta nombran el
   código y sus casillas; PLAY-FICHA.md se regenera). VERSION_PLAY y VERSION_APP pasan a
   2026-11-30.
   HAY BASE NUEVA, y va ANTES de publicar (la corre Joan, en este orden):
   base/20261125c_invitar_con_codigo.sql y, después, base/20261127_anfitrion.sql. Sin
   ellas el código no funciona.
   CACHE y VERSION_SITIO suben a v172. TG_PUBLICADO=main.
   PARA DESHACER: se revierte el commit; CACHE y VERSION_SITIO suben al número siguiente. El
   número nunca baja.
   =================================================================================
   1-dic-2026 — v173: EL INICIO QUE BRILLA, Y PAPÁ NOEL EN LA CABECERA.
   Joan, con la foto del Inicio de una clienta: «quiero que el inicio se vea mas trabajado y
   que resalte el nombre de nuestra cliente», la laca negra que brille, el botón rojo
   Ferrari en 3D con una G de oro, el papel blanco brillante con el nombre de marca de agua
   siempre en movimiento; y en Navidad, Papá Noel mini con su monte, sus cajas, su
   escarcha y, cada 30 s, una caja que estalla en una nube de oro con el nombre. De las dos
   fotos escogió «la a»: Papá Noel camina en la cabecera y no encima del botón de pedir,
   que sigue sin adorno, como lo dejó la Navidad del 18-nov.
   QUÉ CAMBIA, solo en el Inicio de app/socio.html:
   · El nombre en oro con un destello; la laca negra con un barrido de luz; «Calcular y
     pedir» en rojo Ferrari, saliente, con la G de oro (el mismo botón: mismo toque, mismo
     destino); el papel de las tarjetas de crédito con lustre y la marca de agua del
     nombre, muy tenue, que anda sola y se corre con el dedo.
   · Del 20-nov al 7-ene (html.tg-navidad), Papá Noel en la cabecera, que crece 58 px
     mientras él está. Nada de eso se toca ni se lee en voz alta, y el único texto es
     «¡Feliz Navidad,» con el nombre. Con «menos movimiento» en el teléfono, todo quieto.
   Entran dos archivos NUEVOS sin ?v= (si no llegan, Inicio se ve como antes), en la
   precarga de abajo: app/inicio-brillo.css y app/inicio-vivo.js. VERSION_APP pasa a
   2026-12-01. NO HAY BASE NUEVA.
   LO QUE ENCONTRÓ LA REVISIÓN ANTES DE PUBLICAR (1-dic), ya arreglado y con su prueba:
   · Lo de Papá Noel se llamaba pn-*, y pn- es de la Pista: .pn-velo de esta hoja (que
     carga después) le quitaba el fondo y el toque de cerrar al velo de la hoja de un
     mundo, todo el año. Ahora todo es noel-*, y una prueba compara cada clase,
     @keyframes y variable con las demás hojas que carga socio.html.
   · Sin color-mix() (iPhone con iOS anterior a 16.2, Chrome anterior a 111) el botón
     se quedaba sin fondo. La hoja entera va dentro de @supports (color-mix) y deja un
     testigo (--ib-listo); sin testigo, el guion no monta nada e Inicio se ve como antes.
   · Al abrir la app, irA('inicio') corre antes de mostrar la cuenta: la cabecera mide 0
     y Papá Noel se armaba para un ancho negativo. Ahora espera al cuadro en que se ve.
   · Comunidad, Reglas y «Cambiar mi contraseña» cambian Inicio sin pasar por irA: un
     MutationObserver sobre #cuerpo lo saca, y con él se callan los oyentes de la marca
     de agua (antes seguían prendidos fuera de Inicio).
   · La caja grande no sale en mitad de un salto; nada de lo que vuela se traga un
     toque; el destello de la G descansa fuera de la G cuando no anda.
   CACHE y VERSION_SITIO suben a v173. TG_PUBLICADO=main.
   PARA DESHACER: se revierte el commit; CACHE y VERSION_SITIO suben al número siguiente. El
   número nunca baja.
   =================================================================================
   2-dic-2026 — v174: EL CHAT DICE DÓNDE SÍ HAY CHAT, Y EL LABORATORIO DEL CHAT EN EL CRM.
   Joan (20-nov): «el chat de tu garantía no funciona». Lo que vio fue app/socio.html en
   «👁 Ver la app como la ve él»: ahí el chat se apaga a propósito (escribir saldría a
   nombre del cliente), y la lámina decía «estás viendo tus datos guardados» y ofrecía
   «Escribir por WhatsApp» a su número. Y pidió, para ver lo que falta arreglar, «dos
   pantallas de celular y dos cuentas para probar el chat».
   QUÉ CAMBIA:
   · app/socio.html, SOLO la lámina del chat cuando no se puede usar (chatNoDisponible):
     en «Ver como», «le contestas en el CRM, en 💬 Chat»; sin sesión, «Entrar con mi
     celular», que suelta el enlace y lo guardado en el teléfono, como «Salir»
     (entrarSinElEnlace: el enlace no dice de quién es, y recargar o dejar la sesión
     guardada metía a una persona en la cuenta de otra en un teléfono compartido,
     también por la actualización automática); si chat.js no llegó, reabrir.
     Ninguna manda a WhatsApp. El botón de la
     v166 (WhatsApp cuando nadie contesta en 15 minutos) no cambia: vive en el chat que
     sí se puede usar.
   · panel/crm.html: «🧪 Probar el chat» en 💬 Chat. Dos celulares: un cliente de prueba
     (celular 399…, que no es de nadie) dentro de la app de verdad, con su sesión aparte
     (lab:cliente:), y espejo.html, que ahí contesta con la clave y NO ve la sesión de la
     nube del Panel (si la viera, bajaría la nube entera al cajón donde el CRM guarda la
     cartera). Los enlaces y el location.href de la app de prueba se atajan (en burbuja,
     después de la app, y con la Navigation API) para que no se salga del laboratorio.
     Y la marca PRUEBA en los hilos 399… de la lista.
   Entra un archivo NUEVO sin ?v= (si no llega, el botón lo dice y la lista sale sin la
   marca), en la precarga de abajo: panel/laboratorio-chat.js. VERSION_APP pasa a
   2026-12-02. NO HAY BASE NUEVA: borrar lo de prueba usa borrar_cuenta_de_pruebas
   (base/20260922e), que ya estaba. Esa función borra también el chat y las solicitudes
   de la CÉDULA del registro del celular: antes de llamarla, el laboratorio revisa con qué
   cédula se registró el cliente de prueba y, si la encuentra en la cartera de ese
   computador, en otro registro o en una conversación, o no lo puede asegurar, no borra.
   Las solicitudes de esa cédula no las alcanza a mirar, y lo dice. Tampoco el chat que
   quede colgando de una ficha que Joan le haya hecho al 399 en su cartera: lo dice en la
   nota, en la pregunta y al final, con el nombre con que esa conversación sale en 💬 Chat.
   CACHE y VERSION_SITIO suben a v174. TG_PUBLICADO=main.
   PARA DESHACER: se revierte el commit; CACHE y VERSION_SITIO suben al número siguiente. El
   número nunca baja.
   =================================================================================
   2-dic-2026 — v175: «SALIR» NO SE DESHACE, «🧪 BORRAR Y REPETIR» MIRA LA CÉDULA, Y
   COBRANZAS SIN «QUIÉN NO, Y POR QUÉ».
   Joan: «publícalo ya» (2-dic), con las tres cosas probadas.
   QUÉ CAMBIA:
   · app/socio.html y app/sesion-socio.js (8527312): lo que contesta tarde (la cuenta, el
     registro, el chat, invitar, la contraseña) ya no vuelve a meter la sesión después de
     «Salir». TURNO_SESION sube al salir, y cada respuesta mira el turno antes de guardar.
     Y si la sesión que otra pestaña guardó es de OTRA persona, conSesion ya no la adopta:
     compara el celular, como mismaPersona de play/.
   · panel/crm.html y panel/laboratorio-chat.js (3fa8299): «🧪 Borrar y repetir» de
     Registrados revisa con qué cédula se registró ese celular antes de borrar en la nube
     (borrar_cuenta_de_pruebas se lleva también el chat y las solicitudes de esa cédula).
     Si la cédula es de alguien de la cartera, de otro registro o de una conversación, o
     no lo puede asegurar, no borra y dice por qué.
   · panel/crm.html y panel/crm-movil.css (9d6fd55): Cobranzas sin «🚫 Quién no, y por
     qué». Joan: «me parece muy innecesario». De noche y los domingos la pestaña ya no
     muestra a nadie en mora (fuera del horario de la Ley 2300 todos caían en esa tabla);
     el pago de esa gente se registra desde Créditos o Clientes. «🚫 Fuera hoy» sigue
     contando, sin mandar a buscar abajo.
   Pasan a ?v=175, con firma al llegar: app/sesion-socio.js y panel/laboratorio-chat.js.
   NO HAY BASE NUEVA. VERSION_APP sigue en 2026-12-02.
   CACHE y VERSION_SITIO suben a v175. TG_PUBLICADO=main.
   PARA DESHACER: se revierte el commit; CACHE y VERSION_SITIO suben al número siguiente. El
   número nunca baja.
   =================================================================================
   5-dic-2026 — v176: LA RESPUESTA LLEGA SOLA, Y «📲 AVISARLE POR WHATSAPP».
   Joan: «cada vez que le doy confirmar la contrapropuesta al cliente, el cliente tiene que
   actualizar la plataforma para poder ver mi confirmación». Escogió el paso 1 con el boceto
   delante (5-dic); los avisos al celular con la app cerrada se deciden el lun 21-dic.
   QUÉ CAMBIA:
   · app/respuesta-sola.js (NUEVO): el reloj. Mientras el cliente espera la propuesta (pidió
     y no hay propuesta) con su tarjeta a la vista, vuelve a preguntar mi_solicitud cada
     20 s, y una vez al volver a la app. Escondida no pregunta; dos a la vez, tampoco.
   · app/propuesta-en-la-app.js (mirarSiCambio) y app/socio.html: la cuenta sin juntar e
     Inicio. Si cambió, se repinta la tarjeta con «✨ Nueva: acaba de llegar». Un corte de
     señal no cambia «lo estamos revisando» por un error, y la espera dice «te aparece aquí
     sola» solo si el reloj llegó.
   · play/index.html: lo mismo en Crédito (pintarMiSolicitud sale de cargarMiSolicitud).
     Mientras sigue esperando no se repinta nada: la calculadora puede estar en movimiento.
   · panel/crm.html: «✓ Propuesta enviada» dice «si tiene la app abierta, le aparece sola en
     unos segundos; si no, la ve al abrirla», y ofrece «📲 Avisarle por WhatsApp» con el
     mensaje escrito sin cifras, al celular de la sesión que pidió; a quien pidió desde la
     página, con el enlace de la puerta (play/). Lo manda Joan.
   Pasan a ?v=176, con firma al llegar: app/propuesta-en-la-app.js y app/respuesta-sola.js.
   NO HAY BASE NUEVA: mi_solicitud ya estaba. VERSION_APP y VERSION_PLAY: 2026-12-05.
   CACHE y VERSION_SITIO suben a v176. TG_PUBLICADO=main.
   PARA DESHACER: se revierte el commit; CACHE y VERSION_SITIO suben al número siguiente. El
   número nunca baja.
   =================================================================================
   5-dic-2026 — v177: «💵 QUIÉN TE DEBE» EN COBRANZAS, AUNQUE HOY NO SE LE PUEDA ESCRIBIR.
   Joan, sábado 7 p. m., con la pestaña vacía: «quita la ley 2300 del crm para poder ver
   quien me debe». La ley NO se quitó: prohíbe escribir fuera de horario, no mirar. Desde la
   v175 (se quitó «🚫 Quién no, y por qué») fuera de horario la pestaña no mostraba a nadie
   en mora, y el aviso decía «Puedes mirar la lista».
   QUÉ CAMBIA (solo panel/crm.html):
   · Si hoy nadie puede recibir mensaje, «Quién puede recibir mensaje hoy» pasa a «💵 Quién
     te debe»: nombre, celular, cuánto, desde cuándo, y su historia, anotar y pago. Sin
     casillas ni botón de enviar: el envío sigue bloqueado como siempre.
   · El aviso amarillo dice HASTA CUÁNDO («hasta el lun 7-dic a las 7:00 a. m.»), con la misma
     regla que bloquea: domingos y festivos cuentan.
   · Si alguien sí puede recibir, la tarjeta queda como en la v175.
   · La fila de quien tiene acuerdo dice cuándo paga: leía `a.fecha`, que no existe (la
     fecha del pacto vive en pactadaPara), y por eso solo decía «hay un pacto».
   NO HAY BASE NUEVA. Ningún .js cambia de ?v=. VERSION_APP y VERSION_PLAY siguen.
   CACHE y VERSION_SITIO suben a v177. TG_PUBLICADO=main.
   PARA DESHACER: se revierte el commit; CACHE y VERSION_SITIO suben al número siguiente. El
   número nunca baja.
   =================================================================================
   7-dic-2026 — v178: LO QUE ABRE EL NIVEL (EL PRECIO DE PLATA Y DOS CRÉDITOS DESDE BRONCE).
   (Armada el 1-dic como v173. Ese número lo tomó el Inicio que brilla, y del 2 al 5-dic
   salieron v174 a v177: este lote se juntó encima de la v173 y, el 7-dic, de la v177.
   Sale con el visto bueno del abogado a los términos, que Joan confirmó el lun 7-dic. Si
   sale otro día, se mueven sus fechas: RECETA-PLATA-BRONCE.md, «Mover fechas», fuera del
   repositorio.)
   Joan (1-dic, «Sí, lo recomendado»): desde Plata y al día, el costo de un crédito nuevo
   baja de 20 a 15 por cada 100 ($45.000 en vez de $60.000 por cada $300.000); hasta
   Aluminio, un crédito a la vez, y desde Bronce hasta dos, el segundo al día. El tope
   rige una semana después (FECHA_TOPE_CREDITOS, 14-dic) con un aviso en Inicio desde el
   día en que sale. El nivel no baja. PlataChat no cambia.
   QUÉ CAMBIA:
   · app/motor.js: TASA_PLATA, tasaDelNivel, creditosALaVez y puedePedirOtro; la
     calculadora, lo que deja y la escalera cobran con la tasa que se les pasa.
     TASA_CREDITO NO se toca: los créditos viejos sin tasa_aplicada caen a ella.
   · app/socio.html: la calculadora y «Revisa antes de pedir» dicen «precio Plata»;
     todas las entradas a pedir respetan el tope (con el tope lleno, Inicio dice por qué
     en lugar de «Puedes pedir hasta» y del botón rojo); el aviso en Inicio.
   · app/pista-niveles.js: la hoja dice lo que abre cada mundo, leído del motor.
   · panel/crm.html: el alta, la bandeja y la propuesta arrancan en el precio de su
     nivel, y el «¿Lo registro?» pregunta antes de pasar el tope. Pregunta, no frena.
   · legal/terminos.html (puntos 3, 4, 7 y 11) e index.html.
   Suben de ?v=172 a ?v=178 motor y pista-niveles: de la v173 a la v177 nadie los tocó.
   VERSION_APP pasa a 2026-12-07.
   NO HAY BASE NUEVA.
   CACHE y VERSION_SITIO suben a v178 (si otro lote sale antes, al número que siga, y el
   ?v= con ellos). TG_PUBLICADO=main.
   PARA DESHACER: se revierte el commit; CACHE y VERSION_SITIO suben al número siguiente. El
   número nunca baja.
   =================================================================================
   15-dic-2026 — v179: «✉️ SMS» AL LADO DE CADA CLIENTE EN COBRANZAS, Y LO QUE EL CLIENTE
   DEJÓ EN BLANCO (esto, más abajo).
   Joan: «agrega un botón al lado de cada cliente en cobranzas para poder enviar mensajes
   de texto». La conexión con su plataforma de SMS ya estaba (v. base/20260918_infobip.sql,
   instalada desde el 16-sep): el CRM solo la usaba para mandar en tanda.
   QUÉ CAMBIA (panel/crm.html y un archivo NUEVO, panel/sms-a-uno.js):
   · El botón sale en las tres tablas de Cobranzas. El texto llega escrito, se puede
     cambiar, se ve cuántos SMS se pagan y cómo le va a llegar.
   · Pasa por la misma compuerta de la lista (hora, una vez al día y una por semana,
     SALIR, acuerdo, celular). Donde no se puede, sale con candado y dice por qué y desde
     cuándo. A quien está al día se le puede recordar su fecha.
   · Dice la verdad: la nube contesta «ok» apenas encola, así que se le pregunta hasta que
     la plataforma conteste. Si lo rechaza, se dice por qué y no se anota; si no contesta,
     se anota para que no le llegue dos veces. El envío en tanda sigue como estaba.
   · «🕘 Su historia» muestra lo que decía cada SMS de estos.
   LO QUE EL CLIENTE DEJÓ EN BLANCO (panel/crm.html y otro archivo NUEVO,
   panel/lo-que-falta.js). Joan: «quiero que al yo ver la información del cliente me
   muestres lo que le falta por diligenciar».
   · Su ficha y «👁 Ver datos» de 📥 Registrados pintan TODAS las preguntas del registro,
     con «sin llenar» o «en blanco · opcional» donde no hay respuesta (antes ese renglón no
     salía), y arriba dicen cuántos datos y fotos faltan y cuáles.
   · La ficha muestra lo que declaró y nunca se pintaba: a qué se dedica, sus gastos, qué
     día le pagan, su segunda referencia. Lo que está en su registro y no en la ficha se
     dice, y no cuenta como que falta.
   · Quien entró con un código de invitación ya tiene su «👁 Ver datos».
   · La lista de preguntas es la del formulario (CAMPOS, app/cuenta.js): una nueva sale sola.
   Además van tres pruebas que venían rojas; de lo publicado solo cambia un comentario de
   legal/terminos.html.
   NO HAY BASE NUEVA. En el celular el CRM sigue solo mirando: el botón no sale.
   VERSION_APP y VERSION_PLAY siguen. CACHE y VERSION_SITIO suben a v179 (si otro lote sale
   antes, al número que siga). TG_PUBLICADO=main.
   PARA DESHACER: se revierte el commit; CACHE y VERSION_SITIO suben al número siguiente. El
   número nunca baja.
   =================================================================================
   16-dic-2026 — v180: TUMIPAY, DE LOS DOS LADOS.
   Joan: «conecta el CRM con TumiPay para no tener que hacer las dispersiones manualmente
   con copiar y pegar… los payin que se reflejen en TumiPay también se puedan reflejar en el
   CRM… desde la app del cliente aparezca un botón de pago y que puedan pagar directamente
   desde ahí».
   QUÉ CAMBIA:
   · La app (app/socio.html y dos archivos NUEVOS, app/pagar.js y app/pagar.css): «Pagar
     ahora» debajo de lo que debe. Se cobra lo mismo que dice Inicio, y «Recibimos tu pago»
     sale solo cuando el servidor lo confirmó.
   · El CRM (panel/crm.html y otro archivo NUEVO, panel/pagos-tumipay-crm.js): la pestaña
     💳 TumiPay. Lo que pagan se anota con el mismo código de «Registrar cobro»; lo que no
     cuadra espera la decisión de Joan. La plata de un crédito recién hecho se envía desde
     ahí, uno por uno y con su PIN.
   · panel/nube.js y panel/crm-remoto.js pasan a ?v=180 (los datos del envío viajan con el
     crédito; en el celular la pestaña dice que es del computador).
   HAY BASE NUEVA: base/20261216_tumipay.sql, y una función del servidor,
   supabase/functions/tumipay. Publicar esto sin ellas no cambia nada para nadie: sin la
   base no hay botón en la app, y la pestaña del CRM dice qué falta. Y con ellas el botón
   nace apagado: lo enciende Joan, primero para un cliente de prueba.
   VERSION_APP y VERSION_PLAY siguen. CACHE y VERSION_SITIO suben a v180 (si otro lote sale
   antes, al número que siga, y el ?v= con ellos). TG_PUBLICADO=main.
   PARA DESHACER: se revierte el commit; CACHE y VERSION_SITIO suben al número siguiente. El
   número nunca baja. Para esconder el botón sin publicar: CRM → 💳 TumiPay → Nadie.
   =================================================================================
   18-dic-2026 — v181: COBRANZAS MUESTRA A TODOS LOS QUE DEBEN.
   Joan, el 17-dic: «algo se rompió porque no me aparecen clientes que me deben plata […]
   quiero tener una visual de todos».
   No se había roto nada ni se perdió un dato: era la pantalla como quedó el 2-dic (v175),
   cuando se quitó «🚫 Quién no, y por qué». Desde ese día, a quien ya se le había escrito
   esta semana (o tenía un acuerdo, o pidió SALIR, o no tenía celular) no se le pintaba en
   ninguna parte mientras hubiera una sola persona a quien sí se le pudiera escribir: solo
   se le contaba en un cuadro. Con el «✉️ SMS» de cada fila (v179) se nota en el acto: se le
   escribe a uno, y ese uno desaparece siete días con su deuda.
   QUÉ CAMBIA (solo panel/crm.html):
   · La tarjeta de arriba es UNA lista, «💵 Quién te debe»: con casilla quien hoy puede
     recibir mensaje y debajo, con 🔒 y su motivo, quien hoy no. Los del candado no tienen
     casilla: ni «Marcar todos», ni el envío, ni el CSV se los llevan. La Ley 2300 no se
     tocó: prohíbe escribir fuera de los topes, no mirar.
   · El candado dice hasta cuándo, con fecha: «Ayer, por mensaje de texto. Se le puede
     volver a escribir el mié 23-dic a las 7:00 a. m.». De noche también dice lo que es de
     cada persona, y no solo la hora.
   · Los cuadros cuentan a todos: «💵 Te deben» ya no baja al escribirle a alguien.
   · «Vence» se lee igual en todas las filas: la fecha y, si ya pasó, los días de mora.
   NO HAY BASE NUEVA ni archivos nuevos. En el celular, que solo mira, también salen todos.
   VERSION_APP y VERSION_PLAY siguen. CACHE y VERSION_SITIO suben a v181 (si otro lote sale
   antes, al número que siga). TG_PUBLICADO=main.
   PARA DESHACER: se revierte el commit; CACHE y VERSION_SITIO suben al número siguiente. El
   número nunca baja.
   =================================================================================
   18-dic-2026 — v182: EL CRM DE JOAN YA NO FRENA EL ENVÍO; INFORMA.
   La v181 mostró a todos los que deben, y a quien «hoy no podía recibir mensaje» lo dejó con
   un candado. Joan, al verlo, pidió que el CRM no decidiera por él: que le muestre todo y él
   decida a quién, cuándo y cuántas veces escribe.
   QUÉ CAMBIA (panel/crm.html, panel/espejo.html, panel/tanda.js, panel/sms-a-uno.js):
   · Cobranzas: ya no hay candados. Tiene casilla todo el que tenga un celular válido, a
     cualquier hora y cualquier día, y «✉️ Enviar texto», «📞 Enviar voz», el CSV y el
     «✉️ SMS» de cada fila ya no se apagan por la hora ni por haberle escrito antes.
   · Lo que el CRM hace ahora es INFORMAR: a quien ya se le escribió HOY la casilla le nace sin
     marcar, con una nota («Hoy ya le mandaste un mensaje de texto»), para no pagar dos veces
     el mismo SMS por un clic de más. Se marca y sale, y la pregunta de antes de pagar dice a
     cuántos de los marcados ya se contactó hoy.
   · Sin casilla quedan solo tres casos que el envío en tanda no sabe atender, cada uno con su
     porqué: 🤝 acuerdo de pago vigente (por «✉️ SMS» sí se le recuerda lo pactado), 🔕 marcado
     «respondió SALIR» en su ficha, y 📵 sin celular válido.
   · «📝 Anotar»: un contacto queda en su historia; ya no saca a nadie de la lista siete días.
   · El chat, la ventana de WhatsApp y el Panel del bolsillo ya no miran la hora.
   LO QUE NO SE TOCÓ: los frenos del EQUIPO (el modo asesor y sus funciones de la base), la
   publicidad (sigue apagada: habeas data), los textos de los mensajes, y que el CRM no
   contacta referencias.
   panel/tanda.js, panel/sms-a-uno.js y app/cobranza-envio.js (este último, solo su cabecera)
   cambian después de publicados: estrenan la firma de llegada y pasan a ?v=182 en crm.html, en
   espejo.html y en la precarga.
   HAY BASE NUEVA: base/20261218_envio_sin_horario.sql. La nube tenía el mismo horario en
   public.enviar_mensajes; hasta que ese archivo se corra, un SMS o un mensaje de voz mandado
   fuera de ese horario no sale, y el CRM lo dice con ese motivo. No toca las funciones del
   equipo.
   VERSION_APP y VERSION_PLAY siguen. CACHE y VERSION_SITIO suben a v182 (si otro lote sale
   antes, al número que siga, y el ?v= con ellos). TG_PUBLICADO=main.
   PARA DESHACER: se revierte el commit; CACHE y VERSION_SITIO suben al número siguiente. El
   número nunca baja. La base no hace falta deshacerla para volver al CRM de antes: ese CRM
   frena antes de llamar a la nube.
   =================================================================================
   19-dic-2026 — v183: «✓ DESEMBOLSAR SIN ESPERAR», Y EL BUSCADOR NOMBRA A QUIEN NO TIENE FICHA.
   Joan tenía una propuesta suya en «📨 Esperando que acepten» y no encontró cómo
   desembolsarla; buscó a la clienta en Clientes y tampoco salió.
   QUÉ CAMBIA (solo panel/crm.html):
   · En 📨 Solicitudes, en «Lo que pidió» de la ficha y en «Antes de registrarlo a mano», la
     propuesta de UN SOLO PAGO que espera respuesta trae «✓ Desembolsar sin esperar». Registra
     lo que se le propuso (capital, costo y fecha), con el techo legal del recargo de hoy —el
     que la propuesta le muestra al cliente—, y cierra la solicitud en la nube como el
     desembolso de siempre: su app deja de ofrecérsela.
   · No frena, informa: la pregunta de antes del sí dice que no quedó constancia de que el
     cliente leyó y aceptó, lo que la app le estimó frente a lo propuesto, si falta su cédula
     y que no eligió a qué cuenta. El crédito queda marcado (`sinAceptar`) y su detalle lo
     dice; su recargo se lee «techo legal de tu propuesta», no «aceptado».
   · Lo que NO cambia: sin propuesta no se presta; la aceptada va por «✓ Desembolsar», con su
     constancia; las de cuotas, las de garantía, las vencidas y las de una cuenta sin juntar
     siguen por su paso de siempre. En modo #equipo el botón no existe.
   · Los dos buscadores (la barra y la pestaña Clientes) nombran también a quien pidió o se
     registró y sigue sin ficha, entre los que ese computador ya trajo de la nube, con el
     camino a su solicitud o a su registro; y Clientes dice dónde están los demás.
   · De paso: el aviso vacío de Clientes tenía comillas tipográficas en `class` y salía sin
     estilo.
   LO QUE NO SE TOCÓ: la app del cliente, los términos y la política (legal/), la nube. No
   hay base nueva: usa marcar_solicitud, la de siempre.
   VERSION_APP y VERSION_PLAY siguen. CACHE y VERSION_SITIO suben a v183 (si otro lote sale
   antes, al número que siga). TG_PUBLICADO=main.
   PARA DESHACER: se revierte el commit; CACHE y VERSION_SITIO suben al número siguiente. El
   número nunca baja. Los créditos ya registrados con la marca se quedan como están: el CRM
   de antes no la lee y cobra el recargo con el mismo techo.
   =================================================================================
   21-dic-2026 — v184: LA PRÓRROGA DE UNA CUOTA.
   Una clienta con un crédito a cuotas entregó plata «para una prórroga» y el cobro del CRM
   no tenía dónde anotarla: decía «No se prorroga: se cobra cuota por cuota». Los términos
   (punto 5) sí la prometen, hasta dos por crédito.
   QUÉ CAMBIA:
   · app/puente.js — prorrogaDeCuota. Cobra el costo de la quincena que se cierra y la mora
     causada (la de esa cuota y la de cualquier otra vencida), descontando lo que la cuota
     ya tuviera abonado. El capital no se cobra: la cuota conserva su número, pasa a la
     quincena que sigue (o a la fecha que se escriba) y vuelve a costar su porcentaje sobre
     lo que el crédito deba cuando esa quincena empieza; las que siguen se corren los mismos
     días sin cambiar de valor. Menos del precio es un descuento, con su motivo; más, baja
     el capital de la cuota. El tope es el de los términos (prorrogasPermitidas: dos).
     La quincena cerrada se guarda aparte (planPagos.prorrogas, con forma de cuota pagada y
     número negativo): la historia, el tablero, la garantía y la mora la leen con filasPlan,
     y la lista de cuotas no crece.
   · app/motor.js — construirPlanACuotas acepta las filas de una prórroga (no cuentan para
     el máximo de cuotas ni piden capital).
   · panel/nube.js — al juntar dos aparatos, el abono que una prórroga cerró no se suma con
     los de la quincena nueva, y el descuento de una prórroga viaja con su plan.
   · panel/crm.html — en el cobro de un crédito a cuotas, «↻ Prórroga de la cuota N ($X) ·
     ajustable». Su hoja dice el precio, la garantía, hasta qué día pasa (se puede cambiar, y
     si la fecha propuesta ya pasó lo avisa) y cómo queda el plan. La ficha, el calendario,
     el tablero y el WhatsApp de la prórroga la muestran. Los textos que decían «un crédito
     a cuotas no se prorroga» se cambiaron.
   · panel/espejo.html — el celular no la registra (dice que se anota en el computador), pero
     la muestra debajo de su cuota, la cuenta en su tablero y cobra la cuota en su fecha
     nueva.
   · app/socio.html — DOS TEXTOS QUE VE EL CLIENTE. La tarjeta «No se prorroga, pero se puede
     abonar» y la frase del recordatorio decían lo contrario de los términos; ahora repiten
     el punto 5 (el costo de ese periodo, el recargo si venía con atraso, el capital pasa a
     otra fecha, hasta dos por crédito, el valor en pesos antes). Y «Tus cuotas» dice
     «prorrogada: era el … y pasó al …». Ningún porcentaje.
   LO QUE NO SE TOCÓ: legal/ (los términos ya lo decían); el pago acordado y el plan de
   pagos, que siguen sin prórroga; las condiciones de una propuesta a cuotas
   (app/calculadora-solicitud.js), que ofrecen mover la fecha de una cuota antes de que
   venza o un acuerdo sobre el recargo, y no nombran la prórroga. No hay base nueva.
   Suben a ?v=184 motor, puente y nube, en todas las páginas que los piden y en la precarga.
   VERSION_APP y VERSION_PLAY siguen. CACHE y VERSION_SITIO suben a v184 (si otro lote sale
   antes, al número que siga, y el ?v= con ellos). TG_PUBLICADO=main.
   PARA DESHACER: se revierte el commit; CACHE y VERSION_SITIO suben al número siguiente. El
   número nunca baja. OJO: un crédito con una prórroga de cuota ya registrada guarda
   planPagos.prorrogas, y el código de antes no lo lee: mostraría la cuota con su fecha
   nueva, pero no contaría lo cobrado en la prórroga. Antes de deshacer, mirar si hay
   alguno.
   =================================================================================
   21-dic-2026 — v185: LA PORTADA NUEVA, Y LO QUE EXPLICABA EN CUATRO PESTAÑAS.
   Joan, de la portada: en el computador «lo abre como para celular y queda vertical»,
   «tiene mucha información escrita», y la quiere «más visual y profesional», con «la
   información básica del problema que resuelve» y lo demás «en otras pestañas».
   QUÉ CAMBIA:
   · index.html — la portada es una primera pantalla (el mensaje, dos botones y la moneda
     de la G, que pasa de hierro a oro en un video de 8,5 s sin sonido), tres cifras, tres
     capítulos de una línea con su dibujo y un cierre. El lienzo pasa de 960 a 1160px y
     reparte en dos y tres columnas. La cabecera gana las pestañas (en el celular, el botón
     de las tres rayas) y conserva «Entrar».
   · como-funciona.html, cuanto-cuesta.html, preguntas.html, instalar.html — NUEVAS. Lo que
     la portada explicaba se mudó a ellas PALABRA POR PALABRA: los tres pasos, la escalera
     y para quién es; la calculadora y lo que cuesta; la guía para instalarla. «Preguntas»
     es nueva, pero cada respuesta es una frase que ya dice otra página.
   · Los enlaces de antes (#pedir, #escalera, #instalar) saltan a su pestaña.
   · herramientas/sitio-comun.js — NUEVA. La hoja, la cabecera y el pie son los mismos en
     las cinco páginas y van escritos en cada una; se cambian en la portada y esto los
     copia. pruebas/el-sitio-en-pestanas.test.js falla si una se queda atrás.
   · medios/ — NUEVA: la moneda (moneda.webp, la foto; moneda-720.mp4 y moneda-540.mp4, el
     video del computador y el del celular). El video no se pide con ahorro de datos, en
     2G ni con «menos movimiento»: ahí queda la foto, que es la misma moneda.
   · pruebas/sitio-publico.js — NUEVA: la lista de las cinco. Las pruebas que cuidaban «la
     portada» cuidan ahora la página donde vive cada cosa, y lo que no se puede decir lo
     buscan en las cinco (una portada corta ya casi no dice nada: leerla sola sería dejar
     de vigilar justo lo que se mudó).
   · AQUÍ: las cuatro pestañas y la foto de la moneda entran a la precarga, y los .mp4 van
     de largo (ver el fetch, abajo).
   LO QUE NO SE TOCÓ: ningún .js ni .css de app/ o de panel/ (la calculadora, el motor, la
   guía de instalar y la Navidad son los de siempre, con su ?v= de siempre), la app del
   cliente, el CRM, legal/ y la nube. De lo que se mudó no cambió ninguna palabra, y un
   título de sección sigue siendo un título de sección, del mismo tamaño.
   LO QUE LA PORTADA PROMETE: «Si pides antes de las 6 p. m., te respondemos el mismo día».
   La hora de corte la puso Joan ese mismo día, antes de publicar: sin ella, a quien pide de
   noche no se le cumple. Vale todos los días, festivos incluidos. Si un día no se va a
   cumplir, o la hora cambia, se cambia ANTES, no después, en los tres sitios donde está (el
   titular y el capítulo 1 de la portada, y «Preguntas»).
   VERSION_APP y VERSION_PLAY siguen. CACHE y VERSION_SITIO suben a v185 (si otro lote sale
   antes, al número que siga). TG_PUBLICADO=main.
   PARA DESHACER: se revierte el commit; CACHE y VERSION_SITIO suben al número siguiente. El
   número nunca baja. OJO: las cuatro pestañas dejarían de existir, y un enlace guardado a
   una de ellas daría el «no encontrado» de GitHub.
   =================================================================================
   21-dic-2026 — v186: «CÓMO FUNCIONA» E «INSTALAR LA APP», EN LO MÍNIMO.
   Joan, al ver las dos pestañas el mismo día en que salieron: «quita toda esa información,
   quiero que la gente lea lo mínimo».
   QUÉ CAMBIA:
   · como-funciona.html — de 597 palabras a 138: el título, tres pasos (los cinco datos que
     se piden; la propuesta con el costo en pesos, que se acepta solo si sirve; cada crédito
     pagado en fecha sube el cupo) y la tabla de cinco créditos con la frase que dice de qué
     caso es. Salieron la explicación de la tabla, el párrafo de los niveles y «Para quién
     es». El titular quedó en «Tres pasos.».
   · instalar.html — de 291 palabras a 54 a la vista: el ícono, «Instálala y ábrela como
     cualquier app», de dónde se instala y el botón que lleva a la app. Los pasos de Android
     y de iPhone siguen, palabra por palabra, PLEGADOS (<details>, sin JavaScript). Salieron
     la frase de los plazos y la de la Play Store, la de los permisos y la de cómo se entra.
   NO SE ESCRIBIÓ TEXTO NUEVO para el cliente: cada frase que queda ya estaba, entera. Lo
   que salió de «Cómo funciona» lo sigue contestando «Preguntas», que no cambió, y diez de
   sus frases viven ahora solo ahí (pruebas/el-sitio-en-pestanas.test.js las nombra una por
   una). Lo que salió de «Instalar la app» lo sigue diciendo, al instalar, la tarjeta de
   app/instalar.js, que no se tocó. La regla de los niveles ya no está en el sitio: se la
   dice la app a quien ya es cliente.
   LO QUE NO SE TOCÓ: la portada, «Cuánto cuesta», «Preguntas», la hoja y la cabecera
   comunes, ningún .js ni .css, la app del cliente, el CRM, legal/ y la nube.
   VERSION_APP y VERSION_PLAY siguen. CACHE y VERSION_SITIO suben a v186 (si otro lote sale
   antes, al número que siga). TG_PUBLICADO=main.
   PARA DESHACER: se revierte el commit; CACHE y VERSION_SITIO suben al número siguiente. El
   número nunca baja.
   =================================================================================
   22-dic-2026 — v187: LA CLAVE NUEVA, DESDE LA FICHA.
   Joan, porque un cliente le escribió que olvidó la contraseña: «qué podemos hacer para que
   ellos puedan recuperar contraseña».
   QUÉ CAMBIA, SOLO EN EL CRM:
   · En la ficha, junto a «📲 Cómo entrar», «🔑 Darle una clave nueva». Antes el botón solo
     salía en el recado, y quien le escribe a Joan por WhatsApp no deja recado. La nube dice
     con qué celular entra (vinculos_listar) y la clave va al WhatsApp de la ficha.
   · En Socios, los recados van por PERSONA. Con un renglón por recado, quien dejó dos tenía
     dos botones, y la segunda clave le anulaba la que acababa de recibir. Al darle la clave
     se marcan todos los suyos.
   · En el Tablero, «🔑 3 personas no pueden entrar a la app», con cuánto lleva la que más. No
     se apaga por mirarlo: se va cuando se atiende. El «(n)» de Socios cuenta personas.
   LO QUE NO SE TOCÓ: la app del cliente (PlataPlay, PlataChat y app/socio.html), ningún .js ni
   .css, legal/ y la nube: usa las funciones de base/20261007_una_puerta.sql, que ya están. En
   el CRM del celular el botón no sale: ahí solo se mira.
   VERSION_APP y VERSION_PLAY siguen. CACHE y VERSION_SITIO suben a v187 (si otro lote sale
   antes, al número que siga). TG_PUBLICADO=main.
   PARA DESHACER: se revierte el commit; CACHE y VERSION_SITIO suben al número siguiente. El
   número nunca baja.
   =================================================================================
   22-dic-2026 — v188: LA CONTRASEÑA OLVIDADA, CON UN CÓDIGO POR MENSAJE DE TEXTO.
   El mismo pedido de la v187; de las dos salidas, Joan escogió las dos («Botón y código
   SMS»). La primera la da él desde la ficha. Esta la da la app sola.
   QUÉ CAMBIA:
   · «Olvidé mi contraseña», en app/socio.html, play/ y PlataChat: celular, código,
     contraseña nueva, y queda adentro. Tres pantallas, las mismas en las tres apps
     (app/clave-por-sms.js, NUEVO). El recado sigue, un botón más adentro.
   · En el CRM, durante una semana: la solicitud, la ficha y el desembolso dicen que esa
     persona cambió la contraseña con un código. Ese código también le sirve a quien le haya
     robado la línea, y ya adentro puede pedir plata a su nombre. Y si un código no salió, el
     Tablero dice a quién y por qué.
   · La política de datos y los términos dicen qué se anota, quién recibe el celular para
     mandar el mensaje y cuándo se borra.
   ANTES DE PUBLICARLA: correr base/20261223_clave_por_sms.sql en Supabase. Sin él, la app
   contesta «Ahora mismo no podemos mandar códigos» y ofrece el recado de siempre: nadie se
   queda sin salida, pero el código no le sirve a nadie.
   LO QUE NO SE TOCÓ: ningún .js que ya existiera, ningún .css, y ninguna función de la nube.
   VERSION_APP (las dos) y VERSION_PLAY pasan a 2026-12-22. CACHE y VERSION_SITIO suben a v188
   (si otro lote sale antes, al número que siga). TG_PUBLICADO=main.
   PARA DESHACER: se revierte el commit; CACHE y VERSION_SITIO suben al número siguiente. El
   número nunca baja. La base se puede quedar como está: sin la pantalla, nadie la llama.
   =================================================================================
   22-dic-2026 — v189: 💎 CARTERA PAINITA, LOS CLIENTES DE LA OTRA APP DE JOAN.
   Para que Joan los atienda y les cobre desde este mismo CRM, sin abrir dos paneles.
   QUÉ CAMBIA, SOLO EN EL CRM DE JOAN:
   · panel/cartera-painita.js — NUEVA: la pestaña 💎 Cartera Painita. Quién debe allá, la ficha
     de cada persona con todos sus datos y sus fotos, llamar y anotar la llamada. En el
     computador trae además la cartera (un archivo que antes de guardarse dice qué cambia) y
     las fotos. Nunca en el CRM del equipo.
   · base/20261222_cartera_painita.sql y supabase/functions/painita-foto — NUEVAS: tablas aparte
     y cerradas, un depósito de fotos privado y la pieza que las entrega de a una. VAN APARTE,
     con el sí de Joan. Mientras falten, esa pestaña dice qué falta y el CRM sigue igual.
   · panel/crm-remoto.js pasa a ?v=189: en el celular, que solo mira, esa pestaña se mira y se
     anota. Lo anotado va directo a la nube con la sesión de Joan; a la cartera no la toca.
   LO QUE NO SE TOCÓ: la cartera, los cupos, la garantía y los niveles (lo de Painita no cuenta
   en nada de eso), la app del cliente, el motor y el puente, legal/ y las tablas que ya había.
   VERSION_APP y VERSION_PLAY siguen. CACHE y VERSION_SITIO suben a v189 (si otro lote sale
   antes, al número que siga). TG_PUBLICADO=main.
   PARA DESHACER: se revierte el commit; CACHE y VERSION_SITIO suben al número siguiente. El
   número nunca baja.
   =================================================================================
   24-dic-2026 — v190: LAS MISMAS REJAS EN TODAS LAS PÁGINAS.
   QUÉ CAMBIA:
   · Cada página lleva su política de seguridad: de dónde puede cargar, con quién puede hablar
     y que no se abra adentro de otra página. La escribe herramientas/rejas.js (NUEVA). Si se
     cambia un guion de los que van dentro de una página, se vuelve a correr.
   · Las fotos entran por una sola puerta, fotoSegura(), en todas las pantallas: lo que no es
     una foto no se pinta, y se dice.
   · Para pedir un dato, el CRM usa un cuadro propio (panel/cuadro-propio.js, NUEVO). El
     certificado de pagos se ve en la misma página.
   · Los avisos dicen qué pasó y qué se puede hacer, sin nombres de archivos ni códigos.
   · «Dejar mi cuenta abierta en este teléfono» sale también al entrar en app/socio.html y en
     PlataChat. «Salir» y un registro que se quedó a medias dejan el teléfono limpio.
   · El PIN del CRM lo escoge Joan (panel/pin-propio.js, NUEVO).
   · El registro pide la ubicación normal del teléfono, no la de alta precisión.
   · base/20261224_una_fila_una_persona.sql y base/20261224b_la_sesion_del_equipo_vence.sql, y
     supabase/functions/tumipay: VAN APARTE, con el sí de Joan, y conviene que vayan antes. Las
     páginas de hoy funcionan con ellas y sin ellas.
   LO QUE NO SE TOCÓ: las reglas de la plata (app/motor.js), app/chat.js, ningún .css y los
   textos de legal/.
   VERSION_APP (las dos) y VERSION_PLAY pasan a 2026-12-24. CACHE y VERSION_SITIO suben a v190
   (si otro lote sale antes, al número que siga). TG_PUBLICADO=main.
   PARA DESHACER: se revierte el commit; CACHE y VERSION_SITIO suben al número siguiente. El
   número nunca baja.

   ---------------------------------------------------------------------------
   v191 — 24-dic-2026 — PAGAR DESDE LA APP, CON UN ENLACE
   Joan: «el cliente aún no puede pagar desde la app, quiero que tengan un botón de pago».
   QUÉ CAMBIA:
   · En la app del cliente, debajo de lo que debe, sale «Pagar ahora» si Joan le puso su
     enlace de TumiPay, o «Pedir el enlace para pagar» si no (app/enlace-de-pago.js, NUEVO).
     Si se venció, o si ya no debe lo mismo, el enlace no se muestra.
   · En el CRM, 💳 TumiPay abre con «🔗 Enlaces de pago»: quién debe, quién lo pidió y quién
     dice que ya pagó (panel/enlaces-pago-crm.js, NUEVO). El mismo botón está en la ficha de
     cada crédito y debajo de la conversación donde lo piden.
   · app/puente.js: el paquete de cada cliente lleva su enlace (`enlace_pago`) y si puede
     pedirlo (`negocio.pide_enlace`). Por eso los paquetes suben todos una vez.
   · panel/nube.js: entre dos aparatos manda el último enlace que se puso; no pregunta.
   LO QUE NO HACE: nada de esto habla con TumiPay ni anota un pago. Joan lo ve allá y lo
   registra como siempre. app/pagar.js, el botón que cobra solo, no se tocó: donde salga, el
   del enlace se calla. Sin SQL.
   LO QUE NO SE TOCÓ: app/motor.js, app/chat.js y los textos de legal/.
   CACHE y VERSION_SITIO suben a v191 (si otro lote sale antes, al número que siga).
   PARA DESHACER: se revierte el commit y suben al número siguiente.

   ---------------------------------------------------------------------------
   v192 — 25-dic-2026 — A PAINITA SE LLEGA DESDE DONDE SE BUSCA A LA GENTE
   La pestaña 💎 Cartera Painita funcionaba y el resto del CRM no la nombraba: 📇 Bases,
   👥 Clientes y el buscador del menú decían que no había nadie. Solo en el CRM de Joan:
   · 📇 Bases dice arriba que los clientes de Painita tienen su pestaña, con el botón que la abre.
   · El buscador del menú y el de Clientes ofrecen buscar en Painita lo que ya se escribió. No
     le preguntan nada a la nube por escribir: pregunta la pestaña, al abrirse.
   · En el celular el botón también corre, y donde dice que las Bases se miran en el
     computador dice además que los clientes de Painita sí se ven ahí.
   LO QUE NO SE TOCÓ: la cartera, la de Painita, la base (sin SQL), el CRM del equipo, la app
   del cliente, app/motor.js, app/puente.js, app/chat.js y los textos de legal/.
   Cambian panel/cartera-painita.js y panel/crm-remoto.js: pasan a ?v=192. CACHE y VERSION_SITIO
   suben a v192 (si otro lote sale antes, al número que siga).
   PARA DESHACER: se revierte el commit y suben al número siguiente.

   ---------------------------------------------------------------------------
   v194 — 25-dic-2026 — DOS VIDEOS QUE EXPLICAN
   Joan: «quiero que Tu Garantía tenga videos explicativos de cómo funciona y para qué sirve […]
   y explicar que es inclusión financiera fácil y rápido cuando lo necesites».
   QUÉ CAMBIA, SOLO EN LA PÁGINA PÚBLICA:
   · La portada tiene, debajo de la primera pantalla, el video «¿Para qué sirve?» (47 segundos);
     «Cómo funciona» tiene, al lado de su título, el de los tres pasos (51 segundos). Se ven al
     tocarlos: antes de eso solo baja su foto. Los pone a andar app/videos.js (NUEVO). Cada uno
     trae «Mandarlo por WhatsApp».
   · Los videos son medios/para-que-sirve-*.mp4 y medios/como-funciona-*.mp4: el parado para el
     celular y el acostado para el computador. No van en la precarga ni pasan por aquí («LOS
     VIDEOS VAN DE LARGO», abajo). Los arma herramientas/videos/armar.js con las cifras del motor.
   · Tienen letras, voz y música. La voz está hecha en un computador (herramientas/videos/voz.py),
     no es de ninguna persona, y dice lo mismo que las letras: se entienden también en silencio.
   · como-funciona.html puede cargar videos de este mismo sitio (herramientas/rejas.js).
   · Lo que dicen lo cuida pruebas/los-videos-dicen-lo-que-la-pagina.test.js: cada frase tiene que
     estar en una página publicada, y si cambia una regla del motor avisa que quedaron viejos.
   LO QUE NO SE TOCÓ: la app del cliente, el registro, el CRM, la base (sin SQL), app/motor.js,
   app/puente.js, app/chat.js y los textos de legal/.
   CACHE y VERSION_SITIO suben a v194: el v193 lo tiene apartado otro lote (si otro sale antes, al
   número que siga).
   PARA DESHACER: se revierte el commit y suben al número siguiente.

   ---------------------------------------------------------------------------
   v195 — 25-dic-2026 — EL TERCER VIDEO: QUÉ ES UN CRÉDITO DESVARE
   Joan: «crea después uno donde se explica que son créditos desvare y que se pagan en los días de
   quincena o en las fechas cuando se paga mensual».
   QUÉ CAMBIA, SOLO EN LA PÁGINA PÚBLICA:
   · «Cuánto cuesta» tiene, después de la calculadora y antes del aviso ámbar, el video «¿Qué es un
     crédito desvare?» (49 segundos), igual que los otros dos: se ve al tocarlo, con letras, voz y
     música, parado para el celular y acostado para el computador, y con su «Mandarlo por
     WhatsApp». «Cómo funciona» lleva a él con un renglón debajo de su video.
   · cuanto-cuesta.html carga app/videos.js y puede cargar videos de este mismo sitio
     (herramientas/rejas.js). app/videos.js no cambió.
   · La página vuelve a decir «quincena», con una sola frase, al lado de ese video. Es CUÁNDO se paga
     (el día que a la persona le pagan), no una modalidad, un plazo ni un precio. El porqué está en
     pruebas/sitio-publico.js (DESVARE).
   · Los dos videos de la v194 no se rehicieron: sus archivos son los mismos. Ahora cada video
     responde por lo suyo, y uno nuevo no obliga a volver a armar los demás.
   · Una prueba de Cobranzas mezclaba el día que ella fija con el día de verdad y se dañaba sola al
     cambiar la fecha. La página estaba bien: cambió la prueba.
   LO QUE NO SE TOCÓ: la app del cliente, el registro, el CRM, la base (sin SQL), app/motor.js,
   app/puente.js, app/chat.js y los textos de legal/.
   CACHE y VERSION_SITIO suben a v195 (si otro lote sale antes, al número que siga).
   PARA DESHACER: se revierte el commit y suben al número siguiente.

   ---------------------------------------------------------------------------
   v196 — 26-dic-2026 — LA PISTA, EN 3D
   Joan: «sigue puliendo pista, los graficos y que se vean mas interactivos como un juego».
   Vio el boceto y dijo «Sí, en 3D».
   QUÉ CAMBIA, solo en la app del cliente:
   · La pestaña Pista abre con la isla en 3D: se gira con el dedo, se tocan sus cosas y con el
     pedal se corre la pista. Quien corre llega hasta donde llega su garantía y ahí frena:
     jugar no suma nada. En azul corre el pago que viene, con la cifra que ya dice Inicio.
   · app/pista-3d.js (NUEVO) es la puerta, y lo único que baja con la página. Al abrir la Pista
     mira si el teléfono puede y trae el resto: app/pista-3d-motor.js, -mundos.js,
     -personajes.js, -juego.js y pista-3d.css (NUEVOS).
   · EL DIBUJO DE ANTES SIGUE AHÍ, debajo: es lo que ve quien no tiene tarjeta gráfica, a quien
     le va a saltos y a quien no le bajó un archivo.
   · app/pista-niveles.js le abre y le cierra la puerta, y app/misiones.js le presta la frase de
     lo que sigue: pasan a ?v=196.
   CUANDO CAMBIE UNO DE LOS CINCO .js: sube VERSION en los cinco (si no son la misma, no se arma
   nada y queda el dibujo) y el que cambió pasa a ?v=<CACHE>, en pista-3d.js y aquí abajo.
   LO QUE NO SE TOCÓ: app/motor.js, app/puente.js, app/chat.js, la base (sin SQL), el CRM, el
   registro y los textos de legal/.
   VERSION_APP pasa a 2026-12-26. CACHE y VERSION_SITIO suben a v196: el v195 (el tercer
   video) salió esa misma mañana, y el v193 lo tiene apartado otro lote (sale con el número que
   siga). El número nunca baja.
   PARA DESHACER: se revierte el commit y suben al número siguiente.

   ---------------------------------------------------------------------------
   v197 — 26-dic-2026 — SE QUITA LA NAVIDAD
   Joan: «ya puedes quitar lo de navidad».
   QUÉ CAMBIA, en el sitio, el registro y la app del cliente:
   · app/temporada.js: la temporada va del 20-nov al 25-dic (ULTIMO_DIA_DICIEMBRE), todos los
     años. Llegaba al 7-ene. Con eso se van solos la guirnalda, el gorro, el pino, el acebo,
     las perillas de bola, «¡Feliz Navidad!», Papá Noel y la tarjeta de Navidad de la Pista:
     todo cuelga de esa fecha. Vuelve sola el 20 de noviembre.
   · El guion cambió: pasa a ?v=197 en las siete páginas y en la lista de abajo.
   LO QUE NO SE VA: «Diciembre puntual» (app/misiones.js) sigue hasta el 7-ene, con su propia
   fecha. A quien paga a tiempo sus cortes de diciembre se le dijo que el 1 de enero le sale un
   árbol en su isla: eso se cumple. Lo cuida pruebas/misiones.test.js.
   LO QUE NO SE TOCÓ: app/motor.js, app/puente.js, app/chat.js, app/misiones.js,
   app/inicio-vivo.js, la base (sin SQL), el CRM (solo su número) y los textos de legal/.
   CACHE y VERSION_SITIO suben a v197.
   PARA DESHACER: se cambia la fecha en temporada.js y todo sube al número siguiente.

   ---------------------------------------------------------------------------
   v198 — 26-dic-2026 — LA PÁGINA PÚBLICA, CON FOTOS EN VEZ DE DIBUJOS
   Joan: «sigue mejorando el diseño de la página».
   QUÉ CAMBIA, solo en las cinco páginas del sitio:
   · LA PORTADA. Los tres dibujos planos de los capítulos son ahora fotos del mismo estudio
     negro de la moneda: el celular, la cédula de oro sobre los papeles y la escalera de los
     siete niveles. Y EL CELULAR SE TOCA: los cuatro montos y los seis plazos son los atajos de
     la calculadora, y lo escogido queda guardado con su misma llave (tg_pedido_calc), así que
     «Cuánto cuesta» y el registro lo encuentran puesto. Carga app/calculadora-solicitud.js, que
     no cambió; si no llega, cada cifra sigue siendo un enlace.
   · «CÓMO FUNCIONA». Los tres pasos van unidos por una línea, y la escalera es una gráfica de
     cinco columnas; la tabla sigue entera, plegada debajo.
   · «CUÁNTO CUESTA». El aviso «Antes de pedir, haz la cuenta» sube al lado de la calculadora:
     estaba al final, después del video.
   · «PREGUNTAS» e «INSTALAR LA APP» pasan al mismo fondo; la segunda, con el celular al lado.
   · Se van los rótulos en mayúsculas, los números de los capítulos y las flechas de adorno.
   LAS FOTOS: medios/celular, celular-app, cedula, escalera y columnas (.webp, 108 KB las cinco).
   Se piden al llegar a ellas y NO van en la precarga: quien solo usa la app no las paga. Las
   hace herramientas/piezas/hornear.js; los altos de las columnas son cuentas del motor, y
   pruebas/las-fotos-dicen-lo-del-motor.test.js avisa si una foto se queda vieja.
   LO QUE NO SE TOCÓ: ni un .js del sitio (ningún ?v= sube), los textos legales, los videos, la
   base (sin SQL), el CRM, el registro ni la app del cliente (solo su número).
   CACHE y VERSION_SITIO suben a v198.
   PARA DESHACER: se revierte el commit y suben al número siguiente.

   ---------------------------------------------------------------------------
   v199 — 30-dic-2026 — EL BOTÓN DICE «PAGAR CRÉDITO», PARA TODOS
   Joan: «quiero que les aparezca un botón de pagar crédito […] no quiero que diga pedir
   enlace, quiero que diga pagar».
   QUÉ CAMBIA:
   · En la app del cliente, debajo de lo que debe, sale siempre el mismo botón: «Pagar
     crédito» («Pagar la cuota 2» si es a cuotas; con dos créditos, dice cuál). Antes, al que
     no tenía su enlace de TumiPay le salía «Pedir el enlace para pagar». La palabra «enlace»
     ya no la lee el cliente (app/enlace-de-pago.js).
   · Con su enlace puesto, el botón abre la pantalla de pagar, como antes. Sin él, la misma
     pantalla le avisa a Joan una vez, dice que toca esperar y cambia sola cuando él lo pone. A
     los 15 minutos sin respuesta sale el WhatsApp de servicio al cliente (app/sin-respuesta.js,
     que no cambió). NO SE DISIMULA: mientras no haya enlace no hay nada que se pueda abrir.
   · Sale también con una cuenta que subió un CRM de antes del 24-dic. Si Joan apaga el
     interruptor, solo lo ve quien ya tiene su enlace.
   · Con dos créditos, lo que se avisa de uno no se le pega al otro si el mensaje va en camino.
   · En el CRM (panel/enlaces-pago-crm.js): ya nadie «pide su enlace», quiere pagar y está
     esperando. Entiende los mensajes de la app de antes y los de ahora. UN CRM ABIERTO DESDE
     ANTES DE ESTO no reconoce los de ahora: hay que darle «Recargar».
   · El botón que cobra solo (app/pagar.js, apagado) se llamará igual el día que se encienda.
   LO QUE NO SE TOCÓ: app/motor.js, app/puente.js, app/chat.js, ninguna cuenta de plata, la base
   (sin SQL), la página pública, el registro ni los textos de legal/.
   CACHE y VERSION_SITIO suben a v199, y los cuatro .js que cambiaron pasan a ?v=199.
   PARA DESHACER: se revierte el commit y suben al número siguiente.

   ---------------------------------------------------------------------------
   v200 — 30-dic-2026 — LA COBRANZA SABE A QUIÉN LE ESCRIBE
   Joan pidió un sistema de cobranza que escoja el mensaje según el día de mora y lo que ha
   hecho cada cliente, que lleve los compromisos de pago y que mida qué funciona, sin dañar lo
   que ya había.
   QUÉ CAMBIA (panel/crm.html y tres archivos NUEVOS):
   · panel/cobranza-biblioteca.js: los mensajes, por etapa, situación, canal y perfil. Solo texto.
   · panel/cobranza-cerebro.js: qué ha hecho cada cliente, qué mensaje le va y qué funcionó.
     Solo cuentas: sin pantalla, sin nube y sin reloj.
   · panel/cobranza-asistente.js: las pantallas. «🧠 Qué le digo» al lado de cada cliente en
     Cobranzas; «📚 Mensajes» y «📊 Cuáles funcionan» arriba; y la tarjeta «🤝 Quedaron en pagar».
   · UN COMPROMISO YA NO SE PIERDE EN UNA NOTA: guarda valor, día y hora, ese día sale en el
     Tablero, y «cumplió» se saca de los pagos. Los de antes se leen de su frase.
   · Quien quedó en pagar y está a tiempo nace SIN marcar en la tanda, con el porqué a la vista.
     Es una casilla, no un candado: se marca y sale.
   · En el celular del asesor, «Escribirle a…» propone el mensaje con la cifra de esa persona, y
     «prometió pagar» pide valor, día y hora.
   · panel/espejo.html: en la historia sale el nombre del mensaje y no su clave.
   DÓNDE GUARDA: en los dos libros de gestiones de siempre, que solo suman, y en
   config.cobranzaTextos y config.cobranzaCostos. Sin SQL.
   LO QUE NO SE TOCÓ: las plantillas de siempre, el envío en tanda, el SMS uno a uno, los frenos
   del equipo, app/motor.js, app/puente.js, ninguna cuenta de plata, la app del cliente, la
   página pública ni los textos de legal/.
   SI UNO DE LOS TRES ARCHIVOS NO LLEGA, el CRM es el de la v199: sus botones no salen.
   CACHE y VERSION_SITIO suben a v200. Los tres nuevos van sin ?v=: es su primera vez. Los
   cuatro .js de la v199 («Pagar crédito») suben con ella a ?v=200.
   PARA DESHACER: se revierte el commit y suben al número siguiente. Lo que se haya anotado
   queda en la historia, y se lee igual.

   ---------------------------------------------------------------------------
   v201 — 30-dic-2026 — LOS VIDEOS, TAMBIÉN EN LA APP Y EN EL REGISTRO
   «¿Para qué sirve?» y «Cómo funciona» salieron en la página pública (v194 y v195). Quien
   llega por el enlace del registro no pasa por ella, y quien ya tiene la app no vuelve: no los
   veían nunca.
   QUÉ CAMBIA:
   · app/videos-app.js y app/videos-app.css, NUEVOS: las miniaturas y el cuadro donde se ven, a
     pantalla completa y dentro de la app. Los echa a andar app/videos.js, que no cambió, y son
     los mismos archivos de medios/. Se cierra con «Cerrar», con la flecha de atrás del celular
     y con Esc, y la persona queda donde estaba. Debajo, «Mandarlo por WhatsApp»: desde la app,
     con el código del cliente que lo tenga.
   · DÓNDE. En el registro: la portada, debajo de la calculadora, y un renglón en el primer
     paso. En la app: Entrar, Inicio, «Cómo funciona esto» y la espera de la respuesta. Con la
     marca de PlataChat, no.
   · Nadie gasta datos sin tocarlos: se baja la foto, y el video cuando se toca. No van en la
     precarga.
   · Las dos páginas dejan pasar videos de aquí (media-src 'self' en su política).
   · play/estilo.css: en la calculadora del crédito con garantía no se veían los carriles de los
     deslizadores ni la segunda fecha (blanco sobre blanco). Y tres tildes que faltaban.
   · panel/crm.html: al entrar también pregunta quién escribió. Quién tocó «Pagar crédito» se
     sabía a los 45 segundos; ahora, apenas se abre. Y si el chat no contesta, el número de
     📨 Solicitudes y el de los recados siguen siendo los suyos.
   LO QUE NO SE TOCÓ: los videos, app/videos.js, app/motor.js, app/puente.js, app/chat.js,
   ninguna cuenta de plata, la base (sin SQL), la página pública ni los textos de legal/.
   SI UNO DE LOS DOS NO LLEGA, no hay miniaturas y todo lo demás sigue igual.
   CACHE y VERSION_SITIO suben a v201. Los dos nuevos van sin ?v=: es su primera vez. Ningún otro
   .js cambió.
   PARA DESHACER: se revierte el commit y suben al número siguiente. */
const CACHE = 'tugarantia-v201';
const BASE = new URL('./', self.location).pathname;

const ARCHIVOS = [
  /* 23-oct-2026 — lo que lleva ?v=139 se guarda con ESA dirección, la misma
     que piden las páginas (ver la nota de arriba, «LA PÁGINA NUEVA YA NO CORRE
     CON UN .JS VIEJO»): caches.match busca la dirección exacta, así que sin el
     ?v= aquí, sin señal la página no lo encontraría. */
  '',                                   // la raíz, o sea la web pública
  'index.html',
  /* 21-dic-2026 — las cuatro pestañas del sitio (ver la nota de v185). Van aquí para que
     sin señal un toque en una pestaña abra ESA pestaña: una página que no está guardada
     cae a la portada (ver el fetch), y la portada bajo la dirección de «Cómo funciona»
     se lee como un enlace roto. Y la foto de la moneda, que es lo que la portada muestra
     cuando el video no llega. Los dos .mp4 NO van: ver «LOS VIDEOS VAN DE LARGO», abajo. */
  'como-funciona.html',
  'cuanto-cuesta.html',
  'preguntas.html',
  'instalar.html',
  'medios/moneda.webp',
  'portada-2.png',   // 23-oct-2026 — la tarjeta nueva (index.html, og:image); el nombre cambia en los dos lados a la vez
  'legal/privacidad.html',
  'legal/terminos.html',
  'app/socio.html',
  'app/motor.js?v=184',   // 21-dic-2026 — ?v=184: el plan a cuotas acepta las filas de una prórroga (ver la nota de v184)
  'app/puente.js?v=191',   // 21-dic-2026 — ?v=184: la prórroga de una cuota (ver la nota de v184)
  /* El chat: lo comparten la app del socio, el CRM y el espejo, igual que el
     motor y el puente. Es la razón de que este service worker viva en la raíz. */
  'app/chat.js',
  'app/sin-respuesta.js?v=190',   // 24-nov-2026 — «¿Aún sin respuesta?»: del chat al WhatsApp de servicio al cliente
  /* 26-oct-2026 — chat-1: los relojes del chat (el hilo abierto, la bandeja
     escondida) y cómo juntar mensajes por id. Lo carga crm.html con
     <script src>; el espejo y la app del socio lo usan con el mismo
     contrato. NUEVO: sin versión en la dirección, no hay copia vieja con la
     que mezclarse. El CACHE lo sube quien integra el lote del 30-oct. */
  'app/chat-vivo.js',
  /* 7-oct-2026 — la puerta unica de la app del socio. Ver la nota de v132.
     9-nov-2026 — ?v=143: textoSinJuntar dice primero lo de su solicitud de
     crédito (ver la nota de v143, «la propuesta en la app»).
     2-dic-2026 — ?v=175: conSesion ya no sigue con la sesión guardada de
     otra persona (ver la nota de v175). */
  'app/sesion-socio.js?v=190',
  /* 22-dic-2026 — «Olvidé mi contraseña» con un código por mensaje de texto. NUEVO, y
     lo cargan las tres apps con esta misma dirección (ver la nota de v188). */
  'app/clave-por-sms.js?v=188',
  /* 9-nov-2026 — la propuesta en la app instalada (app/socio.html): ver y
     aceptar la propuesta de Joan con las mismas funciones de la base que
     play/. NUEVO, pero con ?v=143 en la dirección, como lo pide la página:
     firma al llegar, y socio.html no arranca sin él.
     13-nov-2026 — ?v=144: la propuesta deja lugar para «falta tu cédula»
     (extraPropuesta).
     5-dic-2026 — ?v=176: mirarSiCambio y «Nueva» (la respuesta llega sola,
     abajo). Sale con la v176. */
  'app/propuesta-en-la-app.js?v=176',
  /* 5-dic-2026 — LA RESPUESTA LLEGA SOLA: el reloj que vuelve a preguntar
     cada 20 s, y al volver a la app, mientras el cliente espera la propuesta
     de Joan. Lo piden app/socio.html y play/ con ?v= y firma al llegar. NUEVO.
     Sale con la v176. */
  'app/respuesta-sola.js?v=176',
  /* 13-nov-2026 — «Falta tu cédula»: la tarjeta que avisa y deja subirla, en
     app/socio.html y en la cuenta de play/. NUEVO, con ?v=144 en la dirección,
     como lo piden las dos páginas: firma al llegar. Sale con el CACHE v144
     (ver la nota de v144). */
  'app/falta-la-cedula.js?v=190',
  'app/ver-como.js',
  'app/chat.css',
  'app/app.webmanifest',
  'app/icono-180.png',
  'app/icono-192.png',
  'app/icono-512.png',
  'app/icono-maskable-512.png',
  'app/marca.svg',
  'panel/crm.html',
  'panel/index.html',
  'panel/panel.webmanifest',
  /* El Panel del bolsillo y lo suyo. motor.js y puente.js ya están arriba: los
     comparte con el CRM y con la app del socio, que es la razón de que este
     service worker viva en la raíz y no dentro de cada carpeta. */
  'panel/espejo.html',
  /* 10-sep-2026 — la app del equipo (gerente y asesor). Se usa en la calle y
     con mala senal, igual que el espejo. */
  'panel/equipo.html',
  'app/etapas.js?v=142',   // 4-nov-2026 — ?v=142: la etapa PAGADO ya no se lee «Pagó» (ver la nota de v142)
  'app/comisiones.js?v=142',   // 31-oct-2026 — ?v=142: un cierre con pérdida no le paga comisión al asesor (ver la nota de v142)
  'app/bases.js',
  'panel/espejo.webmanifest',
  'panel/nube.js?v=191',   // 21-dic-2026 — ?v=184: la prórroga de una cuota al juntar dos aparatos (ver la nota de v184)
  /* 1-oct-2026 — la subida automatica del CRM. Ver la nota de v123. */
  'panel/nube-crm.js?v=190',   // 24-nov-2026 — ?v=165: config, plantillas y equipo suben solos (ver la nota de v165)
  /* 23-nov-2026 — el CRM en un celular, solo para mirar. Ver la nota de v158. */
  'panel/crm-remoto.js?v=192',   // 22-dic-2026 — ?v=189: la pestaña 💎 Cartera Painita se mira y se anota en el celular (ver la nota de v189). 25-dic — ?v=192: y se llega desde los buscadores
  'panel/chat-de-sesion.js?v=190',   // 25-nov-2026 — el chat del Panel en el bolsillo, con la sesión del dueño
  'panel/crm-movil.js?v=164',    // 24-nov-2026 — la barra de abajo y «Más» del CRM en un teléfono
  'panel/crm-movil.css?v=164',   // la hoja del teléfono: llega apagada, la enciende crm-movil.js
  /* 7-oct-2026 — los historiales que suben solos. Ver la nota de v131. */
  'panel/historiales-auto.js?v=190',
  'panel/sms-a-uno.js?v=190',   // 15-dic-2026 — «✉️ SMS» al lado de cada cliente en Cobranzas (nota de v179). 18-dic — ?v=182: sin compuerta (nota de v182)
  'panel/lo-que-falta.js',   // 15-dic-2026 — lo que el cliente dejó en blanco, en su ficha y en «👁 Ver datos» (nota de v179)
  'panel/pagos-tumipay-crm.js?v=200',   // 16-dic-2026 — la pestaña 💳 TumiPay (ver la nota de v180)
  'panel/enlaces-pago-crm.js?v=200',    // 24-dic-2026 — «🔗 Enlaces de pago» (nota de v191)
  /* 30-dic-2026 — «🧠 Qué le digo» (nota de v200). Los tres van juntos: con uno solo no hay nada. */
  'panel/cobranza-biblioteca.js',
  'panel/cobranza-cerebro.js',
  'panel/cobranza-asistente.js',
  'panel/cartera-painita.js?v=192',     // 22-dic-2026 — la pestaña 💎 Cartera Painita. 25-dic — ?v=192: llega con el nombre ya escrito
  'panel/pin-propio.js',          // 23-dic-2026 — las reglas del PIN de este aparato (CRM, traer, subir, revisión)
  'panel/cuadro-propio.js',       // 23-dic-2026 — pedir un dato o copiar un texto con un cuadro de la página
  /* 7-oct-2026 — las palabras del toque «¿Es la misma persona?». Ver la nota de v132.
     13-nov-2026 — ?v=145: v145 le cambió una señal (la cuenta abierta días DESPUÉS
     del registro ya no es «lo normal»), y sin la versión en la dirección una
     caché vieja le daría al CRM nuevo las palabras de antes. */
  'panel/una-puerta.js?v=190',
  /* 15-oct-2026 — las reglas de la venta del gerente. Ver la nota de v136. */
  'panel/gerente-vende.js',
  /* 20-nov-2026 — el laboratorio del chat («🧪 Probar el chat»): crm.html lo
     carga con <script src>. Sin él en la precarga, el CRM abierto sin señal
     dice que falta el archivo. 2-dic-2026: con ?v= y firma al llegar, porque
     «🧪 Borrar y repetir» revisa la cédula con él (ver la nota de
     v175). */
  'panel/laboratorio-chat.js?v=190',
  /* 19-oct-2026 — «🔑 Mi contraseña» del equipo: crm.html la carga con <script src>. Ver la nota de v138. */
  'panel/mi-clave.js?v=190',
  /* 27-oct-2026 — «el gerente agrega»: las reglas de agregar gente (columnas
     extra, limpieza, tandas). crm.html la pide con ?v= y firma al llegar.
     Sale en v140 (el lote del viernes 30-oct, con chat-1): ?v=140. */
  'panel/agregar-prospectos.js?v=140',
  'panel/tanda.js?v=182',   // 18-dic-2026 — ?v=182: arma la lista y cuenta los contactos; ya no frena (ver la nota de v182)
  /* 2-oct-2026 — «Tu gente», los referidos del espejo. Ver la nota de v124. */
  'app/gente.js?v=172',   // 31-oct-2026 — ?v=142: un cierre con pérdida no es «pagó su gente» (ver la nota de v142)
  /* 2-oct-2026 — las reglas de la revision de registrados. Ver la nota de v126. */
  'app/revision-registro.js?v=190',   // 28-oct-2026 — ?v=141: las notas de las referencias (ver la nota de v141)
  /* 24-dic-2026 — estas dos entran desde la v190: cambiaron, y un .js que cambió se guarda con
     su versión para que la página de hoy no reciba nunca la de antes. */
  'app/revision-fotos.js?v=190',
  'app/ubicacion-ip.js?v=190',
  'panel/panel-180.png',
  'panel/panel-192.png',
  'panel/panel-512.png',
  'panel/panel-maskable-512.png',
  /* 9-sep-2026 — LA PUERTA PUBLICA, que llevaba fuera desde que existe.
     Es la unica que un desconocido abre, y desde hoy ofrece instalarse en el
     celular: una app instalada que no abre sin senal es peor que ninguna.
     app/cuenta.js, app/creditos.js y app/cumplimiento.js son los tres <script>
     que play/ carga, y app/lib/zxing.min.js lo pide el paso de la cedula —ese
     ultimo NO entra: son 330 KB que la mayoria no va a usar, y se baja solo
     cuando la persona llega a ese paso.
     21-oct-2026 — play/ ya NO se ofrece para instalar: la que se instala es
     app/socio.html (dos iconos «Tu Garantia» iguales, y play/ pide la
     contrasena en cada apertura). Sigue en la precarga porque quien ya la
     instalo, y quien se registra con mala senal, la abren igual.
     23-oct-2026 — play/index.html ya no enlaza su manifiesto (Chrome la seguia
     instalando desde el menu). play/app.webmanifest se queda aqui y en el
     repo, con su id: el WebAPK de quien ya la instalo lo lleva adentro. */
  'play/',
  'play/index.html',
  'play/estilo.css',
  'play/app.webmanifest',
  'app/cuenta.js?v=190',   // 28-oct-2026 — ?v=141: para qué son las referencias, como la política (ver la nota de v141)
  'app/cuenta-abierta.js?v=171',   // 26-nov-2026 — la cuenta queda abierta en este teléfono (play/)
  /* 19-oct-2026 — el telefono de verdad: play/, app/socio.html y el CRM lo
     cargan con un <script src>. Sin el, la app instalada no anota el aparato
     (la pagina se protege sola) y el CRM no lo pone en palabras. Ver v138. */
  'app/aparato.js',
  /* 21-oct-2026 — instalarla paso a paso: app/socio.html lo carga con un
     <script src>. Sin el, la app instalada que abre sin senal no pinta la
     tarjeta (la pagina se protege sola con `if (!IA)`). El numero de CACHE lo
     sube quien cierre la entrega, con su nota. */
  'app/instalar.js',
  /* 19-oct-2026 — la gente de «Para que te sirve», de Open Peeps (CC0). Los
     .svg van cache-primero: precargados, se ven sin senal. Ver v138. */
  /* 24-nov-2026 — fotos creadas con IA en vez de los .svg de Open Peeps. Nombre nuevo,
     URL nueva: las imágenes van caché-primero y ningún teléfono se queda con el dibujo. */
  'play/gente/varas.webp',
  'play/gente/eliges.webp',
  'play/gente/ayuda.webp',
  /* 21-sep-2026 — el escaner de la cedula: play/ lo carga con un <script src>.
     Sin el, el paso de la cedula cae a las cajas de foto de siempre (la pagina
     se protege con `if (!EC)`), pero el cliente perderia el escaner que es
     justo lo que evita la vuelta de la camara. zxing.min.js sigue fuera: son
     330 KB que se bajan solo al llegar a ese paso. */
  'app/escaner-cedula.js?v=139',
  /* 21-oct-2026 — el escaner que escoge la foto mas nitida (la cedula
     acostada, la linterna sola, el QR de la digital): play/ lo carga con un
     <script src>. Sin el, el escaner sigue con la cuenta de antes (ECAP), y la
     cedula amarilla de Joan volveria a no leerse. Tiene que llegar JUNTO con
     play/index.html y app/escaner-cedula.js: quien integra sube el CACHE. */
  'app/escaner-captura.js',
  'app/creditos.js?v=190',
  /* 28-oct-2026 — ?v=141: cambió lo que la app recoge y lo que se borra con
     la cuenta (la historia laboral).
     13-nov-2026 — ?v=145: y otra vez, con los extractos (ver su nota). */
  'app/cumplimiento.js?v=190',
  /* 14-sep-2026 — lo que play/ carga desde que es la puerta unica. ficha.js lee
     el paquete del socio y motor.js cotiza el credito con garantia; los dos ya
     estaban arriba o entran aqui, y ninguno se duplica en la lista porque el
     Set del install los uniria igual, pero una lista con repetidos se lee mal. */
  'app/ficha.js',
  /* 15-sep-2026 — la ruleta del cupo de bienvenida. Entra al cache porque
     play/ la carga con un <script src>, igual que las de arriba. Si faltara,
     la rueda no se pinta (la pagina se protege sola con `if (!RU) return ''`)
     pero el cliente entraria a la puerta publica y no veria lo que se le
     prometio por WhatsApp. */
  'app/ruleta.js',
  /* 15-sep-2026 — la base para SMS y voz. El CRM la carga con un <script src>,
     igual que el motor y el puente; sin ella el boton de bajar la base no hace
     nada y Joan se entera con los clientes esperando. */
  'app/cobranza-envio.js?v=182',   // 18-dic-2026 — ?v=182: solo cambió su cabecera, pero un .js que cambia lleva la versión en la dirección
  /* 15-sep-2026 — las reglas de la gestion del asesor y los textos que lee. */
  'app/gestion-asesor.js?v=142',   // 4-nov-2026 — ?v=142: la plantilla de quien cerró su crédito (ver la nota de v142)
  'app/asesor-textos.js',
  /* Y tanda.js, que hasta hoy solo cargaba el Panel del bolsillo. Ahora el CRM
     del computador tambien lo necesita: es quien arma la lista (una persona, una
     vez) antes de armar el archivo de envio. (Hasta el 18-dic-2026 aplicaba ademas
     topes de hora y de contactos.) Esta dos veces en esta lista desde el 15-sep:
     la precarga pide cada entrada por separado y no se estorban. */
  'panel/tanda.js?v=182',
  /* 16-sep-2026 — el CRM pasa a cargar app/creditos.js (la tabla certificada del
     techo de usura, con fecha) para poder mandar propuestas a cuotas. NO se
     agrega aqui: ya esta tres lineas arriba, porque play/ lo carga desde el
     9-sep. Ponerlo dos veces no rompe nada —el install lo pediria dos veces y
     ya— pero una lista con repetidos se lee mal y la siguiente persona borra el
     equivocado. */
  /* 26-sep-2026 — PlataChat, la segunda marca (platachat/). Comparte motor,
     ficha, cuenta y chat, que ya estan arriba. Lo suyo: la pagina, la piel,
     la sesion, el manifiesto, la pagina de borrar la cuenta, los iconos, y
     las dos librerias nuevas de app/. descargas/platachat.html NO entra:
     descargas/ va de largo en el fetch, como el APK. Sin esto la app abre
     desde la red y, sin senal, la primera apertura cae a la web publica; y
     su piel y sus iconos, que van cache-primero, no se actualizarian nunca. */
  'platachat/',
  'platachat/index.html',
  'platachat/estilo.css',
  /* 1-oct-2026 — la piel de PlataChat para el registro de play/ con la marca. */
  'platachat/piel-registro.css',
  'platachat/sesion.js?v=190',
  'platachat/app.webmanifest',
  'platachat/borrar-cuenta.html',
  'platachat/icono-180.png',
  'platachat/icono-192.png',
  'platachat/icono-512.png',
  'platachat/icono-maskable-512.png',
  'app/platachat-reglas.js',
  'app/pagos-proveedor.js',
  /* 8-oct-2026 — la calculadora del pedido y las condiciones de cada propuesta
     (play/, platachat/ e index.html), y la selfie que se toma sola (play/, al
     llegar al paso). Ver la nota de v136. */
  'app/calculadora-solicitud.js?v=190',   // 13-nov-2026 — ?v=144: las condiciones de la propuesta quincenal a cuotas (ver la nota de v144)
  'app/rostro-en-vivo.js?v=139',
  /* 21-oct-2026 — se actualiza sola: play/, app/socio.html, platachat/, el
     CRM y el espejo lo cargan con un <script src>. Sin el en la cache, la app
     instalada sin senal abre igual (cada pagina se protege con
     `window.Actualizar`), pero no sabria avisar de la version nueva. */
  'app/actualizar.js',
  /* 18-nov-2026 — NAVIDAD (rama navidad; ver su nota, arriba): la guirnalda de
     la cabecera y el saludo, del 20-nov al 25-dic (al 7-ene hasta v197). Los
     piden app/socio.html, play/ e index.html. Van aquí y no solo en la caché al
     vuelo por lo de siempre (la nota de v4): en la PRIMERA visita el service
     worker todavía no manda, y sin señal la guirnalda no saldría.
     El guion cambió dos veces (la fecha: v155 y v197) y va con versión, la misma
     dirección que piden las páginas. La hoja sigue sin versión. */
  'app/temporada.js?v=197',
  'app/videos.js',          // 25-dic-2026 — pone a andar los videos que explican (notas de v194 y v195). Los .mp4, no
  'app/videos-app.js',      // 30-dic-2026 — sus miniaturas y su cuadro, en la app y en el registro (nota de v201)
  'app/videos-app.css',
  'app/temporada.css',
  /* 21-oct-2026 — las letras de la cédula (play/, al escanear): el módulo
     chico, que recorta las franjas en el disparo y tiene que estar ahí sin
     esperar la red. El motor de app/lib/ocr/ (unos 6 MB) NO entra: precargarlo
     sería pagarle esos datos a cada socio que abre la app, y solo los usa
     quien se registra, una vez (play/ los pide con rel=prefetch al disparar el
     respaldo). El número de CACHE lo sube quien publica. */
  'app/ocr-cedula.js',
  /* 22-oct-2026 — dónde recibe la plata el cliente: la lista de bancos y sus
     reglas. Los cargan play/ (el paso «¿Dónde te enviamos la plata?» y
     «¿A dónde te consignamos?» al aceptar), platachat/ (al aceptar) y el CRM
     («Consignar a: …»). 9-nov-2026 — y app/socio.html, al aceptar en la app
     instalada. Sin ellos cada página se protege sola (`if (CP)`):
     el paso se salta y se acepta como antes. Tienen que llegar JUNTO con las
     páginas que los llaman: el número de CACHE lo sube quien publica. */
  'app/bancos-colombia.js',
  'app/cuentas-pago.js',
  /* 28-oct-2026 — v141, «Tu fondo de pensiones»: la lista de fondos y la
     pantalla que comparten play/ (el paso del registro) y app/socio.html (la
     tarjeta), y lo del CRM. Nuevos: sin versión en la dirección. Cada página
     se protege sola si no llegan (el paso, la tarjeta y el bloque no
     aparecen). Tienen que llegar JUNTO con las páginas que los llaman. */
  'app/fondos-pension.js',
  'app/historia-laboral.js?v=190',
  'panel/historia-laboral-crm.js?v=190',
  /* 25-nov-2026 — 🎟 Invitaciones del CRM (rama invitar-codigo). Nuevo: sin versión
     en la dirección; si no llega, el CRM sigue sin esa pestaña. */
  'panel/invitaciones-crm.js?v=190',
  /* 14-nov-2026 — la pestaña «Pista» de app/socio.html: su guion y su hoja.
     Nuevos: sin versión en la dirección, como los de arriba. La página se
     protege sola si no llegan (la pestaña no se ofrece; y si llega el guion
     sin la hoja, dice que no terminó de bajar en vez de pintar a medias).
     Salen con v149 (ver su nota, arriba). */
  'app/pista-niveles.js?v=196',
  'app/pista-niveles.css',
  /* 16-nov-2026 — LAS MISIONES DE LA PISTA (rama misiones; ver su nota, arriba).
     pista-niveles.js cambió: va con ?v= y al publicar toma el número de CACHE de
     ese día (v155, el 20-nov). misiones.js y misiones.css son NUEVOS: sin versión. */
  'app/misiones.js?v=196',
  'app/misiones.css',
  /* 26-dic-2026 — LA PISTA EN 3D (rama pista-juego; ver su nota, arriba). NUEVOS:
     sin versión. La página solo pide el primero; él trae los otros, con estas mismas
     direcciones (ARCHIVOS y HOJA, en pista-3d.js), cuando el teléfono puede. Se
     guardan todos: sin señal también se corre. */
  'app/pista-3d.js',
  'app/pista-3d.css',
  'app/pista-3d-motor.js',
  'app/pista-3d-mundos.js',
  'app/pista-3d-personajes.js',
  'app/pista-3d-juego.js',
  /* 13-nov-2026 — «Tus extractos»: el paso del registro y la tarjeta de la cuenta
     (app/extractos.js, que piden play/ y app/socio.html) y lo del CRM
     (panel/extractos-crm.js). NUEVOS, con ?v=170 en la dirección, como los piden
     las páginas: firman al llegar. Salen con el CACHE de lote-v145 (ver la nota
     de los extractos). */
  'app/extractos.js?v=190',
  'panel/extractos-crm.js?v=190',
  /* 25-nov-2026 — el código de invitación (rama invitar-codigo): lo piden app/socio.html y
     play/. Nuevo: sin versión en la dirección, y cada página se protege sola si no llega. */
  'app/invitar.js',
  /* 1-dic-2026 — el Inicio que brilla (rama inicio-brillo): la hoja y el guion los pide
     app/socio.html. Nuevos: sin versión en la dirección; si no llegan, Inicio se ve como
     antes (el botón rojo de siempre, sin Papá Noel ni marca de agua). */
  'app/inicio-brillo.css',
  'app/inicio-vivo.js',
  /* 16-dic-2026 — el botón que cobra solo (ver la nota de v180), apagado todavía. */
  'app/pagar.js?v=200',
  'app/pagar.css',
  /* 24-dic-2026 — «Pagar crédito» con el enlace que Joan pone (notas de v191 y v199). Lo usan
     la app y el CRM. */
  'app/enlace-de-pago.js?v=200',
  /* 10-nov-2026 — la pestaña «🗺️ Mapa»: sus dos guiones y su hoja los pide crm.html, así que
     llegan JUNTO con él (sin señal, la pestaña dice que el mapa no cargó en vez de romper).
     El mapa en sí (el JSON de panel/mapa/, ~600 KB desde v145) NO va aquí: se pide al abrir
     la pestaña y queda guardado esa vez. 13-nov — mapa-clientes.js y .css a ?v=145: cambiaron
     después de salir en v144 (ver la nota de v145).
     14-nov-2026 — BOGOTÁ POR DENTRO (rama mapa-detallado): los tres cambian después de
     publicados (mapa-lugares.js saca la localidad de «Ciudad» y «Barrio»; mapa-clientes.js
     trae la vista de Bogotá y las calles; la hoja, lo suyo) y pasan a ?v=150, aquí y en
     crm.html. El archivo nuevo de Bogotá (en panel/mapa/, ~126 KB) tampoco va en la
     precarga: se pide junto al de Colombia al abrir la pestaña. Las teselas de calles son de
     tile.openstreetmap.org: otro origen, así que este service worker las deja pasar y NO
     las guarda (sus condiciones no dejan guardarlas para usar sin señal).
     Iban a ser ?v=149: ese número lo tomó antes la pestaña «Pista», y el ?v= es el número
     de CACHE con el que se sale (la regla de la nota de v139).
     16-nov-2026 — mapa-lugares.js a ?v=151: «Bogotá, Colombia.» (ver la nota de v151).
     Los otros dos no cambian.
     17-nov-2026 — mapa-lugares.js a ?v=152: el municipio al principio (ver la nota de v152). */
  'panel/mapa-lugares.js?v=190',
  'panel/mapa-clientes.js?v=190',
  'panel/mapa-clientes.css?v=150'
].map(f => BASE + f);

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      // Sin reventar la instalación si algún archivo falta: mejor una app a medias
      // en caché que ninguna.
      //
      // CADA ARCHIVO VA A LA RED, y esa es la mitad que faltaba (14-sep-2026).
      // `cache.add(f)` hace una peticion NORMAL, y una peticion normal pasa por la
      // cache HTTP del navegador, que con max-age=600 de GitHub Pages tiene la
      // version anterior. O sea: el service worker nuevo se instalaba y llenaba su
      // cache flamante CON LOS ARCHIVOS VIEJOS. Y ahi se quedaban hasta el
      // siguiente cambio de numero — no diez minutos: hasta la proxima publicacion.
      // Comprobado en vivo: la cache paso a v41 y la pagina seguia diciendo
      // «Version 2026-09-09».
      //
      // 21-oct-2026 — 'no-cache' Y NO 'reload'. Los dos van al servidor (ninguno
      // acepta la copia de la cache HTTP sin preguntar, que era el defecto de
      // arriba); 'reload' baja SIEMPRE el archivo entero, y 'no-cache' pregunta
      // con la ETag: lo que no cambio vuelve como un 304 de pocos bytes. Con
      // 'reload' cada publicacion le costaba ~1,9 MB a cada telefono, aunque
      // solo hubiera cambiado una pagina; en prepago eso se nota.
      .then(c => Promise.all(ARCHIVOS.map(f =>
        c.add(new Request(f, { cache: 'no-cache' })).catch(() => c.add(f).catch(() => null)))))
      .then(() => self.skipWaiting())
  );
});

/* Solo se borran las cachés propias. caches.keys() lista las de TODO el dominio: si
   algún día esto convive con otra cosa en la misma dirección, sin el filtro por
   prefijo le borraríamos la suya. */
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(
        ks.filter(k => k.startsWith('tugarantia-') && k !== CACHE).map(k => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

/* 21-oct-2026 — RED PRIMERO DE VERDAD: cache 'no-cache'. Un fetch(req) a secas
   pasa por la cache HTTP del navegador, y con el max-age=600 de GitHub Pages
   cada archivo pedido en los ultimos diez minutos salia VIEJO de ahi aunque el
   servidor ya tuviera el nuevo (MDN, Request.cache 'default': lo «fresco» se
   devuelve sin preguntar). Asi se mezclaban una pagina nueva y un .js viejo
   —play/index.html con el escaner de antes—, justo lo que las notas de v138
   prohiben. 'no-cache' pregunta SIEMPRE con la ETag: si no cambio, un 304 de
   pocos bytes; si cambio, lo nuevo.
   POR QUE new Request EN UN try Y NO fetch(req, {...}): con una navegacion
   (mode 'navigate') hay navegadores viejos que se niegan a copiar el pedido
   con opciones («Cannot construct a Request with a Request whose mode is
   'navigate' and a non-empty RequestInit»). Dentro de fetch() eso seria un
   rechazo, y el .catch de abajo serviria la copia guardada CON SENAL, para
   siempre. Asi, si no se puede, se pide como antes. */
function pedidoFresco(req) {
  try { return new Request(req, { cache: 'no-cache' }); } catch (_) { return req; }
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;   // Supabase y las tipografías, de largo

  /* descargas/ va de largo también (18-ago-2026). Ahí vive el APK que se
     reparte a los clientes: si pasara por aquí, la rama caché-primero le
     guardaría 1 MB de instalador en la caché de cada teléfono —datos pagados
     por un archivo que se usa una sola vez— y peor: un APK nuevo en el sitio
     seguiría sirviéndose viejo desde la caché. Y su página es inútil sin
     internet (no se puede descargar nada sin señal), así que tampoco pierde
     nada quedándose fuera. */
  if (url.pathname.includes('/descargas/')) return;

  /* 21-dic-2026 — LOS VIDEOS VAN DE LARGO (la moneda de la portada, medios/*.mp4).
     Un <video> no baja su archivo de una vez: lo pide por trozos (cabecera Range) y
     espera un 206 con ESE trozo. La rama caché-primero de abajo le guardaría la primera
     respuesta completa que llegara y se la devolvería a cada pedido de un trozo; Safari,
     que solo acepta el trozo que pidió, deja el video sin arrancar. Y serían 0,6 MB de
     video en la caché de cada teléfono, que además instala la app del cliente con este
     mismo service worker. De largo, lo guarda el navegador con su caché de siempre y
     los trozos funcionan. Sin señal no hay video: la portada se queda con la foto
     (medios/moneda.webp, que sí va en la precarga), que es la misma moneda. */
  if (/\.mp4$/.test(url.pathname)) return;

  /* 21-sep-2026 — LA HOJA ENTRA A FRESCO-PRIMERO, y es un defecto de despliegue
     que este proyecto ya pagó dos veces. El HTML iba fresco-primero y el CSS
     cache-primero, asi que la PRIMERA visita despues de publicar servia el HTML
     NUEVO con la hoja VIEJA: el service worker que manda en ese momento sigue
     siendo el anterior, y su cache tiene el CSS anterior. Se veia como un
     defecto de la pagina —el escaner sin marco, el ojo de la contrasena sin
     estilo— y se arreglaba solo en la segunda visita, que es la peor forma de
     un fallo: el que lo reporta no lo puede volver a ver.
     Subir CACHE no alcanzaba: eso arregla la SEGUNDA carga. Cuesta una peticion
     de red por hoja y por visita, con la copia guardada de respaldo si no hay
     senal, que es lo mismo que ya pagan el HTML y los .js. */
  const frescoPrimero = req.mode === 'navigate' ||
    /\.(html|js|css|webmanifest)$/.test(url.pathname);

  if (frescoPrimero) {
    e.respondWith(
      fetch(pedidoFresco(req))
        .then(r => {
          /* 24-dic-2026 — y aquí también, solo lo que llegó bien: un 404 o un 503 guardado
             se le mostraba después, sin señal, a quien sí tenía antes la página buena. */
          if (r.ok) {
            const copia = r.clone();
            caches.open(CACHE).then(c => c.put(req, copia)).catch(() => {});
          }
          return r;
        })
        /* Sin señal: lo guardado. Y si la PÁGINA pedida no estaba guardada, la web
           pública, que es la que explica qué es esto y cómo pedir ayuda.
           23-oct-2026 — SOLO PARA UNA NAVEGACIÓN. Caía a index.html para todo
           (.js, .css, el manifiesto): un zxing.min.js o un face-api.js pedidos
           sin señal recibían el HTML, Chrome lo ejecutaba como script
           (SyntaxError '<'), el <script> disparaba `load` igual y play/ lo daba
           por cargado para toda la sesión (reproducido en
           registro-roto/mio/envenena.js: «la cédula no se escanea» y «la selfie
           no se toma sola» del cliente de prueba). Lo que no es una navegación
           y no está guardado es un error de red (Response.error()): el <script>
           dispara `error`, la página lo olvida y lo vuelve a pedir con señal.
           Y no queda en la caché de memoria del renderer, que era la que
           seguía sirviendo el HTML como .js después de recargar. */
        .catch(() => caches.match(req).then(r => r ||
          (req.mode === 'navigate' ? caches.match(BASE + 'index.html') : Response.error())))
    );
    return;
  }

  /* 14-nov-2026 — AQUÍ SOLO SE GUARDA LO QUE LLEGÓ BIEN. Esta rama contesta
     de la caché sin volver a preguntar, así que lo que guarda se sirve hasta la
     versión siguiente. Guardaba cualquier cosa: un 503 de GitHub Pages o un
     404 en la primera bajada del mapa de Bogotá quedaban aquí, y «↻ Reintentar»
     recibía el mismo error sin llegar a la red (reproducido en la revisión de
     v150; pruebas/mapa-bogota.test.js lo vigila con este archivo de verdad).
     En fresco-primero, arriba, hace menos daño: lo guardado solo se usa sin
     señal, y el siguiente pedido con señal lo pisa. */
  e.respondWith(
    caches.match(req).then(r => r || fetch(req).then(res => {
      if (res.ok) {
        const copia = res.clone();
        caches.open(CACHE).then(c => c.put(req, copia)).catch(() => {});
      }
      return res;
    }))
  );
});
