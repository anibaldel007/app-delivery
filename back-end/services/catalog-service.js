'use strict';

async function listRestaurants({ filter }, { repos } = {}) {
  return repos.restaurants.list(filter);
}

async function listProducts({ filter }, { repos } = {}) {
  return repos.products.list(filter);
}

async function listDrivers({ filter }, { repos } = {}) {
  return repos.drivers.list(filter);
}

module.exports = { listRestaurants, listProducts, listDrivers };
