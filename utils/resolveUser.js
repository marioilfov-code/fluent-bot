// Turns "<@123>", "<@!123>", a raw "123..." ID, or no argument at all
// into a fetched User object. Returns null if the argument doesn't
// resolve to anyone.
async function resolveUser(message, args, client) {
  const raw = args[0];
  if (!raw) return message.author;

  const mention = raw.match(/^<@!?(\d+)>$/);
  const id = mention ? mention[1] : /^\d{15,22}$/.test(raw) ? raw : null;
  if (!id) return null;

  try {
    return await client.users.fetch(id);
  } catch {
    return null;
  }
}

module.exports = { resolveUser };
