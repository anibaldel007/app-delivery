'use strict';

async function listEvents({ filter, limit }, { repos } = {}) {
  return repos.events.list(filter, limit);
}

module.exports = { listEvents };
