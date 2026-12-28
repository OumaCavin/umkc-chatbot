/**
 * The limits of the chat endpoint.
 *
 * The endpoint is public, so it has to reject a question that is too long
 * and a client that asks too often, before any call of an assistant is used.
 *
 * Author: Cavin Otieno <cavin.otieno012@gmail.com>
 */

'use strict';

var request = require('supertest');
var Guard = require('../../lib/guard');
var app = require('../../app');

describe('the limits of the endpoint', function() {
  it('accepts a question that is short enough', function() {
    var guard = new Guard({ maxLength: 30 });
    var checked = guard.checkText('Where is the hospital?');
    if (!checked.ok) {
      throw new Error('the question was rejected');
    }
    if (checked.text !== 'Where is the hospital?') {
      throw new Error('the question was changed: ' + checked.text);
    }
  });

  it('rejects a question that is too long', function() {
    var guard = new Guard({ maxLength: 10 });
    var checked = guard.checkText('A question that is much too long for the limit');
    if (checked.ok) {
      throw new Error('the question was accepted');
    }
    if (checked.status !== 413) {
      throw new Error('the status is ' + checked.status);
    }
  });

  it('rejects a question that is not a string', function() {
    var guard = new Guard();
    var checked = guard.checkText({ text: 'where is the hospital' });
    if (checked.ok) {
      throw new Error('the question was accepted');
    }
    if (checked.status !== 400) {
      throw new Error('the status is ' + checked.status);
    }
  });

  it('counts the questions of an address', function() {
    var guard = new Guard({ rateLimit: 2 });
    if (!guard.allow('an address').ok) {
      throw new Error('the first question was rejected');
    }
    if (!guard.allow('an address').ok) {
      throw new Error('the second question was rejected');
    }
    var third = guard.allow('an address');
    if (third.ok) {
      throw new Error('the third question was accepted');
    }
    if (third.status !== 429) {
      throw new Error('the status is ' + third.status);
    }
    if (!guard.allow('another address').ok) {
      throw new Error('another address was rejected');
    }
  });
});

describe('the chat endpoint', function() {
  var original = app.get('chatGuard');

  afterEach(function() {
    app.set('chatGuard', original);
  });

  it('answers a question from the workspace data', function(done) {
    request(app)
      .post('/api/message')
      .send({ input: { text: 'Where is the hospital?' } })
      .expect(200)
      .end(done);
  });

  it('rejects a question that is too long', function(done) {
    request(app)
      .post('/api/message')
      .send({ input: { text: new Array(5000).join('a') } })
      .expect(413)
      .end(done);
  });

  it('rejects a question that is not a string', function(done) {
    request(app)
      .post('/api/message')
      .send({ input: { text: { question: 'where is the hospital' } } })
      .expect(400)
      .end(done);
  });

  it('rejects a body that is not a document', function(done) {
    request(app)
      .post('/api/message')
      .set('Content-Type', 'application/json')
      .send('this is not a document')
      .expect(400)
      .expect('Content-Type', /json/)
      .end(done);
  });

  it('rejects a client that asks too often', function(done) {
    app.set('chatGuard', new Guard({ rateLimit: 1 }));
    request(app)
      .post('/api/message')
      .send({ input: { text: 'Where is the hospital?' } })
      .expect(200)
      .end(function(error) {
        if (error) {
          return done(error);
        }
        request(app)
          .post('/api/message')
          .send({ input: { text: 'And the doctors?' } })
          .expect(429)
          .end(done);
      });
  });
});
