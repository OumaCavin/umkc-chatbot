/**
 * Vercel serverless entry point for the chat endpoint.
 *
 * The Express application of the chat service owns the routing and the
 * Watson client. The entry point sits at the root of the repository, because
 * Vercel derives the name of a function from its path and a name must not
 * contain a space.
 *
 * Author: Cavin Otieno <cavin.otieno012@gmail.com>
 */

'use strict';

var app = require('../Chat Bot/app');

module.exports = function handler(req, res) {
  if (!req.url || req.url === '/' || req.url === '/message') {
    req.url = '/api/message';
  }
  return app(req, res);
};
