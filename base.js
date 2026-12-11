const { Client, GatewayIntentBits, Events } = require("discord.js");
const { readToken } = require("./utils/config");
const loadCogs = require("./handlers/loadCogs");
const registerMessageHandler = require("./handlers/messageHandler");

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    // Required to read message content for prefix commands - must also be
    // turned on under Bot > Privileged Gateway Intents in the dev portal.
    GatewayIntentBits.MessageContent,
    // Required for #serverinfo's bot/booster counts - also needs its own
    // toggle (Server Members Intent) in the dev portal.
    GatewayIntentBits.GuildMembers,
    // Required for #music to see who's in which voice channel. Not
    // privileged - no portal toggle needed for this one.
    GatewayIntentBits.GuildVoiceStates,
  ],
});

const commandCount = loadCogs(client);
registerMessageHandler(client);

client.once(Events.ClientReady, (readyClient) => {
  console.log(`fluent is online as ${readyClient.user.tag}`);
  console.log(`loaded ${commandCount} commands across ${client.cogs.length} modules`);
});

process.on("unhandledRejection", (err) => console.error("unhandled rejection:", err));
process.on("uncaughtException", (err) => console.error("uncaught exception:", err));

let token;
try {
  token = readToken();
} catch (err) {
  console.error(err.message);
  process.exit(1);
}

client.login(token);
