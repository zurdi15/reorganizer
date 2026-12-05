---
name: release-deploy-notify
description: Build a tagged release, publish the container, deploy it to the ginnugagap K3s cluster, verify health, and notify Telegram.
---

# Release, deploy, and notify

Use this skill when the user asks to release and deploy Reorganizer to ginnugagap.

## Preconditions

- Worktree changes must belong to the requested release; stop on unrelated conflicting changes.
- Run the repository's focused tests and `cd frontend && npm run build`.
- Confirm `kubectl` is using the `ginnugagap` context.
- Do not print or log secret values.

## Procedure

1. Select the next semantic version from the latest tag and update any repository version metadata that is intentionally versioned.
2. Commit the release changes with the repository's normal commit style and include the Copilot co-author trailer.
3. Create and push a `v<version>` tag. The GitHub release workflow publishes `ghcr.io/zurdi15/reorganizer:<version>` and `:latest`.
4. Update `k8s/apps/reorganizer/deployment.yaml` in `zurdi15/ginnugagap` to the new immutable image tag and push that change. Argo CD owns the cluster resources; do not make an unmanaged `kubectl edit`.
5. Wait for the Argo CD application `reorganizer` to report `Synced` and `Healthy`, then verify the deployment rollout and `/api/v1/health` through the public ingress.
6. Send a concise Telegram notification using the `admin/telegram-bot-secrets` keys `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID`. Read them only into process environment variables and never echo them.

## Telegram notification

Use the cluster secret without exposing it:

```bash
TOKEN="$(kubectl -n admin get secret telegram-bot-secrets -o jsonpath='{.data.TELEGRAM_BOT_TOKEN}' | base64 -d)"
CHAT_ID="$(kubectl -n admin get secret telegram-bot-secrets -o jsonpath='{.data.TELEGRAM_CHAT_ID}' | base64 -d)"
curl --fail-with-body --silent --show-error \
  --data-urlencode "chat_id=${CHAT_ID}" \
  --data-urlencode "text=..." \
  "https://api.telegram.org/bot${TOKEN}/sendMessage" >/dev/null
unset TOKEN CHAT_ID
```

Include the project, deployed version, cluster, and verification result in the message.
