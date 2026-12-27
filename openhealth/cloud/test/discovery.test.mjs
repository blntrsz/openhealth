import test from "node:test";
import assert from "node:assert/strict";
import {
  authorizationServerMetadataUrl,
  checkOAuth,
  isCloudflareAccessHost,
  isTrustedUrl,
  parseBearerChallenge,
  protectedResourceMetadataUrl,
} from "../scripts/check-oauth.mjs";

const MCP_URL = "https://health.example/mcp";
const AS_URL = "https://team.cloudflareaccess.com";
const PRM_URL = "https://health.example/.well-known/cloudflare-access-protected-resource/mcp";

function json(value, status = 200, headers = {}) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

function authorizationMetadata(overrides = {}) {
  return {
    issuer: AS_URL,
    authorization_endpoint: AS_URL + "/cdn-cgi/access/oauth/authorization",
    token_endpoint: AS_URL + "/cdn-cgi/access/oauth/token",
    registration_endpoint: AS_URL + "/cdn-cgi/access/oauth/registration",
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    ...overrides,
  };
}

function protectedMetadata(overrides = {}) {
  return {
    resource: MCP_URL,
    protected: true,
    team_domain: "team.cloudflareaccess.com",
    authorization_servers: [AS_URL],
    ...overrides,
  };
}

test("discovery URL helpers insert well-known paths per RFC", () => {
  assert.equal(
    protectedResourceMetadataUrl("https://example.com/mcp"),
    "https://example.com/.well-known/oauth-protected-resource/mcp",
  );
  assert.equal(
    protectedResourceMetadataUrl("https://example.com/"),
    "https://example.com/.well-known/oauth-protected-resource",
  );
  assert.equal(
    authorizationServerMetadataUrl("https://example.com"),
    "https://example.com/.well-known/oauth-authorization-server",
  );
  assert.equal(
    authorizationServerMetadataUrl("https://example.com/tenant/"),
    "https://example.com/.well-known/oauth-authorization-server/tenant",
  );
});

test("trusted links stay on the origin or Cloudflare Access", () => {
  assert.equal(isTrustedUrl("https://health.example/a", MCP_URL), true);
  assert.equal(isTrustedUrl("/relative", MCP_URL), true);
  assert.equal(isTrustedUrl("https://team.cloudflareaccess.com/meta", MCP_URL), true);
  assert.equal(isCloudflareAccessHost("cloudflareaccess.com"), false);
  assert.equal(isTrustedUrl("https://cloudflareaccess.com/meta", MCP_URL), false);
  assert.equal(isTrustedUrl("https://evil.example/meta", MCP_URL), false);
  assert.equal(isTrustedUrl("https://team.cloudflareaccess.com.evil/meta", MCP_URL), false);
  assert.equal(isTrustedUrl("https://evilcloudflareaccess.com/meta", MCP_URL), false);
  assert.equal(isTrustedUrl("http://team.cloudflareaccess.com/meta", MCP_URL), false);
  assert.equal(isTrustedUrl("https://user@team.cloudflareaccess.com/meta", MCP_URL), false);
});

test("parses quoted Bearer resource_metadata", () => {
  assert.deepEqual(
    parseBearerChallenge(`Bearer realm="OAuth", error="invalid_token", resource_metadata="${PRM_URL}"`),
    { realm: "OAuth", error: "invalid_token", resource_metadata: PRM_URL },
  );
  assert.equal(parseBearerChallenge("Basic realm=\"x\""), null);
});

test("checks the complete discovery flow without calling registration", async () => {
  const calls = [];
  const fetch = async (url, init = {}) => {
    calls.push({ url, method: init.method, init });
    if (url === MCP_URL) {
      return json({ error: "invalid_token" }, 401, {
        "WWW-Authenticate":
          `Bearer realm="OAuth", error="invalid_token", resource_metadata="${PRM_URL}"`,
      });
    }
    if (url === PRM_URL) return json(protectedMetadata());
    if (url === AS_URL + "/.well-known/oauth-authorization-server") {
      return json(authorizationMetadata());
    }
    throw new Error("unexpected fetch " + url);
  };

  const result = await checkOAuth(MCP_URL, { fetch });
  assert.deepEqual(calls.map((call) => call.method), ["POST", "GET", "GET"]);
  assert.equal(calls[0].init.credentials, "omit");
  assert.equal(calls[0].init.redirect, "manual");
  const initializeBody = JSON.parse(calls[0].init.body);
  assert.equal(initializeBody.method, "initialize");
  assert.equal(result.challengeStatus, 401);
  assert.equal(result.protectedResourceMetadataUrl, PRM_URL);
  assert.equal(result.issuer, AS_URL);
  assert.deepEqual(result.codeChallengeMethodsSupported, ["S256"]);
  assert.equal(result.registrationEndpoint, AS_URL + "/cdn-cgi/access/oauth/registration");
  assert.equal(calls.some((call) => call.url.includes("registration")), false);
});

test("falls back to RFC 9728 and handles an issuer path per RFC 8414", async () => {
  const issuer = "https://health.example/auth/tenant";
  const asMetadataUrl = "https://health.example/.well-known/oauth-authorization-server/auth/tenant";
  const calls = [];
  const fetch = async (url) => {
    calls.push(url);
    if (url === MCP_URL) {
      return json({ error: "invalid_token" }, 401, {
        "WWW-Authenticate": 'Bearer realm="OAuth"',
      });
    }
    if (url === "https://health.example/.well-known/oauth-protected-resource/mcp") {
      return json({ resource: MCP_URL, authorization_servers: [issuer] });
    }
    if (url === asMetadataUrl) {
      return json(authorizationMetadata({
        issuer,
        authorization_endpoint: "https://health.example/auth/authorize",
        token_endpoint: "https://health.example/auth/token",
        registration_endpoint: "https://health.example/auth/register",
      }));
    }
    throw new Error("unexpected fetch " + url);
  };

  const result = await checkOAuth(MCP_URL, { fetch });
  assert.equal(result.protectedResourceMetadataUrl, "https://health.example/.well-known/oauth-protected-resource/mcp");
  assert.equal(result.authorizationServerMetadataUrl, asMetadataUrl);
  assert.equal(result.issuer, issuer);
  assert.equal(calls.length, 3);
});

