// Dry-run adapter. Writes the email to the console and keeps it in memory.
// Use it to test the Worker without any provider account: MAIL_PROVIDER=capture

export const sent = [];

export function captureProvider() {
  return {
    name: "capture",
    async send(message) {
      sent.push(message);
      console.log("[six] dry run to", message.to, "::", message.subject);
      console.log(message.text);
      return { id: `capture-${sent.length}` };
    }
  };
}
