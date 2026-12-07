const fs = require("fs");
const path = require("path");

const COGS_PATH = path.join(__dirname, "..", "cogs");

// A "cog" is just a file in cogs/ that exports:
//   { name, description, commands: { commandName: { description, usage, execute, ownerOnly?, authorizedOnly? } } }
// Dropping a new file in cogs/ is enough to register it - #help picks it
// up automatically.
function loadCogs(client) {
  client.cogs = [];
  client.commands = new Map();

  for (const file of fs.readdirSync(COGS_PATH)) {
    if (!file.endsWith(".js")) continue;

    const cog = require(path.join(COGS_PATH, file));
    client.cogs.push(cog);

    for (const [name, def] of Object.entries(cog.commands)) {
      client.commands.set(name, { ...def, name, moduleName: cog.name });
    }
  }

  return client.commands.size;
}

// Re-reads every file in cogs/ from disk without restarting the process,
// so "#git push" can apply command changes with zero downtime. This only
// covers cogs/ itself - if a change touches utils/, handlers/, base.js or
// package.json, run `pm2 restart base` by hand instead.
function reloadCogs(client) {
  for (const file of fs.readdirSync(COGS_PATH)) {
    if (!file.endsWith(".js")) continue;
    delete require.cache[require.resolve(path.join(COGS_PATH, file))];
  }
  return loadCogs(client);
}

module.exports = loadCogs;
module.exports.reloadCogs = reloadCogs;
