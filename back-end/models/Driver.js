'use strict';

const mongoose = require('mongoose');

const { Schema } = mongoose;

const driverSchema = new Schema(
  {
    _id: { type: String, required: true },
    restaurantId: { type: String, ref: 'Restaurant', required: true },
    name: { type: String, required: true, trim: true },
    phone: { type: String, trim: true, default: null },
    active: { type: Boolean, default: true },
  },
  { versionKey: false, collection: 'drivers' },
);

driverSchema.index({ restaurantId: 1, active: 1 });

module.exports = mongoose.model('Driver', driverSchema);
