# Hub API contract (MVP)

Owner: Builder A (`src/`). Builder B (`public/`) builds against this. A change to it is agreed between A and B
and recorded here first.

Every route except `/healthz` needs a principal: Easy Auth's `X-MS-CLIENT-PRINCIPAL` in App Service, or
`HUB_DEV_PRINCIPAL` locally (see plan step 2). With no principal, the route returns `401 {"error":"unauthenticated"}`.

| Route | Returns |
|---|---|
| `GET /api/me` | `{"name": string, "roles": string[], "isAdmin": boolean}` |
| `GET /api/tools` | `{"tools": [ <registry entry> & {"available": boolean} ]}`, in registry order |
| `GET /api/health` | `{"health": { "<id>": {"state": "live"\|"asleep"\|"down"\|"unmonitored", "status": <registry status>, "monitored": boolean, "label": string\|null, "checkedAt": ISO string} }}` |
| `GET /api/announcements` | `{"items": [{"tag": string, "title": string, "body": string, "date": "YYYY-MM-DD"}]}`, newest first, parsed from `content/announcements.md`: one `## YYYY-MM-DD \| Tag \| Title` heading per item (`·` also accepted), body until the next `## `; text before the first heading and `<!-- -->` comments are ignored |
| `GET /api/registry-report` | Admin (`Hub.Admin`) only, otherwise 403. Returns `{"entries": number, "schema": {"ok": boolean, "errors": string[]}, "health": <as /api/health>}` |
| `GET /bar.js` | The platform bar as a standalone script (Builder B writes `public/bar.js`) |
| `GET /healthz` | `200 ok`. Unauthenticated, for App Service's own health probe only. Reveals nothing. |
| anything else | A static file from `public/`, or `public/index.html` for a path with no dot (single-page fallback). Traversal outside `public/` returns 404. |

## Registry entry (from `registry/tools.json`)

```json
{
  "id": "pipelearn",
  "name": "PipeLearn",
  "category": "learning",
  "summary": "Pipeline-integrity training and self-assessment",
  "launch": {"type": "web", "url": "https://example.invalid/pipelearn"},
  "role": "Hub.PipeLearn.User",
  "health": {"source": "none"},
  "status": "live",
  "owner": "Training lead",
  "ownerContact": "owner-tbc@example.invalid",
  "icon": {"letter": "P", "colour": "#00B0BE"}
}
```

- `category` is one of `integrity`, `learning`, `projects` or `utilities`.
- `launch.type` is `web`, `desktop` or `rag-ask`.
  - `desktop` entries add `version` and `published` (YYYY-MM-DD).
  - `rag-ask` entries add `launch.url`, the Rapid RAG base URL.
- `status` is one of `live`, `pilot`, `prototype` or `retired`.

## Local development

Run `node src/server.mjs`. The port comes from `PORT`, defaulting to 8080. Set `HUB_DEV_PRINCIPAL` to a
comma-separated list of roles, for example `Hub.Admin,Hub.PipeLearn.User`. The dev user's name is
"Dev User".
