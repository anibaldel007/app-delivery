'use strict';

const express = require('express');
const asyncHandler = require('../middlewares/asyncHandler');
const controller = require('../controllers/orders-controller');

const router = express.Router();

router.get('/', asyncHandler(controller.list));
router.post('/', asyncHandler(controller.create));
router.patch('/:code/transition', asyncHandler(controller.transition));
router.patch('/:code/dispatch', asyncHandler(controller.dispatch));
router.patch('/:code/payment', asyncHandler(controller.payment));

module.exports = router;
