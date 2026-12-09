'use strict';

const mongoose = require('mongoose');

const {
  EVENT_TYPES,
  MODULES,
  STATUSES,
} = require('../domain/constants');

const { Schema } = mongoose;

const orderEventSchema = new Schema(
  {
    _id: { type: String, required: true },
    orderId: { type: String, required: true },
    type: { type: String, enum: EVENT_TYPES, required: true },
    label: { type: String, required: true },
    // `null` va al final: Mongoose 9.13 descarta el enum si el arreglo empieza por null.
    from: { type: String, enum: [...STATUSES, null], default: null },
    to: { type: String, enum: [...STATUSES, null], default: null },
    actor: { type: String, required: true },
    module: { type: String, enum: MODULES, required: true },
    timestamp: { type: Date, required: true },
    traceId: { type: String, required: true },
    driverId: { type: String, default: null },
  },
  { versionKey: false, collection: 'order_events' },
);

orderEventSchema.index({ orderId: 1, timestamp: 1 });
orderEventSchema.index({ traceId: 1 }, { unique: true });

module.exports = mongoose.model('OrderEvent', orderEventSchema);
