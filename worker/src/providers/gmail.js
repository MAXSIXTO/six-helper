// Gmail API adapter (OAuth2 refresh token, scope gmail.send).
// Free with a normal Gmail account. Secrets: GMAIL_CLIENT_ID,
// GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN, GMAIL_SENDER (optional).

let tokenCache = { value: null, expiresAt: 0 };

async function accessToken(env) {
  const now = Date.now();
  if (tokenCache.value && now < tokenCache.expiresAt - 30_000) return tokenCache.value;

  const required = ["GMAIL_CLIENT_ID", "GMAIL_CLIENT_SECRET", "GMAIL_REFRESH_TOKEN"];
  const missing = required.filter((name) => !env[name]);
  if (missing.length) throw new Error(`gmail secrets missing: ${missing.join(", ")}`);

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.GMAIL_CLIENT_ID,
      client_secret: env.GMAIL_CLIENT_SECRET,
      refresh_token: env.GMAIL_REFRESH_TOKEN,
      grant_type: "refresh_token"
    })
  });

  const body = await response.text();
  if (!response.ok) throw new Error(`gmail token ${response.status}: ${body.slice(0, 300)}`);

  const parsed = JSON.parse(body);
  tokenCache = {
    value: parsed.access_token,
    expiresAt: now + (parsed.expires_in || 3600) * 1000
  };
  return tokenCache.value;
}

export function gmailProvider(env) {
  return {
    name: "gmail",
    async send(message) {
      const token = await accessToken(env);
      const from = String(env.GMAIL_SENDER || message.from).replace(/^.*<|>$/g, "");
      const raw = buildMime(message, from);

      const response = await fetch(
        "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({ raw })
        }
      );

      const body = await response.text();
      if (!response.ok) throw new Error(`gmail send ${response.status}: ${body.slice(0, 300)}`);
      const parsed = JSON.parse(body);
      return { id: parsed.id || null };
    }
  };
}

function buildMime(message, fromAddress) {
  const boundary = `six-${Date.now().toString(36)}`;
  const headers = [
    `From: ${message.from}`,
    `To: ${message.to}`,
    `Subject: ${encodeHeader(message.subject)}`,
    `Date: ${new Date().toUTCString()}`,
    `Reply-To: ${message.replyTo}`,
    "MIME-Version: 1.0",
    ...Object.entries(message.headers || {}).map(([key, value]) => `${key}: ${value}`),
    `Content-Type: multipart/alternative; boundary="${boundary}"`
  ];

  const parts = [
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    wrapBase64(toBase64(message.text)),
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    wrapBase64(toBase64(message.html)),
    `--${boundary}--`,
    ""
  ];

  return toBase64Url([...headers, "", ...parts].join("\r\n"));
}

function encodeHeader(value) {
  if (/^[\x20-\x7E]*$/.test(value)) return value;
  return `=?UTF-8?B?${toBase64(value)}?=`;
}

function toBase64(value) {
  return btoa(unescape(encodeURIComponent(String(value))));
}

function wrapBase64(value) {
  return value.replace(/(.{76})/g, "$1\r\n");
}

function toBase64Url(value) {
  return toBase64(value).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
