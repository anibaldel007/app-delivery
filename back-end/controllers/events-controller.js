'use strict';

const repositories = require('../services/repositories');
const eventsService = require('../services/events-service');
const { parseEventFilters } = require('../services/validation');
const { serializeEvent } = require('../services/serializers');

const repos = repositories;

async function list(req, res) {
  const { filter, limit } = parseEventFilters(req.query);
  const events = await eventsService.listEvents({ filter, limit }, { repos });
  return res.json(events.map(serializeEvent));
}

module.exports = { list };
