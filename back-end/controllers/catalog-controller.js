'use strict';

const repositories = require('../services/repositories');
const catalogService = require('../services/catalog-service');
const {
  parseProductFilters,
  parseDriverFilters,
  parseRestaurantFilters,
} = require('../services/validation');
const {
  serializeProduct,
  serializeDriver,
  serializeRestaurant,
} = require('../services/serializers');

const repos = repositories;

async function restaurants(req, res) {
  const { filter } = parseRestaurantFilters(req.query);
  const list = await catalogService.listRestaurants({ filter }, { repos });
  return res.json(list.map(serializeRestaurant));
}

async function products(req, res) {
  const { filter } = parseProductFilters(req.query);
  const list = await catalogService.listProducts({ filter }, { repos });
  return res.json(list.map(serializeProduct));
}

async function drivers(req, res) {
  const { filter } = parseDriverFilters(req.query);
  const list = await catalogService.listDrivers({ filter }, { repos });
  return res.json(list.map(serializeDriver));
}

module.exports = { restaurants, products, drivers };
