'use strict';

const express = require('express');
const asyncHandler = require('../middlewares/asyncHandler');
const controller = require('../controllers/catalog-controller');

const router = express.Router();

router.get('/restaurants', asyncHandler(controller.restaurants));
router.get('/products', asyncHandler(controller.products));
router.get('/drivers', asyncHandler(controller.drivers));

module.exports = router;
