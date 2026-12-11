'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const { listEvents } = require('../events-service');
const { listRestaurants, listProducts, listDrivers } = require('../catalog-service');

function spyRepo(result) {
  const calls = [];
  return {
    calls,
    list: async (filter, limit) => {
      calls.push({ filter, limit });
      return result;
    },
  };
}

test('listEvents delega filtro y límite en events.list', async () => {
  const events = spyRepo([{ type: 'created' }]);
  const filter = { orderId: 'DOS-1041' };

  const result = await listEvents({ filter, limit: 500 }, { repos: { events } });

  assert.deepEqual(result, [{ type: 'created' }]);
  assert.deepEqual(events.calls, [{ filter, limit: 500 }]);
});

test('listRestaurants delega el filtro en restaurants.list', async () => {
  const restaurants = spyRepo([{ _id: 'rest_01' }]);
  const filter = { active: true };

  const result = await listRestaurants({ filter }, { repos: { restaurants } });

  assert.deepEqual(result, [{ _id: 'rest_01' }]);
  assert.deepEqual(restaurants.calls, [{ filter, limit: undefined }]);
});

test('listProducts delega el filtro en products.list', async () => {
  const products = spyRepo([{ _id: 'p2' }]);
  const filter = { category: 'Bebidas', available: true };

  const result = await listProducts({ filter }, { repos: { products } });

  assert.deepEqual(result, [{ _id: 'p2' }]);
  assert.deepEqual(products.calls, [{ filter, limit: undefined }]);
});

test('listDrivers delega el filtro en drivers.list', async () => {
  const drivers = spyRepo([{ _id: 'driver_01' }]);
  const filter = { active: false };

  const result = await listDrivers({ filter }, { repos: { drivers } });

  assert.deepEqual(result, [{ _id: 'driver_01' }]);
  assert.deepEqual(drivers.calls, [{ filter, limit: undefined }]);
});
