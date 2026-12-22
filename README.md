# Raíz · Reto 3: Donación que se libera por metas

Hackathon **Raíz: construye para donar** (BAF × Stellar × JaveBlockchain), Bogotá, 12-dic-2026.

Campañas de la Fundación Semillas de Amor con hitos. Los aportes quedan retenidos en un escrow sobre
Stellar testnet y cada hito se libera a la fundación solo cuando sube evidencia y un verificador la
aprueba. Los donantes y el público ven el avance, la evidencia y cada movimiento.

## Cómo funciona

1. La fundación arma una campaña con sus hitos y el monto de cada uno. Eso crea un escrow propio de
   la campaña en [Trustless Work](https://docs.trustlesswork.com), con esos hitos fijos.
2. Un donante aporta en pesos. Una rampa simulada da el pago por recibido y el aporte se deposita en
   el escrow. El donante recibe un código de recibo; en público solo queda su hash.
3. Cuando un hito junta su monto, la fundación sube la evidencia. El hash del archivo queda anotado
   en el escrow.
4. El verificador revisa la evidencia y aprueba. El escrow entrega a la fundación el monto de ese
   hito y nada más.

Todo corre en testnet, sin dinero real y sin datos de niños ni de pacientes.

## Qué hay en el repo

| Carpeta | Qué es |
|---|---|
| `api/` | Servicio de campañas: escrow, aportes, evidencia, aprobación y libro público. Ver [`api/README.md`](api/README.md). |
| `frontend/` | Interfaz web (React y Tailwind). |
| `contracts/meta/` | Contrato Soroban propio del primer prototipo: una sola meta que libera todo al cumplirse. |

## Dónde está publicado

| Parte | Dirección | Dónde corre |
|---|---|---|
| Página | <https://semillero-de-metas.vercel.app> | Vercel, como sitio estático |
| Servicio | <https://semillero-de-metas.vercel.app/estado> | Google Cloud Run; la página le pasa las consultas |
| Video de la demo | <https://semillero-de-metas.vercel.app/video> | Vercel, junto a la página |

El servicio publicado corre en **testnet** y a escala 1:100 (`ESCALA_TESTNET=0.01`): cada aporte hace
una transacción real en Stellar testnet, pero mueve una centésima del monto, así que se puede probar
muchas veces con poco USDC de prueba. El recibo trae el enlace a la transacción.

- **Servicio:** se publica solo con cada cambio en `api/` (`.github/workflows/publicar-servicio.yml`,
  imagen `api/Dockerfile.cloudrun`). Se apaga cuando nadie entra. Los secretos salen de Doppler al
  arrancar; el libro, las evidencias y las cuentas de prueba viven en una carpeta de Google que dura.
- **Página:** se publica sola con cada cambio en `frontend/` (`.github/workflows/publicar-pagina.yml`).
- `deploy/` es la forma anterior, en un VPS. Ya no se usa.
- El acceso de la fundación y del verificador sigue abierto, como en la demo: no es un despliegue
  para dinero real.

## Contratos en Stellar testnet

| Qué | Identificador | Estado |
|---|---|---|
| Escrow de la campaña «Regreso a clases: útiles para tres niños» | [`CCZYJFONXW6VAS6HTWJIJPJXLFFK3JRKCZRGHUXVOOKAVOCULE37LFID`](https://stellar.expert/explorer/testnet/contract/CCZYJFONXW6VAS6HTWJIJPJXLFFK3JRKCZRGHUXVOOKAVOCULE37LFID) | Desplegado. Primer hito liberado; los otros dos esperan aportes. |
| Escrow de la campaña «Huerta escolar para el colegio», a escala 1:100 | [`CAIZMTW6JDLPOII3FZSLEHK6H66YB7PJVFYR4U4RXB2NTMHPQISAU7HM`](https://stellar.expert/explorer/testnet/contract/CAIZMTW6JDLPOII3FZSLEHK6H66YB7PJVFYR4U4RXB2NTMHPQISAU7HM) | Desplegado. Recibe los aportes que se hacen desde la página publicada. |
| Contrato propio `contracts/meta/` | wasm `7b73a2effd5c926f5aab6ea0f1fcd9703ce11f27b2ac03426bcb7b24ea287949` | Código subido a testnet; sin ninguna instancia desplegada. |

### Escrow de la campaña

Cada campaña que la fundación crea con el servicio en modo testnet despliega su propio contrato de
escrow de [Trustless Work](https://docs.trustlesswork.com): un contrato por campaña, con los hitos y
sus montos fijos. Guarda USDC de prueba de Circle. El de la campaña de demostración ya hizo el
recorrido completo de su primer hito, y cada paso es una transacción que cualquiera puede abrir:

| Paso | Quién firma | Transacción |
|---|---|---|
| Creación del escrow con sus tres hitos | Plataforma | [`1c933d3e…`](https://stellar.expert/explorer/testnet/tx/1c933d3e1272548fb38c98c57558e977dfff239f7487fe080dcc977519da4a65) |
| Depósito del primer aporte | Plataforma (cuenta puente) | [`21991d84…`](https://stellar.expert/explorer/testnet/tx/21991d84a72eac32c7d88f3d49a289f88a5386da1cec70b5991c2461e3629398) |
| Depósito del segundo aporte | Plataforma (cuenta puente) | [`e09db7d2…`](https://stellar.expert/explorer/testnet/tx/e09db7d244165d716af1b1375ce40f6a5e2d1248ce465a4392527a03235ac1be) |
| Evidencia del hito 1: el hash del archivo queda en el contrato | Fundación | [`02e43d77…`](https://stellar.expert/explorer/testnet/tx/02e43d77df00c99eb15a71794ecc4c16204b01603141f1fd23211d1699999cd8) |
| Aprobación del hito 1 | Verificador | [`d0bdde55…`](https://stellar.expert/explorer/testnet/tx/d0bdde551d022ae615337912cf66c7817fcf8bc91d45109ec62f48595281d953) |
| Liberación del hito 1 a la fundación: 12,4625 USDC, tras la comisión de 0,3 % | Plataforma | [`b316f1c6…`](https://stellar.expert/explorer/testnet/tx/b316f1c612a545bec7fccd955b143c94ca574bcac2084ddea12ebddd0a9a9ca1) |

Las tres cuentas son de prueba y las firma el servicio:

| Rol | Cuenta |
|---|---|
| Plataforma y cuenta puente | `GDE62K5MGPLCLW25CJNHV3BDQ762IF3SNNVZ4VMRZFKHWRAWWB7MTH32` |
| Fundación | `GA2QFERVVGJCT6MMA6NRRIKJOCC5JSHLGI3TGQFATECJLHK6DYXHCMXP` |
| Verificador | `GC3EQO6XWEVCZQBLBNU5HUASFO2UFXRURUVBEJURSX44EKGS7UOHMSFM` |

Con el servicio corriendo en testnet, `GET /campanas/:id/cadena` lee el contrato en la red y lo
compara con el libro del servicio: saldo retenido y qué hitos están liberados. Las campañas de prueba
del modo simulado no crean contratos.

## Contrato propio (`contracts/meta/`)

Retiene aportes en un token y los entrega a la fundación cuando un verificador reporta que la meta se
cumplió (misma mecánica que los 130 commits del evento). El flujo por hitos de arriba no lo usa.

Su código está subido a testnet ([transacción](https://stellar.expert/explorer/testnet/tx/32ae357513d5263b11df55353ab8769991fcc91593424e4002bb2b825c150bf8)),
pero no se desplegó ninguna instancia: no hay un contrato de este tipo recibiendo aportes.

| Función | Quién | Qué hace |
|---|---|---|
| `__constructor(verificador, fundacion, token, meta)` | despliegue | configura el contrato |
| `aportar(donante, monto)` | donante | deposita en el contrato |
| `reportar(progreso)` | verificador | guarda el progreso; si `progreso >= meta`, libera todo a la fundación |
| `estado()` | cualquiera | `(progreso, meta, saldo, liberado)` |

```bash
cargo test
rustup target add wasm32v1-none
stellar contract build
stellar contract deploy --wasm target/wasm32v1-none/release/meta.wasm --source <cuenta> --network testnet \
  -- --verificador <G...> --fundacion <G...> --token <C... SAC de XLM o USDC> --meta 130
```
