---
name: release-deploy-notify
description: Build a tagged release, publish the container, deploy it to the ginnugagap K3s cluster, verify health, and notify the user through Bifrost.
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
6. Notify the user through their Bifrost hub (inbox + phone) once the version is really live.

## Notification

Use the `bifrost-notify` MCP tool (`notify`) or its CLI; the hub URL and a producer token are
already on the machine (`~/.config/bifrost-notify/notify.env`): never ask for them or print them.

```bash
bifrost-notify -s ok -c deploy -p reorganizer -H ginnugagap --tag deploy:reorganizer:<version> \
  -t "reorganizer <version> desplegado" "<imagen, estado de Argo y health; qué trae la versión>"
```

Include the deployed version, the cluster and the verification result. Message rules: Bifrost's
`notify/bifrost_notify/GUIDELINES.md` (Spanish, plain text, one notification per release). If the
command is missing on the machine, say so to the user instead of notifying another way.
