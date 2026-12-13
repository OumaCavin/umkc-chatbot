/**
 * Vercel serverless entry point for the chat endpoint.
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
  if (!req.url || req.url === '/' || req.url === '/message') {
    req.url = '/api/message';
  }
  return app(req, res);
};
