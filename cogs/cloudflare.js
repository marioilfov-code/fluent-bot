const { spawn } = require("child_process");
const dns = require("dns").promises;
const fs = require("fs");
const path = require("path");
const { baseEmbed } = require("../utils/embeds");
const { ROOT, PREFIX } = require("../utils/config");

const DEFAULT_PORT = 3000;
const START_TIMEOUT_MS = 45_000;

// cloudflared prints the public link to stderr. api.trycloudflare.com can
// show up there too (in error messages), so it's excluded.
const LINK_PATTERN = /https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/;
const CONNECTED_PATTERN = /Registered tunnel connection/;

function say(message, text) {
  return message.channel.send({ embeds: [baseEmbed().setDescription(text)] });
}

// ===================== tunnel =====================
// The running tunnel lives on `client.cloudflareTunnel`, not in a variable
// here, so `#git push` reloading cogs doesn't lose track of the process.

function startTunnel(client, port) {
  // ./cloudflared in the bot folder wins, otherwise the system-wide one
  const local = path.join(ROOT, "cloudflared");
  const child = spawn(
    fs.existsSync(local) ? local : "cloudflared",
    ["tunnel", "--no-autoupdate", "--url", `http://localhost:${port}`],
    { stdio: ["ignore", "ignore", "pipe"] }
  );
  const tunnel = { child, port, stopped: false };
  client.cloudflareTunnel = tunnel;

  const killWithBot = () => child.kill();
  process.once("exit", killWithBot);

  const forget = () => {
    if (client.cloudflareTunnel === tunnel) client.cloudflareTunnel = null;
  };

  // resolves with the link once cloudflared has both a link and a connection
  tunnel.ready = new Promise((resolve, reject) => {
    let log = "";
    let link = null;
    let settled = false;

    const fail = (reason) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      child.kill();
      forget();
      if (!tunnel.stopped) console.error(`cloudflare tunnel: ${reason}\n${log}`);
      reject(new Error(reason));
    };
    const timer = setTimeout(() => fail("cloudflared didn't connect in time."), START_TIMEOUT_MS);

    child.stderr.setEncoding("utf8");
    // keep reading for as long as the tunnel lives, or the pipe fills up
    child.stderr.on("data", (chunk) => {
      if (settled) return;
      log += chunk;
      link ??= log.match(LINK_PATTERN)?.[0];
      if (link && CONNECTED_PATTERN.test(log)) {
        settled = true;
        clearTimeout(timer);
        resolve(link);
      }
      log = log.slice(-4000);
    });

    child.on("error", (err) =>
      fail(err.code === "ENOENT" ? "cloudflared isn't installed on the server." : err.message)
    );
    child.on("close", (code) => {
      process.removeListener("exit", killWithBot);
      forget();
      fail(`cloudflared exited (code ${code}).`);
    });
  });

  return tunnel;
}

function stopTunnel(client) {
  const tunnel = client.cloudflareTunnel;
  if (!tunnel) return false;
  tunnel.stopped = true;
  client.cloudflareTunnel = null;
  tunnel.child.kill();
  return true;
}

async function openTunnel(message, portArg, client) {
  const port = portArg ? Number(portArg) : null;
  if (port !== null && !(Number.isInteger(port) && port > 0 && port <= 65535)) {
    return say(message, `usage: \`${PREFIX}cloudflare tunnel [port]\``);
  }
  // asking for a different port than the running one means start over
  if (port && client.cloudflareTunnel && client.cloudflareTunnel.port !== port) {
    stopTunnel(client);
  }

  message.channel.sendTyping().catch(() => {});

  let tunnel;
  let link;
  try {
    tunnel = client.cloudflareTunnel || startTunnel(client, port || DEFAULT_PORT);
    link = await tunnel.ready;
  } catch (err) {
    if (tunnel?.stopped) return;
    return say(message, `couldn't start the tunnel: ${err.message}`);
  }

  // the link only ever goes to dms, never into the channel
  try {
    await message.author.send({
      embeds: [
        baseEmbed().setDescription(
          `your cloudflare tunnel is ready:\n${link}\n` +
            `-# points to localhost:${tunnel.port} - \`${PREFIX}cloudflare stop\` closes it`
        ),
      ],
    });
  } catch {
    return say(message, `couldn't dm you - turn on dms, then run \`${PREFIX}cloudflare tunnel\` again.`);
  }
  await say(message, "done");
}

