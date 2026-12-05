const { readLines } = require("./config");

function isOwner(userId) {
  return readLines("velox.txt").includes(userId);
}

function isAuthorized(userId) {
  return readLines("ids.txt").includes(userId);
}

module.exports = { isOwner, isAuthorized };
