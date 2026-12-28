/**
 * Vercel serverless entry point for the questions that the service can
 * answer.
 *
 * The Express application in ../app.js owns the routing and the Watson
 * client. Vercel routes every request under /api to the matching file in
 * this folder, so the path is normalised here before the request is handed
 * over.
 *
 * Author: Cavin Otieno <cavin.otieno012@gmail.com>
 */

'use strict';

var app = require('../app');

module.exports = function handler(req, res) {
  if (!req.url || req.url === '/' || req.url === '/suggestions') {
    req.url = '/api/suggestions';
  }
  return app(req, res);
};
