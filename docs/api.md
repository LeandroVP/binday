# API reference

The HTTPS API of binday's backend ([ADR-0008](adr/0008-api-and-security.md)). Region europe-west6, JSON bodies, UTF-8. Implemented in `functions/src/handler.ts`; request and response schemas in `shared/src/api.ts`.

## Authentication

Every endpoint except `GET /v1/health` needs both headers:

| Header | Value |
|---|---|
| `X-Firebase-AppCheck` | App Check token (Play Integrity): proves a genuine app on a genuine device |
| `Authorization` | `Bearer <Firebase ID token>` of the app's anonymous user |

A missing or invalid header gives `401 {"error":"unauthorized"}`; the response never says which part failed. The installation ID is the verified user ID, so a caller can only ever read or change its own installation.

## Endpoints

### `PUT /v1/installation`

Creates or updates the caller's installation. Idempotent; the app sends it after every settings change and at most once a day on start (it refreshes the push token and `lastSeenAt`).

```json
{
  "fcmToken": "…",
  "providerId": "basel",
  "zone": "B",
  "wasteTypes": ["household", "paper"],
  "rules": [
    { "wasteType": "paper", "offsetDays": 1, "time": "19:00" },
    { "wasteType": "paper", "offsetDays": 0, "time": "07:00" }
  ],
  "language": "de",
  "appVersion": "1.0.0"
}
```

| Field | Rules |
|---|---|
| `fcmToken` | 20 to 4096 characters from `A-Z a-z 0-9 _ : -` |
| `providerId` | `basel` |
| `zone` | 1 to 8 characters `A-Z 0-9` |
| `wasteTypes` | 1 to 7 distinct values of `household`, `paper`, `green`, `metal`, `bulky`, `inert`, `chipping` |
| `rules[].wasteType` | One of the selected `wasteTypes` |
| `rules[].offsetDays` | `0`, `1`, `2` or `7` |
| `rules[].time` | `HH:MM`, 24 hours, Swiss time |
| `rules` | No duplicates; at most 10 per waste type; may be empty |
| `language` | `de` or `en` |
| `appVersion` | 1 to 32 characters `A-Z a-z 0-9 . + -` |

Unknown fields are rejected. Responses: `200 {"status":"ok"}`, `400` (see below), `401`, `429`.

### `DELETE /v1/installation`

"Delete my data": removes the installation, its rate-limit counters and the anonymous user. Idempotent. `204` without a body. The caller's token stops working immediately.

### `GET /v1/zones/{providerId}/{zone}`

Collection dates of a zone, as stored by the daily data job.

```json
{
  "providerId": "basel",
  "zone": "B",
  "coverageUntil": "2026-12-31",
  "wasteTypes": ["household", "paper"],
  "pickups": [{ "date": "2026-12-16", "type": "paper", "source": "open-data" }]
}
```

`404 {"error":"not_found"}` for an unknown provider or zone and for malformed paths.

### `GET /v1/health`

No authentication. `200 {"status":"ok","region":"europe-west6","version":"…"}`; used as the smoke test after each deployment.

## Errors

| Status | Body | Meaning |
|---|---|---|
| 400 | `{"error":"invalid_input","issues":[{"path":"rules.0.time","message":"…"}]}` | Body failed validation. At most 10 issues; they name the field, never echo the submitted value. |
| 401 | `{"error":"unauthorized"}` | Missing or invalid tokens |
| 404 | `{"error":"not_found"}` | Unknown path, zone or provider |
| 405 | `{"error":"method_not_allowed"}` plus `Allow` header | Wrong method for the path |
| 429 | `{"error":"rate_limited"}` plus `Retry-After` (seconds) | Limit exceeded |
| 500 | `{"error":"internal"}` | Server problem; details are only in the logs |

## Limits per installation

| Requests | Limit |
|---|---|
| `PUT` and `DELETE /v1/installation` | 30 per hour |
| `GET /v1/zones/…` | 120 per hour |

Every authenticated request counts, including invalid ones. All responses carry `Cache-Control: no-store`.
