# API de campañas por hitos

Servicio del reto "Donación que se libera por metas". Cada campaña de la fundación tiene hitos con
un monto fijo. Los aportes quedan retenidos en un escrow y cada hito se libera a la fundación solo
cuando sube evidencia y un verificador la aprueba.

El escrow es de [Trustless Work](https://docs.trustlesswork.com) sobre Stellar testnet: un contrato
por campaña, con sus hitos y montos definidos al crearla.

## Cómo correrlo

Necesita Node 22.18 o más nuevo. No hay paso de compilación.

```bash
cd api
npm install
npm run dev      # http://localhost:4010
npm test         # 23 pruebas, sin red
npm run tipos    # revisión de tipos
npm run demo     # recorre una campaña completa contra el servicio en marcha
npm run reciclar # testnet: devuelve a la cuenta puente el USDC de prueba que recibió la fundación
```

Sin configuración arranca con el **escrow simulado**: todo el flujo funciona, pero nada toca la red.
Para usar testnet hace falta una llave de Trustless Work en `TRUSTLESS_WORK_API_KEY` (ver
`.env.example`). La primera vez el servicio crea tres cuentas de prueba en `datos/testnet/` y les
habilita el USDC de prueba.

En testnet la **cuenta puente** necesita USDC de prueba para depositar los aportes. `GET /estado`
muestra su dirección y su saldo; se recarga en <https://faucet.circle.com> eligiendo Stellar Testnet.
Como ese USDC es escaso, `npm run reciclar` lo devuelve de la fundación de prueba a la cuenta puente
entre un ensayo y otro.

Los **correos al donante** son opcionales. Con una llave de Resend en `RESEND_API_KEY` el servicio
envía el recibo al correo que dé el donante y, cuando se libera su meta, las gracias con la evidencia
adjunta; sin llave corre igual y solo deja de enviarlos.
`CORREO_REMITENTE` es quién firma el correo y su dominio debe estar verificado en Resend. El
remitente por defecto es el de pruebas de Resend, que solo entrega a la cuenta dueña de la llave.

### Montos a escala en testnet

El USDC de prueba es escaso: con el monto completo, la cuenta puente se queda sin saldo en dos o tres
aportes. Con `ESCALA_TESTNET=0.01` cada campaña nueva mueve en la red una centésima de lo que dice
el libro: un aporte de $ 20.000 (5 USDC) deposita 0,05 USDC, y un hito de 12,5 USDC libera 0,125.

- Siguen siendo transacciones reales en Stellar testnet: el escrow se crea, recibe, anota la
  evidencia y libera igual; solo cambia el tamaño de los montos.
- El libro, la página y los correos hablan siempre en el monto completo. La escala de cada campaña
  viaja en `escrow.escala`, y `GET /campanas/:id/cadena` la aplica al comparar con la red.
- La escala queda fija al crear la campaña. Las que ya existían siguen moviendo el monto completo.

### Datos de prueba

En modo simulado el servicio no arranca en blanco: la primera vez siembra tres campañas, cada una en
un momento distinto del recorrido.

| Campaña | Cómo queda |
|---|---|
| Regreso a clases: útiles para tres niños | Primera meta liberada, con su factura; la segunda recaudando |
| Huerta escolar para el colegio | Primera meta financiada y con evidencia: espera al verificador |
| Biblioteca viajera para las veredas | Apenas empieza: un solo aporte |

- Al arrancar, la consola muestra el código de un aporte cuya meta ya se liberó. Con él, en el libro
  público, se ve la evidencia y el agradecimiento.
- Se siembra una sola vez por carpeta de datos (lo recuerda `semilla.txt`) y no borra lo que ya haya.
  Para empezar de cero, borra `datos/simulado` y arranca de nuevo.
- En testnet nunca se siembra: cada campaña sería un contrato real y gastaría USDC de prueba.
  `SEMILLA=no` lo apaga también en modo simulado.
- Las facturas de ejemplo están en `semilla/` y dicen en la propia imagen que son datos de prueba.

## Qué es real y qué es simulado

| Parte | En modo testnet | En modo simulado |
|---|---|---|
| Escrow de la campaña, depósitos, evidencia, aprobación y liberación | Transacciones reales en Stellar testnet | Solo en el libro del servicio |
| Pago en pesos (PSE, Nequi, tarjeta, efectivo) | Simulado: no hay rampa ni banco | Simulado |
| Tasa de cambio | De demostración, `COP_POR_USD` | De demostración |
| Recibo por correo | Real si hay `RESEND_API_KEY`; si no, no se envía | Igual: depende de la llave, no del escrow |
| Firmas de la fundación y del verificador | Las hace el servicio con cuentas de prueba | No hay firmas |
| Control de acceso | Encabezado `x-rol`, o claves si se configuran | Igual |

`GET /estado` dice en qué modo corre el servicio y, en `correo`, si los recibos salen por `resend` o
no salen (`simulado`). Cada campaña guarda el modo con que se creó.

## Cómo avanza un hito

`pendiente` → `recaudando` → `financiado` → `en_revision` → `liberado`

- Los aportes llenan los hitos en orden. Solo uno está `recaudando` a la vez.
- `financiado`: juntó su monto. Desde aquí la fundación puede subir evidencia.
- `en_revision`: tiene evidencia y espera al verificador.
- `liberado`: el verificador aprobó y el escrow entregó ese monto a la fundación.

Una campaña no recibe más de lo que suman sus hitos: lo que sobrara quedaría retenido sin un hito
que lo libere.

## Rutas

Los montos van en USDC con máximo dos decimales. Los hitos se numeran desde 0.

| Método y ruta | Quién | Qué hace |
|---|---|---|
| `GET /estado` | Público | Modo, cuentas, saldo de la cuenta puente, tasa y medios de pago |
| `GET /campanas` | Público | Campañas con su avance y el estado de cada hito |
| `POST /campanas` | Fundación | Crea la campaña y su escrow con hitos y montos |
| `GET /campanas/:id` | Público | Detalle: hitos, evidencias, liberaciones y libro de aportes |
| `GET /campanas/:id/cadena` | Público | Compara el libro del servicio con el escrow en la red |
| `GET /campanas/:id/compartir` | Público | Mensaje y enlaces listos para los botones de compartir en redes |
| `POST /campanas/:id/aportes` | Donante | Cobra con la rampa simulada, deposita en el escrow y, si se da un correo, envía el recibo |
| `POST /aportes/verificar` | Donante | Comprueba un aporte con el código del recibo |
| `GET /aportes/:compromiso` | Público | Lo mismo, con el identificador público del aporte |
| `POST /campanas/:id/hitos/:n/evidencias` | Fundación | Sube un archivo de evidencia del hito |
| `GET /evidencias/:sha256` | Público | Devuelve el archivo de evidencia |
| `POST /campanas/:id/hitos/:n/aprobacion` | Verificador | Aprueba el hito, libera su monto y avisa por correo a quienes aportaron a él |

Las rutas de la fundación y del verificador piden el encabezado `x-rol: fundacion` o
`x-rol: verificador`. Si se configuran `CLAVE_FUNDACION` y `CLAVE_VERIFICADOR`, piden en su lugar
`Authorization: Bearer <clave>`.

Los errores responden `{ "error": "mensaje en español" }` con el código HTTP que corresponde. Las
operaciones que tocan el escrow en testnet tardan entre 5 y 20 segundos.

### Crear una campaña

```bash
curl -X POST http://localhost:4010/campanas \
  -H "Content-Type: application/json" -H "x-rol: fundacion" \
  -d '{
    "titulo": "Regreso a clases: útiles para tres niños",
    "descripcion": "Un mes de útiles para tres niños del refuerzo escolar.",
    "hitos": [
      { "titulo": "Útiles del primer niño", "descripcion": "Cuadernos y morral.", "monto": 12.5 },
      { "titulo": "Útiles del segundo niño", "descripcion": "Cuadernos y morral.", "monto": 12.5 }
    ]
  }'
```

Entre 1 y 10 hitos. Responde el detalle de la campaña, igual que `GET /campanas/:id`:

```json
{
  "id": "c-c726cd82",
  "titulo": "Regreso a clases: útiles para tres niños",
  "meta": 25, "recaudado": 12.5, "liberado": 0, "retenido": 12.5,
  "moneda": "USDC", "copPorUsd": 4000,
  "escrow": { "id": "CCZY...LFID", "modo": "testnet", "enlace": "https://stellar.expert/explorer/testnet/contract/CCZY...LFID" },
  "hitos": [
    {
      "n": 0, "titulo": "Útiles del primer niño", "monto": 12.5, "cubierto": 12.5, "estado": "en_revision",
      "evidencias": [
        { "sha256": "4977...1581", "url": "http://localhost:4010/evidencias/4977...1581",
          "nombre": "factura.pdf", "tipo": "application/pdf", "nota": "Factura de la papelería",
          "fecha": "2026-12-12T18:00:00.000Z", "enlace": "https://stellar.expert/explorer/testnet/tx/..." }
      ],
      "liberacion": null
    }
  ],
  "aportes": [
    { "compromiso": "9f2c...e1", "monto": 7.5, "montoCop": 30000, "medio": "pse",
      "fecha": "2026-12-12T17:50:00.000Z", "reparto": [{ "hito": 0, "monto": 7.5 }],
      "enlace": "https://stellar.expert/explorer/testnet/tx/..." }
  ]
}
```

Cuando un hito se libera, su `liberacion` trae `monto`, `recibido` (lo que llegó a la fundación),
`fecha` y los enlaces a las transacciones de aprobación y de liberación. Trustless Work descuenta
0,3 % al liberar: de un hito de 12,5 USDC la fundación recibe 12,4625. `GET /estado` lo informa en
`comision`.

### Aportar

```bash
curl -X POST http://localhost:4010/campanas/c-c726cd82/aportes \
  -H "Content-Type: application/json" -d '{ "montoCop": 30000, "medio": "pse" }'
```

Se puede enviar `montoCop` (pesos enteros) o `monto` (USDC). `medio` es `pse`, `nequi`, `tarjeta` o
`efectivo`. Responde el recibo:

```json
{
  "codigo": "PSE-95964930-FQ64U9GDAP",
  "aviso": "Guarda este código: es la única forma de comprobar tu aporte y no se puede recuperar.",
  "pago": { "referencia": "PSE-95964930", "medio": "pse", "montoCop": 30000, "simulado": true },
  "aporte": { "compromiso": "9f2c...e1", "monto": 7.5, "reparto": [{ "hito": 0, "monto": 7.5 }] },
  "correo": { "enviado": false, "motivo": "No se pidió recibo por correo" }
}
```

Si el aporte supera lo que le falta a la campaña responde `409` con `faltante`, en USDC.

### Recibo por correo

El formulario de aporte puede pedir un correo y enviarlo en el campo `correo`:

```bash
curl -X POST http://localhost:4010/campanas/c-c726cd82/aportes \
  -H "Content-Type: application/json" \
  -d '{ "montoCop": 30000, "medio": "pse", "correo": "donante@ejemplo.com" }'
```

El donante recibe ahí el mismo recibo: campaña, monto, a qué hito va, el código y el enlace a la
transacción. La respuesta dice qué pasó con el envío:

| `correo` en la respuesta | Qué significa |
|---|---|
| `{ "enviado": true, "id": "..." }` | Resend aceptó el correo; `id` es su identificador del envío |
| `{ "enviado": false, "motivo": "..." }` | No se pidió correo, no hay llave, o Resend falló |

- El campo es opcional: sin `correo` el aporte entra igual y el código solo sale en la respuesta.
- Un correo mal escrito responde `400` antes de cobrar: no queda aporte ni depósito.
- Si el correo falla, el aporte **no** se revierte: ya quedó en el escrow y el código va en la respuesta.
- La dirección no va al libro ni a la cadena, y ninguna ruta la devuelve. Sí pasa por Resend, que es
  quien entrega el correo, y se guarda aparte solo hasta dar las gracias (siguiente sección).

### Gracias con la evidencia

Quien dejó su correo al aportar recibe un segundo mensaje cuando el verificador aprueba la meta a
la que fue su plata: "Gracias. Hiciste esto posible.", con la meta, lo liberado, su aporte, el
enlace a la liberación en Stellar y los archivos de evidencia adjuntos (hasta 8 MB en total).

- Para poder avisarle, la dirección se guarda en `avisos.json`, dentro de la carpeta de datos y
  fuera del libro (`base.json`). Sin llave de Resend no se guarda nada.
- Se borra al liberarse la última meta de ese aporte, antes de enviar: si el correo falla, la
  dirección igual desaparece. El aviso se intenta una sola vez.
- Un correo que falla no revierte la liberación. La respuesta de la aprobación lo cuenta en
  `avisos`: `{ "enviados": 1, "fallidos": 0 }`.

### Compartir en redes

El servicio entrega el mensaje y un enlace ya armado por cada red. El front solo pone cada enlace
en su botón:

```bash
curl "http://localhost:4010/campanas/c-c726cd82/compartir"
```

```json
{
  "momento": "campana",
  "titulo": "Semillero de metas: Huerta escolar",
  "texto": "Apoya «Huerta escolar» en Semillero de metas: van 10 de 20 USDC (50 %). La plata queda retenida y solo se libera cuando cada meta se cumple con evidencia.",
  "url": "http://localhost:5173/?campana=c-c726cd82#campanas",
  "redes": {
    "whatsapp": "https://wa.me/?text=...",
    "x": "https://x.com/intent/tweet?text=...&url=...",
    "facebook": "https://www.facebook.com/sharer/sharer.php?u=...",
    "telegram": "https://t.me/share/url?url=...&text=...",
    "linkedin": "https://www.linkedin.com/sharing/share-offsite/?url=...",
    "correo": "mailto:?subject=...&body=..."
  },
  "prueba": null
}
```

Hay tres momentos para compartir, con el parámetro `momento`:

| `momento` | Dónde va el botón | Qué dice el mensaje |
|---|---|---|
| `campana` (por defecto) | En la tarjeta o el detalle de la campaña | Cuánto va de la meta; si ya juntó todo, lo dice |
| `aporte` | En la pantalla de gracias, después de donar | "Acabo de aportar…", sin monto ni código del recibo |
| `hito` con `hito=N` | En un hito ya liberado | "Meta cumplida…" con el título del hito y lo que se entregó |

Un botón es un enlace que abre la red en otra pestaña:

```tsx
const c = await (await fetch(`${API}/campanas/${id}/compartir?momento=aporte`)).json();

<a href={c.redes.whatsapp} target="_blank" rel="noopener noreferrer">WhatsApp</a>
<button onClick={() => navigator.clipboard.writeText(c.url)}>Copiar enlace</button>
```

- En celulares, `navigator.share({ title: c.titulo, text: c.texto, url: c.url })` abre el menú de
  compartir del teléfono. Instagram no tiene enlace para compartir desde la web: ahí sirve ese
  menú o copiar el enlace.
- `url` es la página que se comparte. Sale de `URL_WEB` (por defecto `http://localhost:5173`); el
  front puede mandar otra con `?url=`, siempre que sea `http` o `https`.
- `prueba` es el enlace a la transacción de la liberación en Stellar. Solo llega con
  `momento=hito` y en testnet; sirve para un botón "Ver en Stellar".
- El mensaje cabe en un post de X aunque los títulos sean largos: se recortan con "…".
- Nada del donante entra al mensaje: ni el código, ni el identificador del aporte, ni el monto.
- Con `localhost` el mensaje sale bien, pero quien lo reciba no puede abrir la página. Para eso el
  front necesita una dirección pública en `URL_WEB`.
- Responde `400` si `momento` o `url` no valen, `404` si no existe la campaña o el hito, y `409`
  si el hito todavía no se ha liberado.

### Libro público con privacidad

El servicio no guarda el nombre de quien aportó ni el código del recibo; su correo, si lo dio, solo
hasta avisarle que su meta se cumplió. En el libro solo queda el `compromiso`,
que es el SHA-256 del código en mayúsculas. Con eso:

- cualquiera ve cada aporte: identificador anónimo, monto, fecha, hito y transacción;
- el donante comprueba el suyo con `POST /aportes/verificar` y `{ "codigo": "..." }`, o calculando el
  hash en su navegador y consultando `GET /aportes/:compromiso`, sin enviar el código a nadie.

### Subir y ver evidencia

```bash
curl -X POST http://localhost:4010/campanas/c-c726cd82/hitos/0/evidencias \
  -H "x-rol: fundacion" -F "archivo=@factura.pdf" -F "nota=Factura de la papelería"
```

Formulario `multipart/form-data` con `archivo` (JPG, PNG, WebP o PDF, hasta 5 MB) y `nota` opcional.
El hito debe estar `financiado` o `en_revision`. El servicio guarda el archivo, calcula su SHA-256 y
lo anota en el hito del escrow, así cualquiera puede bajar el archivo de `url` y comprobar que es el
mismo que se registró.

La evidencia es pública: facturas, fotos de materiales o de la entrega. Nunca fotos ni datos de niños.

## Límites conocidos

- Las cuentas de la fundación y del verificador son de prueba y las firma el servicio. En producción
  cada uno firmaría con su propia wallet.
- El libro (`datos/<modo>/base.json`) y los archivos de evidencia viven en el disco del servicio.
- Trustless Work en testnet solo aceptó el USDC de prueba de Circle como activo del escrow.
- Un hito se libera en cuanto junta su monto y se aprueba, aunque la campaña no esté completa.
  Comprobado en testnet el 12-dic-2026 con el primer hito de una campaña de tres.
- No hay reembolsos ni disputas: un aporte retenido solo sale cuando su hito se libera.
