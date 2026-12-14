// Every email goes through this one function. The provider is one env value
// (MAIL_PROVIDER: resend | gmail | capture), defaulting to Resend.
import { getProvider } from "./providers/index.js";

export async function sendMail(message, env = {}) {
  if (!message || !message.to) throw new Error("sendMail: no recipient");
  const provider = getProvider(env);
  const result = await provider.send(message);
  return {
    provider: provider.name,
    id: result && result.id ? result.id : null,
    to: message.to,
    subject: message.subject
  };
}

export async function providerName(env = {}) {
  return getProvider(env).name;
}
