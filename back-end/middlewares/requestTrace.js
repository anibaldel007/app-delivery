'use strict';

const { makeTraceId } = require('../domain/format');

const requestTrace = (req, res, next) => {
  req.traceId = makeTraceId();
  res.set('X-Trace-Id', req.traceId);
  next();
};

module.exports = requestTrace;
