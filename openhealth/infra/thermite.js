import { accountId, zoneId, hostname, teamName, email } from "./target.js"

const cf = thermite.plugin("github.com/anomalyco/thermite/plugins/cloudflare@0f81cd2ea4464002ad8dccd27aee63a3dc205742", { accountId })
const app = cf.access.Application("dashboard", {
  name: "OpenHealth", type: "self_hosted", domain: hostname, sessionDuration: "8h",
})
const owner = cf.access.ApplicationPolicy("owner", {
  appId: app.id, name: "Dashboard owner", decision: "allow",
  include: [{ email: { email } }], sessionDuration: "8h",
})
const tunnel = cf.tunnels.Tunnel("origin", { name: "openhealth", configSrc: "cloudflare" })
const ingress = cf.tunnels.Config("dashboard", {
  tunnelId: tunnel.id,
  ingress: [{
    hostname, service: "http://127.0.0.1:8787",
    originRequest: {
      httpHostHeader: "127.0.0.1:8787",
      access: { required: true, teamName, audTag: [app.aud] },
    },
  }],
  catchAll: "http_status:404",
}, { dependsOn: [owner] })
cf.dns.Record("dashboard", {
  zoneId, name: hostname, type: "CNAME", content: tunnel.cname, proxied: true,
}, { dependsOn: [ingress] })

export const dashboard = `https://${hostname}`
export const tunnelId = tunnel.id
