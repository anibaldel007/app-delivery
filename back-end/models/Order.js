'use strict';

const mongoose = require('mongoose');

const {
  ORDER_CODE_PATTERN,
  POS_STATUSES,
  STATUSES,
} = require('../domain/constants');
const { centsField, integerField } = require('./fieldTypes');

const { Schema } = mongoose;

const orderItemSchema = new Schema(
  {
    productId: { type: String, required: true },
    name: { type: String, required: true, trim: true },
    unitPriceCents: { ...centsField(), required: true },
    quantity: { ...integerField({ min: 1 }), required: true },
    lineTotalCents: { ...centsField(), required: true },
  },
  { _id: false },
);

const orderSchema = new Schema(
  {
    code: { type: String, required: true, match: ORDER_CODE_PATTERN },
    restaurantId: { type: String, ref: 'Restaurant', required: true },
    branch: { type: String, required: true },
    customer: {
      name: { type: String, required: true, trim: true },
      phone: { type: String, required: true, trim: true },
      address: { type: String, required: true, trim: true },
    },
    items: {
      type: [orderItemSchema],
      validate: {
        validator: (items) => Array.isArray(items) && items.length > 0,
        message: 'El pedido debe tener al menos un ítem.',
      },
    },
    subtotalCents: { ...centsField(), required: true },
    totalCents: { ...centsField(), required: true },
    status: { type: String, enum: STATUSES, required: true },
    posStatus: { type: String, enum: POS_STATUSES, required: true },
    driverId: { type: String, ref: 'Driver', default: null },
    createdAt: { type: Date, required: true },
    updatedAt: { type: Date, required: true },
  },
  { versionKey: false, timestamps: false, collection: 'orders' },
);

orderSchema.index({ code: 1 }, { unique: true });
orderSchema.index({ status: 1, updatedAt: -1 });
orderSchema.index({ driverId: 1, status: 1 });
orderSchema.index({ posStatus: 1 });

module.exports = mongoose.model('Order', orderSchema);