// ===================== check =====================

// accepts "example.com", "https://example.com/page" or "<https://example.com>"
function toHostname(input) {
  const raw = input.replace(/^<|>$/g, "");
  try {
    const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    const host = url.hostname.replace(/\.$/, "");
    // needs a dot and a non-numeric ending, so bare words and IPs are rejected
    return /^([a-z0-9-]+\.)+([a-z]{2,}|xn--[a-z0-9-]+)$/.test(host) ? host : null;
  } catch {
    return null;
  }
}

// true/false = whether the site is served through Cloudflare's proxy,
// null = the site didn't answer at all
async function isProxied(host) {
  for (const scheme of ["https", "http"]) {
    try {
      const res = await fetch(`${scheme}://${host}`, {
        method: "HEAD",
        redirect: "manual",
        signal: AbortSignal.timeout(8_000),
      });
      return res.headers.has("cf-ray") || res.headers.get("server") === "cloudflare";
    } catch {
      // try the next scheme
    }
  }
  return null;
}

// whether the domain's nameservers are Cloudflare's - walks up from
// "blog.example.com" to "example.com" to find the ones that apply
async function usesCloudflareDns(host) {
  const labels = host.split(".");
  while (labels.length >= 2) {
    try {
      const servers = await dns.resolveNs(labels.join("."));
      if (servers.length) return servers.some((s) => s.toLowerCase().endsWith(".ns.cloudflare.com"));
    } catch {
      // no nameserver records at this level - go one up
    }
    labels.shift();
  }
  return false;
}

async function checkDomain(message, input) {
  const host = toHostname(input || "");
  if (!host) return say(message, `usage: \`${PREFIX}cloudflare check example.com\``);

  message.channel.sendTyping().catch(() => {});
  const [proxied, cloudflareDns] = await Promise.all([isProxied(host), usesCloudflareDns(host)]);

  if (proxied) return say(message, `cloudflare on ${host}`);
  if (cloudflareDns) {
    const detail = proxied === null ? "the site didn't answer" : "not proxied";
    return say(message, `cloudflare on ${host} (dns only - ${detail})`);
  }
  if (proxied === null) return say(message, `couldn't reach ${host}.`);
  return say(message, `no cloudflare on ${host}`);
}

module.exports = {
  name: "cloudflare",
  description: "cloudflare tools",
  commands: {
    cloudflare: {
      description:
        "`tunnel` dms you a public link to the server, `check` says if a site uses cloudflare, `stop` closes the tunnel",
      usage: "#cloudflare tunnel [port] | check <domain> | stop",
      // Surfaces as separate chips (#cloudflare tunnel, #cloudflare check,
      // #cloudflare stop) in the #help module listing, instead of one bare
      // #cloudflare that hides what it actually does.
      subcommands: ["tunnel", "check", "stop"],
      ownerOnly: true,
      async execute(message, args, client) {
        const [sub = "", value] = args;

        switch (sub.toLowerCase()) {
          case "tunnel":
            if (value?.toLowerCase() !== "stop") return openTunnel(message, value, client);
          // falls through - "#cloudflare tunnel stop" works too
          case "stop":
            return say(message, stopTunnel(client) ? "done" : "no tunnel is running.");
          case "check":
            return checkDomain(message, value);
          default:
            return say(message, `usage: \`${PREFIX}cloudflare tunnel\` or \`${PREFIX}cloudflare check <domain>\``);
        }
      },
    },
  },
};
