'use strict';

const mongoose = require('mongoose');

const { Schema } = mongoose;

const restaurantSchema = new Schema(
  {
    _id: { type: String, required: true },
    name: { type: String, required: true, trim: true },
    branch: { type: String, required: true, trim: true },
    city: { type: String, required: true, trim: true },
    initials: { type: String, required: true, trim: true, maxlength: 4 },
    currency: { type: String, enum: ['BOB'], required: true },
    timeZone: { type: String, required: true, trim: true },
    active: { type: Boolean, default: true },
  },
  { versionKey: false, collection: 'restaurants' },
);

module.exports = mongoose.model('Restaurant', restaurantSchema);
