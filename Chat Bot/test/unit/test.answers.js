/**
 * Tests for the answer sources of the chat service.
 *
 * The local answers are checked against the workspace data that ships with
 * the repository, and the client of the watsonx Assistant v2 runtime is
 * checked against a server that answers like the runtime does, so the paths
 * and the payloads of the requests are verified without an IBM account.
 *
 * Author: Cavin Otieno <cavin.otieno012@gmail.com>
 */

'use strict';

var http = require('http');
var LocalAnswers = require('../../lib/localAnswers');
var AssistantV2 = require('../../lib/assistantv2');

describe('the local answers', function() {
  var answers = new LocalAnswers();

  function answer(question, expected, done) {
    answers.answer(question, function(error, text) {
      if (error) {
        return done(error);
      }
      if (text.indexOf(expected) === -1) {
        return done(new Error('the answer does not mention the expected text: ' + text));
      }
      return done();
    });
  }

  it('welcomes the visitor', function(done) {
    answer('', 'Welcome to the UMKC Chatbot', done);
  });

  it('lists the doctors', function(done) {
    answer('list all the doctors', 'Dr. Emma', done);
  });

  it('gives the details of a doctor', function(done) {
    answer('details of doctor emma', '4320 Wornall Road', done);
  });

  it('gives the appointment hours of a doctor', function(done) {
    answer('appointment with bob', '8 AM - 12 PM', done);
  });

  it('gives the phone number of a doctor', function(done) {
    answer('call emma', '111-222-3333', done);
  });

  it('gives the address of the hospital', function(done) {
    answer('where is the hospital', '2464 Charlotte St', done);
  });

  it('answers a question about the heart', function(done) {
    answer('chest pain', 'Tablet1', done);
  });

  it('says when it has no answer', function(done) {
    answer('the weather in Berlin', 'I do not have an answer', done);
  });

  it('does not send the visitor to a local server', function(done) {
    answers.answer('email bob', function(error, text) {
      if (error) {
        return done(error);
      }
      if (text.indexOf('localhost') !== -1) {
        return done(new Error('the answer still points at a local server: ' + text));
      }
      return done();
    });
  });
});

describe('the watsonx assistant client', function() {
  var server;
  var port;
  var seen;

  beforeEach(function(done) {
    seen = [];
    server = http.createServer(function(req, res) {
      var body = '';
      req.on('data', function(chunk) {
        body += chunk;
      });
      req.on('end', function() {
        seen.push({
          method: req.method,
          url: req.url,
          authorization: req.headers.authorization,
          body: body
        });
        if (req.url === '/identity/token') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ access_token: 'token-1', expires_in: 3600 }));
        }
        if (req.url === '/v2/assistants/assistant-1/environments/draft/sessions') {
          res.writeHead(201, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ session_id: 'session-1' }));
        }
        if (req.url === '/v2/assistants/assistant-1/environments/draft/sessions/session-1/message') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({
            output: { generic: [{ response_type: 'text', text: 'Dr. Bob is available.' }] },
            intents: [{ intent: 'Doctors', confidence: 0.93 }]
          }));
        }
        res.writeHead(404, { 'Content-Type': 'application/json' });
        return res.end('{}');
      });
    });
    server.listen(0, '127.0.0.1', function() {
      port = server.address().port;
      done();
    });
  });

  afterEach(function(done) {
    server.close(function() {
      done();
    });
  });

  function client() {
    return new AssistantV2({
      serviceUrl: 'http://127.0.0.1:' + port,
      iamUrl: 'http://127.0.0.1:' + port + '/identity/token',
      assistantId: 'assistant-1',
      environmentId: 'draft',
      apiKey: 'test-key'
    });
  }

  it('exchanges the api key for an access token', function(done) {
    client().createSession(function(error) {
      if (error) {
        return done(error);
      }
      if (seen.length !== 2) {
        return done(new Error('expected two requests, got ' + seen.length));
      }
      if (seen[0].url !== '/identity/token') {
        return done(new Error('the first request went to ' + seen[0].url));
      }
      if (seen[0].body.indexOf('apikey=test-key') === -1) {
        return done(new Error('the api key was not sent'));
      }
      if (seen[1].authorization !== 'Bearer token-1') {
        return done(new Error('the request was not authorised'));
      }
      return done();
    });
  });

  it('opens a session of the assistant', function(done) {
    client().createSession(function(error, session) {
      if (error) {
        return done(error);
      }
      if (session !== 'session-1') {
        return done(new Error('unexpected session: ' + session));
      }
      if (seen[1].url !== '/v2/assistants/assistant-1/environments/draft/sessions') {
        return done(new Error('the session was opened at the wrong path'));
      }
      return done();
    });
  });

  it('sends the message of the visitor to the session', function(done) {
    client().message('session-1', 'I need a doctor', function(error, result) {
      if (error) {
        return done(error);
      }
      var message = seen[seen.length - 1];
      var expected = '/v2/assistants/assistant-1/environments/draft/sessions/session-1/message';
      if (message.url !== expected) {
        return done(new Error('the message was sent to the wrong path'));
      }
      if (message.body.indexOf('I need a doctor') === -1) {
        return done(new Error('the message was not sent'));
      }
      if (!result.output.generic[0].text) {
        return done(new Error('the answer of the runtime is missing'));
      }
      return done();
    });
  });

  it('turns the answer of the runtime into the document of the interface', function(done) {
    var payload = AssistantV2.toClientPayload({
      output: { generic: [{ response_type: 'text', text: 'Dr. Bob is available.' }] },
      intents: [{ intent: 'Doctors', confidence: 0.93 }]
    }, 'session-1');
    if (payload.output.text.length !== 1) {
      return done(new Error('the answer was not mapped'));
    }
    if (payload.output.text[0] !== 'Dr. Bob is available.') {
      return done(new Error('the answer was not mapped'));
    }
    if (payload.context.session_id !== 'session-1') {
      return done(new Error('the session was lost'));
    }
    return done();
  });
});
