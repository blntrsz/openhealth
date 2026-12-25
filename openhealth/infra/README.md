# Private local dashboard ingress on Cloudflare

This folder holds the optional **local-host** Tunnel stack. The multi-tenant Durable Objects deployment lives in [`../cloud/README.md`](../cloud/README.md); these two stacks are independent. Both `infra/` and `cloud/` are inside `openhealth/`, beside the workspace `.gitignore`.

[OpenHealth web](../../README.md#web-dashboard) runs on the same host as the local SQLite file. Thermite provisions a self-hosted Cloudflare Access application, a single-email allow policy, a remotely managed Cloudflare Tunnel, its ingress configuration, and a proxied DNS record. The connector checks the Access token audience before forwarding to `127.0.0.1:8787`. All other hostnames get a 404.

The host and connector must stay running. The SQLite file stays on the host. Cloudflare terminates HTTPS and handles the health data in transit. Confirm this is appropriate before using personal data. Local processes on the host can access the dashboard directly. Restrict host access; avoid shared hosts, public port forwarding and additional tunnels. The stdio MCP server stays local. It continues to write to the same file and has no network authentication.

## Provision

1. Use a Cloudflare account with Zero Trust configured, an active zone, an unused hostname and a working Access identity provider for the owner's email. Check for existing overlapping Access applications and policies. Configure an account-scoped `CLOUDFLARE_API_TOKEN` via your secret manager with Access applications/policies and Tunnel edit permissions, plus zone read and DNS edit for the target zone. Keep it out of Git and the runtime services.
2. Install [Thermite v0.0.7](https://github.com/anomalyco/thermite/releases/tag/v0.0.7). From `infra/`, copy `target.example.js` to `target.js` and set all five values. `teamName` is the prefix of `<teamName>.cloudflareaccess.com`. Keep `target.js` and `.thermite/` private. The lockfile pins the plugin; the local state and its encryption keys need a secure backup.
3. Review the plan before applying. Start with the dashboard's sample mode.

```sh
umask 077
thermite lock
thermite stage ls
# First use on this state backend only:
thermite stage new production
thermite plan --stage production
thermite apply --stage production
```

The expected initial plan creates five resources. Stop on diagnostics or unexpected existing resources. An absent Access audience must prevent tunnel configuration. Never disable token validation to work around an error.

## Connect the host

Install [cloudflared](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/) with `--token-file` support. From the `openhealth` tunnel in Cloudflare Zero Trust, save the tunnel token alone in a private file outside this repository (mode `0600`). This is separate from the provisioning API token.

```sh
cloudflared tunnel run --token-file "$HOME/.config/openhealth/tunnel-token"
```

Run the connector and Blood web server under a supervisor on the same machine. The dashboard reads `OPENHEALTH_PUBLIC` if started outside the Blood workspace. Keep the two services' credentials separate.

Verify that an unauthenticated request to the HTTPS hostname receives an Access login or denial, including `POST /api/view`. Check that another identity is denied and the designated owner can see sample data. Only then restart the web server with `OPENHEALTH_DB` and `OPENHEALTH_PERSON` set. Confirm that the data source says **My records**. The app does not cache health responses. Disable any Cloudflare rules that override `no-store`.

## Maintenance

Run `thermite refresh --check --stage production` to inspect drift. For teardown, stop the connector first, then run `thermite destroy --stage production` from the same private state directory. This removes the managed Cloudflare resources. It leaves local health history intact.
