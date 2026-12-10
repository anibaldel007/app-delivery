'use strict';

const {
  Restaurant,
  Product,
  Driver,
  Order,
  OrderEvent,
} = require('../models');

const restaurants = {
  byId: (id) => Restaurant.findById(id).lean(),
  list: (filter = {}) => Restaurant.find(filter).sort({ _id: 1 }).lean(),
};

const products = {
  byIds: (ids) => Product.find({ _id: { $in: ids } }).lean(),
  list: (filter = {}) => Product.find(filter).sort({ _id: 1 }).lean(),
};

const drivers = {
  byId: (id) => Driver.findById(id).lean(),
  byIds: (ids) => Driver.find({ _id: { $in: ids } }).lean(),
  list: (filter = {}) => Driver.find(filter).sort({ _id: 1 }).lean(),
};

const orders = {
  byCode: (code) => Order.findOne({ code }).lean(),
  list: (filter = {}, limit = 100) =>
    Order.find(filter).sort({ createdAt: -1 }).limit(limit).lean(),
  create: (doc) =>
    Order.create(doc).then((created) => (created.toObject ? created.toObject() : created)),
  updateIfCurrentStatus: (code, expected, patch) =>
    Order.findOneAndUpdate(
      { code, status: expected },
      { $set: patch },
      { returnDocument: 'after', lean: true },
    ),
  restore: (code, snapshot) => Order.updateOne({ code }, { $set: snapshot }),
  remove: (code) => Order.deleteOne({ code }),
  listCodes: () => Order.find({}, { code: 1, _id: 0 }).lean(),
};

const events = {
  create: (event) => {
    const { id, ...rest } = event;
    return OrderEvent.create({ _id: id, ...rest }).then((created) =>
      created.toObject ? created.toObject() : created,
    );
  },
  list: (filter = {}, limit = 200) =>
    OrderEvent.find(filter).sort({ timestamp: -1 }).limit(limit).lean(),
};

module.exports = {
  restaurants,
  products,
  drivers,
  orders,
  events,
};