test("never fetches untrusted metadata links or follows redirects", async () => {
  const untrustedCalls = [];
  await assert.rejects(
    checkOAuth(MCP_URL, {
      fetch: async (url) => {
        untrustedCalls.push(url);
        return json({}, 401, {
          "WWW-Authenticate": 'Bearer resource_metadata="https://evil.example/prm"',
        });
      },
    }),
    /untrusted/,
  );
  assert.deepEqual(untrustedCalls, [MCP_URL]);

  const redirectCalls = [];
  await assert.rejects(
    checkOAuth(MCP_URL, {
      fetch: async (url) => {
        redirectCalls.push(url);
        if (url === MCP_URL) return json({}, 302, { Location: MCP_URL });
        throw new Error("unexpected fetch " + url);
      },
    }),
    /must not redirect/,
  );
  assert.deepEqual(redirectCalls, [MCP_URL]);

  const metadataRedirectCalls = [];
  await assert.rejects(
    checkOAuth(MCP_URL, {
      fetch: async (url) => {
        metadataRedirectCalls.push(url);
        if (url === MCP_URL) {
          return json({}, 401, {
            "WWW-Authenticate": `Bearer resource_metadata="${PRM_URL}"`,
          });
        }
        if (url === PRM_URL) return json({}, 302, { Location: "https://evil.example/prm" });
        throw new Error("unexpected fetch " + url);
      },
    }),
    /untrusted URL/,
  );
  assert.deepEqual(metadataRedirectCalls, [MCP_URL, PRM_URL]);
});

test("rejects mismatched or incomplete metadata", async (t) => {
  async function run(prm, as = authorizationMetadata()) {
    return await checkOAuth(MCP_URL, {
      fetch: async (url) => {
        if (url === MCP_URL) {
          return json({}, 401, {
            "WWW-Authenticate": `Bearer resource_metadata="${PRM_URL}"`,
          });
        }
        if (url === PRM_URL) return json(prm);
        if (url === AS_URL + "/.well-known/oauth-authorization-server") return json(as);
        throw new Error("unexpected fetch " + url);
      },
    });
  }

  await t.test("wrong protected resource", async () => {
    await assert.rejects(run(protectedMetadata({ resource: "https://health.example/other" })), /resource mismatch/);
  });
  await t.test("untrusted issuer", async () => {
    await assert.rejects(run(protectedMetadata({ authorization_servers: ["https://evil.example"] })), /untrusted authorization server/);
  });
  await t.test("team domain mismatch", async () => {
    await assert.rejects(run(protectedMetadata({ team_domain: "other.cloudflareaccess.com" })), /team_domain/);
  });
  await t.test("issuer mismatch", async () => {
    await assert.rejects(run(protectedMetadata(), authorizationMetadata({ issuer: "https://other.cloudflareaccess.com" })), /issuer mismatch/);
  });
  for (const field of ["authorization_endpoint", "token_endpoint"]) {
    await t.test("cross-team " + field, async () => {
      const as = authorizationMetadata({ [field]: "https://other.cloudflareaccess.com/endpoint" });
      await assert.rejects(run(protectedMetadata(), as), new RegExp(field));
    });
  }
  await t.test("missing S256", async () => {
    await assert.rejects(run(protectedMetadata(), authorizationMetadata({ code_challenge_methods_supported: ["plain"] })), /S256/);
  });
  await t.test("missing registration endpoint", async () => {
    const as = authorizationMetadata();
    delete as.registration_endpoint;
    await assert.rejects(run(protectedMetadata(), as), /registration_endpoint/);
  });
  await t.test("untrusted registration endpoint", async () => {
    await assert.rejects(run(protectedMetadata(), authorizationMetadata({ registration_endpoint: "https://evil.example/register" })), /registration_endpoint/);
  });
});

test("discovery limits metadata to the expected issuer and byte budget", async () => {
  const challenge = () => json({}, 401, {
    "WWW-Authenticate": `Bearer resource_metadata="${PRM_URL}", Basic resource_metadata="ignored"`,
  });
  const fetch = async url => {
    if (url === MCP_URL) return challenge();
    if (url === PRM_URL) return Response.redirect("https://health.example/redirect");
    if (url.endsWith("/redirect")) return json(protectedMetadata());
    return json(authorizationMetadata());
  };
  assert.equal((await checkOAuth(MCP_URL, { fetch, expectedIssuer: AS_URL })).issuer, AS_URL);
  await assert.rejects(checkOAuth(MCP_URL, { fetch, expectedIssuer: "https://other.cloudflareaccess.com" }), /unexpected issuer/);
  await assert.rejects(checkOAuth("http://health.example/mcp", { fetch }), /https/);
  await assert.rejects(checkOAuth(MCP_URL, {
    fetch: async url => url === MCP_URL ? challenge() : json({ text: "é".repeat(33000) }),
  }), /too large/);
  await assert.rejects(checkOAuth(MCP_URL, {
    fetch: async () => json({}, 401, { "WWW-Authenticate": 'Bearer resource_metadata=""' }),
  }), /empty/);
});