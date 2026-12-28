/**
 * The limits of the chat endpoint.
 *
 * The endpoint is public, so it has to survive a client that sends a text
 * that is too long, or a client that sends questions as fast as it can.
 * This module holds the two limits:
 *
 *   * the length of a question, which is checked before anything is sent to
 *     an assistant, so that a large request never uses up a call;
 *   * the number of questions of an address within a minute, which keeps a
 *     single client from using up the quota of the assistant.
 *
 * The limits are counted in the memory of the process, which is enough for
 * a single instance of the service.
 *
 * Author: Cavin Otieno <cavin.otieno012@gmail.com>
 */

'use strict';

var DEFAULT_MAX_LENGTH = 2000;
var DEFAULT_RATE_LIMIT = 30;
var DEFAULT_WINDOW_MS = 60000;

// Creates the limits of the endpoint.
function Guard(options) {
  options = options || {};
  this.maxLength = options.maxLength || DEFAULT_MAX_LENGTH;
  this.rateLimit = options.rateLimit || DEFAULT_RATE_LIMIT;
  this.windowMs = options.windowMs || DEFAULT_WINDOW_MS;
  this.buckets = {};
}

// Checks the text of a question and returns the trimmed text of it.
Guard.prototype.checkText = function(text) {
  if (text === undefined || text === null) {
    // The greeting request of the interface carries no text at all.
    return { ok: true, text: '' };
  }
  if (typeof text !== 'string') {
    return {
      ok: false,
      status: 400,
      error: 'The question could not be read.',
      detail: 'The endpoint expects the question as a string in input.text.'
    };
  }
  var trimmed = text.replace(/^\s+|\s+$/g, '');
  if (!trimmed) {
    return { ok: true, text: '' };
  }
  if (trimmed.length > this.maxLength) {
    return {
      ok: false,
      status: 413,
      error: 'The question is too long.',
      detail: 'A question may have at most ' + this.maxLength +
        ' characters, this one has ' + trimmed.length + '.'
    };
  }
  return { ok: true, text: trimmed };
};

// Counts the question of an address and answers whether it is allowed.
Guard.prototype.allow = function(key) {
  var now = Date.now();
  var bucket = this.buckets[key];
  if (!bucket || (now - bucket.start) >= this.windowMs) {
    this.buckets[key] = { start: now, count: 1 };
    return { ok: true, remaining: this.rateLimit - 1 };
  }
  bucket.count += 1;
  if (bucket.count > this.rateLimit) {
    var wait = Math.ceil((bucket.start + this.windowMs - now) / 1000);
    return {
      ok: false,
      status: 429,
      error: 'Too many questions.',
      detail: 'The service answers ' + this.rateLimit +
        ' questions per minute. Try again in ' + wait + ' seconds.',
      retryAfter: wait
    };
  }
  return { ok: true, remaining: this.rateLimit - bucket.count };
};

// Forgets the addresses whose minute has passed.
Guard.prototype.sweep = function() {
  var now = Date.now();
  var keys = Object.keys(this.buckets);
  for (var i = 0; i < keys.length; i++) {
    if ((now - this.buckets[keys[i]].start) >= this.windowMs) {
      delete this.buckets[keys[i]];
    }
  }
};

module.exports = Guard;
module.exports.DEFAULT_MAX_LENGTH = DEFAULT_MAX_LENGTH;
module.exports.DEFAULT_RATE_LIMIT = DEFAULT_RATE_LIMIT;
