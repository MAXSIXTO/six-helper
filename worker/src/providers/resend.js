// Resend adapter. Free tier: 100 emails per day, 3000 per month.
// Docs: https://resend.com/docs/api-reference/emails/send-email

export function resendProvider(env) {
  return {
    name: "resend",
    async send(message) {
      const key = env.RESEND_API_KEY;
      if (!key) throw new Error("RESEND_API_KEY is not set");

      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          from: message.from,
          to: [message.to],
          subject: message.subject,
          text: message.text,
          html: message.html,
          reply_to: message.replyTo,
          headers: message.headers
        })
      });

      const body = await response.text();
      if (!response.ok) throw new Error(`resend ${response.status}: ${body.slice(0, 300)}`);

      let parsed = {};
      try {
        parsed = JSON.parse(body);
      } catch {
        parsed = {};
      }
      return { id: parsed.id || null };
    }
  };
}
