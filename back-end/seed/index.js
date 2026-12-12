'use strict';

const dns = require('node:dns');
const mongoose = require('mongoose');

const connectDB = require('../config/database');
const { Restaurant, Product, Driver, Order, OrderEvent, User } = require('../models');
const {
  restaurant,
  products,
  driver,
  orders,
  orderEvents,
} = require('./data');
const { buildAdminUpsert, resolveAdminInput } = require('./admin');

// Mismo ajuste que `app.js`: en desarrollo se usan DNS públicos para resolver
// registros SRV de Atlas en redes cuyo resolver local los rechaza.
if (process.env.NODE_ENV !== 'production') {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
}

/**
 * Upsert no destructivo: inserta solo lo que falta con `$setOnInsert`.
 * Nunca usa `$set`, `replaceOne`, `deleteMany` ni `drop`, así que re-ejecutar
 * el seed no pisa pedidos o eventos que la aplicación ya haya modificado.
 */
async function upsertMany(Model, documents, filterFor) {
  if (documents.length === 0) {
    return { matched: 0, upserted: 0 };
  }

  const operations = documents.map((document) => ({
    updateOne: {
      filter: filterFor(document),
      update: { $setOnInsert: document },
      upsert: true,
    },
  }));

  const result = await Model.bulkWrite(operations, { ordered: true });

  return {
    matched: result.matchedCount ?? 0,
    upserted: result.upsertedCount ?? 0,
  };
}

async function seedAdmin(input) {
  if (input.action === 'skip') {
    console.log(input.message);
    return { matched: 0, upserted: 0 };
  }

  // El índice único de email debe existir antes del primer upsert.
  await User.init();
  const { filter, update, options } = buildAdminUpsert(input);
  const result = await User.updateOne(filter, update, options);

  return {
    matched: result.matchedCount ?? 0,
    upserted: result.upsertedCount ?? 0,
  };
}

async function seedDatabase(env = process.env) {
  // Validar el admin antes de escribir: una variable mal configurada debe
  // abortar el seed sin dejar datos demo a medias.
  const adminInput = resolveAdminInput(env);

  const restaurants = await upsertMany(Restaurant, [restaurant], (document) => ({
    _id: document._id,
  }));
  const productSummary = await upsertMany(Product, products, (document) => ({
    _id: document._id,
  }));
  const drivers = await upsertMany(Driver, [driver], (document) => ({
    _id: document._id,
  }));
  const orderSummary = await upsertMany(Order, orders, (document) => ({
    code: document.code,
  }));
  const events = await upsertMany(OrderEvent, orderEvents, (document) => ({
    _id: document._id,
  }));
  const users = await seedAdmin(adminInput);

  return {
    restaurants,
    products: productSummary,
    drivers,
    orders: orderSummary,
    events,
    users,
  };
}

function printSummary(summary) {
  console.log('Resumen del seed:');
  for (const [collection, { matched, upserted }] of Object.entries(summary)) {
    console.log(`  ${collection}: matched=${matched}, upserted=${upserted}`);
  }
}

async function runCli() {
  try {
    await connectDB();
    const summary = await seedDatabase();
    printSummary(summary);
    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('Error al ejecutar el seed:', error);
    await mongoose.disconnect().catch(() => {});
    process.exit(1);
  }
}

if (require.main === module) {
  runCli();
}

module.exports = { seedDatabase };
