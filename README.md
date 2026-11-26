# whoop-webhook-relay

A tiny Node.js service that receives [WHOOP webhooks](https://developer.whoop.com/docs/developing/webhooks/), verifies the request signature, and forwards a small JSON payload to a Grok Bot routine webhook.

## Endpoints

- `GET /` — health check; returns `200 ok`. This also wakes a Render free instance after it has spun down.
- `POST /whoop/webhook` — WHOOP webhook receiver. Invalid signatures receive `401`. Valid requests receive `200` immediately, then the event is forwarded asynchronously.

## Signature verification

WHOOP signs each request with the app client secret:

`X-WHOOP-Signature = base64(HMAC-SHA256(client_secret, X-WHOOP-Signature-Timestamp + rawBody))`

The relay uses the raw request body and the timestamp header exactly as received.

## Forwarded payload

```json
{
  "source": "whoop",
  "type": "sleep.updated",
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "user_id": 456,
  "trace_id": "e369c784-5100-49e8-8098-75d35c47b31b"
}
```

The routine request is a JSON `POST` with `Authorization: Bearer <ROUTINE_WEBHOOK_SECRET>`.

## Environment variables

| Name | Required | Purpose |
| --- | --- | --- |
| `WHOOP_CLIENT_SECRET` | yes | WHOOP app client secret, used only to verify webhook signatures |
| `ROUTINE_WEBHOOK_URL` | yes | Grok Bot routine webhook URL |
| `ROUTINE_WEBHOOK_SECRET` | yes | Bearer token for the routine webhook |
| `PORT` | no | Listen port. Render sets this automatically |

## Local run

```bash
node test.js
PORT=3000 WHOOP_CLIENT_SECRET=... ROUTINE_WEBHOOK_URL=... ROUTINE_WEBHOOK_SECRET=... node server.js
```

## WHOOP dashboard

Register this webhook URL in the WHOOP developer app, using webhook model version v2:

`https://<service>.onrender.com/whoop/webhook`
