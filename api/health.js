/**
 * Vercel serverless entry point for the health endpoint.
 *
 * Vercel routes a request to the function whose path matches the path of
 * the request, so every endpoint of the service needs its own entry point
 * at the root of the repository.
 *
 * Author: Cavin Otieno <cavin.otieno012@gmail.com>
 */

'use strict';

var app = require('../Chat Bot/app');

module.exports = function handler(req, res) {
  if (!req.url || req.url === '/' || req.url === '/health') {
    req.url = '/api/health';
  }
  return app(req, res);
};
