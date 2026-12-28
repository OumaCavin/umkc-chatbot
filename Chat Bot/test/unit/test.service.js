/**
 * The endpoints of the chat service.
 *
 * The service reports its health, offers the questions that it can answer
 * and answers an unknown endpoint with a document, so that a client of the
 * API never has to read an HTML error page.
 *
 * Author: Cavin Otieno <cavin.otieno012@gmail.com>
 */

'use strict';

var request = require('supertest');
var LocalAnswers = require('../../lib/localAnswers');
var app = require('../../app');

describe('the health of the service', function() {
  it('reports the source that answers the questions', function(done) {
    request(app)
      .get('/api/health')
      .expect(200)
      .expect('Content-Type', /json/)
      .end(function(error, response) {
        if (error) {
          return done(error);
        }
        var health = response.body;
        if (health.status !== 'ok') {
          return done(new Error('the status is ' + health.status));
        }
        if (health.answer_source !== 'local') {
          return done(new Error('the answer source is ' + health.answer_source));
        }
        return done();
      });
  });

  it('tells nothing about the credentials', function(done) {
    request(app)
      .get('/api/health')
      .expect(200)
      .end(function(error, response) {
        if (error) {
          return done(error);
        }
        var text = JSON.stringify(response.body);
        if (text.indexOf('API_KEY') !== -1 || text.indexOf('PASSWORD') !== -1) {
          return done(new Error('the answer names a credential'));
        }
        return done();
      });
  });
});

describe('the questions of the service', function() {
  it('offers the questions of the workspace data', function(done) {
    request(app)
      .get('/api/suggestions')
      .expect(200)
      .end(function(error, response) {
        if (error) {
          return done(error);
        }
        var suggestions = response.body.suggestions;
        if (!suggestions || !suggestions.length) {
          return done(new Error('no question was offered'));
        }
        for (var i = 0; i < suggestions.length; i++) {
          if (typeof suggestions[i] !== 'string' || !suggestions[i].length) {
            return done(new Error('the question is empty'));
          }
        }
        return done();
      });
  });

  it('offers the questions that read like a question', function() {
    var answers = new LocalAnswers();
    var suggestions = answers.suggestions(5);
    if (suggestions.length < 3) {
      throw new Error('only ' + suggestions.length + ' questions were offered');
    }
    if (suggestions.indexOf('where is the hospital') === -1) {
      throw new Error('the question about the hospital is missing: ' + suggestions.join(', '));
    }
    var named = 0;
    for (var i = 0; i < suggestions.length; i++) {
      if (suggestions[i].toLowerCase().indexOf('bob') !== -1) {
        named += 1;
      }
    }
    if (named) {
      throw new Error('a question names a doctor');
    }
  });
});

describe('an unknown endpoint', function() {
  it('answers with a document', function(done) {
    request(app)
      .get('/api/there-is-no-such-endpoint')
      .expect(404)
      .expect('Content-Type', /json/)
      .end(done);
  });

  it('answers the message endpoint with a document as well', function(done) {
    request(app)
      .get('/api/message')
      .expect(404)
      .expect('Content-Type', /json/)
      .end(done);
  });
});
