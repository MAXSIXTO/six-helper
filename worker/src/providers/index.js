import { resendProvider } from "./resend.js";
import { gmailProvider } from "./gmail.js";
import { captureProvider } from "./capture.js";

export function getProvider(env) {
  const name = String(env.MAIL_PROVIDER || "resend").toLowerCase();
  if (name === "gmail") return gmailProvider(env);
  if (name === "capture") return captureProvider(env);
  return resendProvider(env);
}
