const fs = require("fs");
const path = require("path");

// A "cog" is just a file in cogs/ that exports:
//   { name, description, commands: { commandName: { description, usage, execute, ownerOnly?, authorizedOnly? } } }
// Dropping a new file in cogs/ is enough to register it - #help picks it
// up automatically on the next restart.
module.exports = function loadCogs(client) {
  const cogsPath = path.join(__dirname, "..", "cogs");
  client.cogs = [];
  client.commands = new Map();

  for (const file of fs.readdirSync(cogsPath)) {
    if (!file.endsWith(".js")) continue;

    const cog = require(path.join(cogsPath, file));
    client.cogs.push(cog);

    for (const [name, def] of Object.entries(cog.commands)) {
      client.commands.set(name, { ...def, name, moduleName: cog.name });
    }
  }

  return client.commands.size;
};
