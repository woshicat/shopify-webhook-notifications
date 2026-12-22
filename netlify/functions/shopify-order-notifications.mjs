import crypto from "node:crypto";

export default async (request) => {
  if (request.method !== "POST") return new Response("Not allowed", { status: 405 });

  const body = await request.text();

  // Verify the request really came from Shopify
  const expected = crypto
    .createHmac("sha256", process.env.SHOPIFY_SECRET)
    .update(body, "utf8")
    .digest();
  const received = Buffer.from(request.headers.get("x-shopify-hmac-sha256") || "", "base64");

  if (received.length !== expected.length || !crypto.timingSafeEqual(received, expected)) {
    return new Response("Unauthorized", { status: 401 });
  }

  const order = JSON.parse(body);
  const items = order.line_items.map(i => `• ${i.quantity} × ${i.title}`).join("\n");

  const res = await fetch(process.env.DISCORD_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      embeds: [{
        title: `🛒 Order #: ${order.label}`,
        description: items.slice(0, 4000),
        fields: [{ name: "Total", value: `${order.total_price/100} ${order.currency}` }],
      }],
      allowed_mentions: { parse: [] }
    })
  });

  // A non-200 response makes Shopify retry later
  return res.ok ? new Response("OK") : new Response("Discord error", { status: 502 });
};