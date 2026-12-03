# Referencia: colección de Postman

Parte de la base del harness (AGENTS.md §12). Plantilla: `harness/skills/nest-base/templates/postman/collection.postman_collection.json`.

## Un solo archivo

```
postman/<nombre-proyecto>.postman_collection.json
```

- `<nombre-proyecto>` es el `name` de `package.json`, y es también `info.name`. Formato Postman Collection v2.1.
- Las variables viven en la colección: `baseUrl` (`http://localhost:3000`), `iamEmail` e `iamPassword` (**siempre vacías**). Para otro ambiente, cambia `baseUrl` en tu Postman o crea ahí tu entorno.

## Carpetas

```
<nombre-proyecto>
├── Health
├── Auth                 ← solo si el proyecto tiene login
│   └── Login
└── <cliente>
    └── <modulo>
        └── <reporte>    ← una request por endpoint
```

Las carpetas usan los nombres de `src/modules/<cliente>/<modulo>/`. La request lleva el título del reporte en `FRONT.md`.

## Request por endpoint

```json
{
  "name": "Resumen de cartera",
  "request": {
    "method": "GET",
    "url": "{{baseUrl}}/api/v1/cartera/resumen?desde=2026-01-01&page=1"
  }
}
```

- Siempre `{{baseUrl}}`, nunca el host escrito a mano.
- Incluye los query params con un valor de ejemplo válido.

## Login

```json
{
  "name": "Login",
  "request": {
    "method": "POST",
    "header": [{ "key": "Content-Type", "value": "application/json" }],
    "body": { "mode": "raw", "raw": "{ \"email\": \"{{iamEmail}}\", \"password\": \"{{iamPassword}}\" }" },
    "url": "{{baseUrl}}/api/v1/auth/login"
  }
}
```

La sesión queda en cookies que Postman reenvía solo. Sin headers `Authorization`.

## Sin secretos

El repo nunca lleva contraseñas, tokens ni cookies: `iamEmail` e `iamPassword` van vacías y cada persona escribe sus credenciales en el *current value* de su Postman. `init.sh` lo verifica (`postman.secrets`).

## Verificación (`init.sh`)

| Check | Qué advierte |
|---|---|
| `postman.collection` | falta la colección, hay más de una, el nombre no coincide con `package.json` o el JSON no es válido |
| `postman.secrets` | variables de credenciales con valor, o `Bearer` / JWT escritos en la colección |

## Migrar una colección existente

Renombra `postman/arness-back.postman_collection.json` a `postman/<nombre-proyecto>.postman_collection.json`, ajusta `info.name` y deja vacías las variables de credenciales.
