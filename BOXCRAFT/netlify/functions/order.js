const PACKAGES = {
  800: { price: 6.21, vip: false },
  2400: { price: 16.21, vip: false },
  4500: { price: 22.21, vip: false },
  9000: { price: 34.21, vip: true },
  12500: { price: 51.21, vip: true }
};

function json(data, status = 200) {
  return {
    statusCode: status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(data)
  };
}

function clean(v, max) {
  return String(v || "").replace(/[`<>\x00-\x1f\x7f]/g, "").trim().slice(0, max);
}

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }

  const webhookUrl = process.env.DISCORD_WEBHOOK_URL;
  if (!webhookUrl) {
    return json({ error: "Webhook не е настроен в Netlify." }, 500);
  }

  let body;
  try {
    body = JSON.parse(event.body || "{}");
  } catch {
    return json({ error: "Невалидна заявка." }, 400);
  }

  // Honeypot
  if (body.website) {
    return json({ error: "Отхвърлено." }, 400);
  }

  const pkg = PACKAGES[Number(body.vb)];
  const epic = clean(body.epic, 16);
  const discord = clean(body.discord, 32);
  const email = clean(body.email, 120);
  const skin = clean(body.skin, 80) || "Ще избере по-късно";

  if (!pkg || !body.agree) return json({ error: "Невалиден пакет или съгласие." }, 400);
  if (!/^[A-Za-z0-9 _.\-]{3,16}$/.test(epic)) return json({ error: "Невалиден Epic никнейм." }, 400);
  if (!/^[A-Za-z0-9_.]{2,32}$/.test(discord)) return json({ error: "Невалиден Discord username." }, 400);
  if (!/^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/.test(email)) return json({ error: "Невалиден имейл." }, 400);

  const rand = Math.floor(1000 + Math.random() * 9000);
  const orderId = `#BC-${rand}`;

  const embed = {
    title: `${pkg.vip ? "⭐ VIP " : ""}Нова поръчка ${orderId}`,
    color: pkg.vip ? 0xf0b43a : 0x23d7f0,
    fields: [
      { name: "Пакет", value: `${Number(body.vb).toLocaleString("bg-BG")} V-Bucks`, inline: true },
      { name: "Сума", value: `${pkg.price.toFixed(2)} €`, inline: true },
      { name: "Epic Name", value: `\`${epic}\``, inline: true },
      { name: "Discord", value: `\`${discord}\``, inline: true },
      { name: "Имейл", value: `\`${email}\``, inline: true },
      { name: "Желан предмет", value: skin, inline: false }
    ],
    timestamp: new Date().toISOString()
  };

  try {
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "BOX CRAFT Поръчки",
        embeds: [embed]
      })
    });

    if (!res.ok) {
      return json({ error: "Discord отхвърли съобщението." }, 502);
    }

    return json({ orderId }, 200);
  } catch (err) {
    return json({ error: "Грешка при връзка с Discord." }, 502);
  }
};
