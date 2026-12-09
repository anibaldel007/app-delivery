'use strict';

const mongoose = require('mongoose');

const { CATEGORIES } = require('../domain/constants');
const { centsField, integerField } = require('./fieldTypes');

const { Schema } = mongoose;

const productSchema = new Schema(
  {
    _id: { type: String, required: true },
    restaurantId: { type: String, ref: 'Restaurant', required: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    category: { type: String, enum: CATEGORIES, required: true },
    priceCents: { ...centsField(), required: true },
    photo: { ...integerField({ min: 0 }), required: true },
    available: { type: Boolean, default: true },
  },
  { versionKey: false, collection: 'products' },
);

productSchema.index({ restaurantId: 1, category: 1 });

module.exports = mongoose.model('Product', productSchema);
