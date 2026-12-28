/**
 * Copyright 2015 IBM Corp. All Rights Reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *      http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

'use strict';

var express = require('express'); // app server
var bodyParser = require('body-parser'); // parser for post requests
var path = require('path'); // paths of the folders of the service
var Conversation = require('watson-developer-cloud/conversation/v1'); // watson sdk
var AssistantV2 = require('./lib/assistantv2'); // watsonx assistant v2 client
var LocalAnswers = require('./lib/localAnswers'); // answers from the workspace data
var Guard = require('./lib/guard'); // limits of the chat endpoint

var app = express();

// Bootstrap application settings. The path of the folder of the interface is
// resolved from the folder of the service, so that the server serves the
// interface wherever it is started from.
app.use(express.static(path.join(__dirname, 'public'))); // load UI from public folder
app.use(bodyParser.json({ limit: '64kb' }));

// Service configuration is read from the environment so that no credentials
// have to be kept in source control. See .env.example for the full list of
// supported variables and the repository README for deployment notes.
var WATSON_USERNAME = process.env.WATSON_USERNAME || '';
var WATSON_PASSWORD = process.env.WATSON_PASSWORD || '';
var WATSON_URL = process.env.WATSON_URL || 'https://api.watsonplatform.net/conversation/api';
var WATSON_VERSION_DATE = process.env.WATSON_VERSION_DATE || '2016-09-20';
var WORKSPACE_ID = process.env.WATSON_WORKSPACE_ID || process.env.WORKSPACE_ID || '';
var WATSON_TIMEOUT = parseInt(process.env.WATSON_TIMEOUT || '20000', 10);

// The watsonx Assistant v2 runtime, which replaced the retired Watson
// Conversation Service. The API key of the instance is exchanged for an
// access token by the client.
var WATSONX_API_KEY = process.env.WATSONX_API_KEY || '';
var WATSONX_ACCESS_TOKEN = process.env.WATSONX_ACCESS_TOKEN || '';
var WATSONX_ASSISTANT_ID = process.env.WATSONX_ASSISTANT_ID || '';
var WATSONX_ENVIRONMENT_ID = process.env.WATSONX_ENVIRONMENT_ID || 'draft';
var WATSONX_URL = process.env.WATSONX_URL || 'https://api.us-south.assistant.watson.cloud.ibm.com';

// The answers of the workspace data are used when no assistant is configured,
// so that the interface works without an IBM account. Set CHAT_LOCAL_ANSWERS
// to 0 to turn the local answers off.
var LOCAL_ANSWERS = process.env.CHAT_LOCAL_ANSWERS !== '0';

// The endpoint is public, so it limits the length of a question and the
// number of questions of an address within a minute.
var MAX_MESSAGE_LENGTH = parseInt(process.env.CHAT_MAX_MESSAGE_LENGTH || '2000', 10);
var RATE_LIMIT = parseInt(process.env.CHAT_RATE_LIMIT || '30', 10);

// The number of questions that the service offers to a visitor.
var SUGGESTION_COUNT = 5;

// The version of the service, which is also the version of the repository.
var VERSION = '1.0.0';

var GREETING = 'Welcome to the UMKC Chatbot. Ask about a doctor, heart symptoms or hospital services.';
var LOCAL_LABEL = ' (Local answer from the workspace data of the repository - the Watson assistant is not configured.)';

var conversation = null;
var assistant = null;
var localAnswers = null;

// The limits of the endpoint. The tests replace them.
app.set('chatGuard', new Guard({
  maxLength: MAX_MESSAGE_LENGTH,
  rateLimit: RATE_LIMIT
}));

// The service wrapper is created on first use. The SDK refuses to start
// without credentials, so the server has to boot even when the chatbot has
// not been configured yet.
function conversationService() {
  if (conversation === null) {
    conversation = new Conversation({
      username: WATSON_USERNAME,
      password: WATSON_PASSWORD,
      url: WATSON_URL,
      version_date: WATSON_VERSION_DATE,
      version: 'v1',
      path: {
        workspace_id: WORKSPACE_ID
      }
    });
  }
  return conversation;
}

// The client of the watsonx Assistant v2 runtime.
function assistantService() {
  if (assistant === null) {
    assistant = new AssistantV2({
      serviceUrl: WATSONX_URL,
      assistantId: WATSONX_ASSISTANT_ID,
      environmentId: WATSONX_ENVIRONMENT_ID,
      apiKey: WATSONX_API_KEY,
      accessToken: WATSONX_ACCESS_TOKEN,
      timeout: WATSON_TIMEOUT
    });
  }
  return assistant;
}

// The answers of the workspace data of the repository.
function localAnswerService() {
  if (localAnswers === null) {
    localAnswers = new LocalAnswers();
  }
  return localAnswers;
}

// The assistant of the watsonx runtime is used when it is configured.
function assistantConfigured() {
  return !!(WATSONX_ASSISTANT_ID && (WATSONX_API_KEY || WATSONX_ACCESS_TOKEN));
}

// The retired Conversation Service is used when it is configured.
function legacyConfigured() {
  return !!(WATSON_USERNAME && WATSON_PASSWORD && WORKSPACE_ID);
}

// The limits of the endpoint.
function guard() {
  return app.get('chatGuard');
}

// The address of the client of a request. The platform of the deployment
// puts the address of the client in the header of the request.
function requestKey(req) {
  var real = req.headers['x-real-ip'];
  if (real) {
    return String(real).split(',')[0].replace(/^\s+|\s+$/g, '');
  }
  var forwarded = req.headers['x-forwarded-for'];
  if (forwarded) {
    return String(forwarded).split(',')[0].replace(/^\s+|\s+$/g, '');
  }
  return req.ip || (req.socket && req.socket.remoteAddress) || 'unknown';
}

// The source that answers the questions of the service.
function answerSource() {
  if (assistantConfigured()) {
    return 'watsonx';
  }
  if (legacyConfigured()) {
    return 'legacy';
  }
  if (LOCAL_ANSWERS) {
    return 'local';
  }
  return 'none';
}

// The questions that the assistant can answer.
function suggestionList() {
  try {
    return localAnswerService().suggestions(SUGGESTION_COUNT);
  } catch (error) {
    return [];
  }
}

// The health of the service. It reports which source answers the questions,
// without telling anything about the credentials.
app.get('/api/health', function(req, res) {
  res.set('Cache-Control', 'no-store');
  return res.json({
    status: 'ok',
    service: 'umkc-chatbot',
    version: VERSION,
    uptime_seconds: Math.round(process.uptime()),
    answer_source: answerSource(),
    assistant_configured: assistantConfigured(),
    local_answers: LOCAL_ANSWERS,
    max_message_length: MAX_MESSAGE_LENGTH,
    rate_limit_per_minute: RATE_LIMIT
  });
});

// The questions that the assistant can answer, taken from the example
// phrases of the intents of the workspace data.
app.get('/api/suggestions', function(req, res) {
  res.set('Cache-Control', 'no-store');
  return res.json({ suggestions: suggestionList() });
});

// Endpoint to be call from the client side
app.post('/api/message', function(req, res) {
  var text = (req.body && req.body.input && req.body.input.text) || '';
  var context = (req.body && req.body.context) || {};

  // The limits are checked before anything is sent to a service, so that a
  // request that is too large or too frequent never uses up a call.
  var checked = guard().checkText(text);
  if (!checked.ok) {
    return res.status(checked.status).json({
      error: checked.error,
      detail: checked.detail
    });
  }
  text = checked.text;

  var allowed = guard().allow(requestKey(req));
  if (!allowed.ok) {
    res.set('Retry-After', String(allowed.retryAfter));
    return res.status(allowed.status).json({
      error: allowed.error,
      detail: allowed.detail
    });
  }

  // The greeting does not need the service, and the retired service does not
  // answer it either.
  if (!text) {
    return res.json({
      output: { text: [GREETING] },
      context: context,
      suggestions: suggestionList()
    });
  }

  if (assistantConfigured()) {
    return assistantMessage(text, context, res);
  }
  if (legacyConfigured()) {
    return legacyMessage(req, res);
  }
  if (LOCAL_ANSWERS) {
    return localMessage(text, res);
  }

  var missing = [];
  if (!WATSONX_ASSISTANT_ID) {
    missing.push('WATSONX_ASSISTANT_ID');
  }
  if (!WATSONX_API_KEY && !WATSONX_ACCESS_TOKEN) {
    missing.push('WATSONX_API_KEY');
  }
  return res.status(503).json({
    error: 'The chatbot is not configured.',
    detail: 'Set ' + missing.join(', ') + ' in the environment of the server and restart the service.'
  });
});

// An unknown endpoint of the service answers with a document, so that a
// client of the API never has to read an HTML error page.
app.use('/api', function(req, res) {
  return res.status(404).json({
    error: 'Unknown endpoint.',
    detail: 'The chat service offers POST /api/message, GET /api/health and GET /api/suggestions.'
  });
});

// A request that the parser of the body rejects is answered with a document
// as well, so that a client of the API never has to read an HTML error page.
// The status of the error decides the answer, because the platforms that
// host the service report the failure of the parser in their own way.
app.use(function(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }
  var status = (error && (error.status || error.statusCode)) || 500;
  if (status === 413) {
    return res.status(413).json({
      error: 'The question is too long.',
      detail: 'A question may have at most ' + MAX_MESSAGE_LENGTH + ' characters.'
    });
  }
  if (status === 400) {
    return res.status(400).json({
      error: 'The question could not be read.',
      detail: 'The body of the request has to be a JSON document with the question in input.text.'
    });
  }
  if (status >= 500) {
    return res.status(500).json({
      error: 'The service failed to answer the question.',
      detail: (error && error.message) ? String(error.message) : 'The request could not be answered.'
    });
  }
  return next(error);
});

// Answers a question with the watsonx Assistant v2 runtime. The session of
// the conversation is carried by the context of the request, because the
// runtime keeps the state of a conversation in its session.
function assistantMessage(text, context, res) {
  var client = assistantService();
  var sessionId = context.session_id;

  function send(session) {
    client.message(session, text, function(error, result) {
      if (error) {
        return res.status(502).json({
          error: 'The assistant service returned an error.',
          detail: error.message
        });
      }
      return res.json(AssistantV2.toClientPayload(result, session));
    });
  }

  if (sessionId) {
    return send(sessionId);
  }
  return client.createSession(function(error, session) {
    if (error) {
      return res.status(502).json({
        error: 'The assistant service could not open a session.',
        detail: error.message
      });
    }
    return send(session);
  });
}

// Answers a question with the retired Conversation Service.
function legacyMessage(req, res) {
  var payload = {
    workspace_id: WORKSPACE_ID,
    context: req.body.context || {},
    input: req.body.input || {}
  };

  // Send the input to the conversation service
  var answered = false;
  var timer = setTimeout(function() {
    if (answered) {
      return;
    }
    answered = true;
    return res.status(504).json({
      error: 'The Watson service did not answer in time.',
      detail: 'Raise WATSON_TIMEOUT or check the network path to ' + WATSON_URL + '.'
    });
  }, WATSON_TIMEOUT);

  conversationService().message(payload, function(err, data) {
    if (answered) {
      return;
    }
    answered = true;
    clearTimeout(timer);
    if (err) {
      // The Watson SDK reports network failures with a string error code,
      // so the HTTP status has to be derived instead of taken from it.
      var status = typeof err.code === 'number' && err.code >= 400 && err.code <= 599
        ? err.code
        : 500;
      return res.status(status).json({
        error: 'The Watson service returned an error.',
        detail: err.message || String(err),
        code: err.code || null,
        body: err.body || null
      });
    }
    return res.json(updateMessage(payload, data));
  });
}

// Answers a question from the workspace data of the repository.
function localMessage(text, res) {
  localAnswerService().answer(text, function(error, answer) {
    if (error) {
      return res.status(500).json({
        error: 'The local answer service failed.',
        detail: error.message
      });
    }
    return res.json({
      output: { text: [answer + LOCAL_LABEL] },
      context: {},
      source: 'local'
    });
  });
}

/**
 * Updates the response text using the intent confidence
 * @param  {Object} input The request to the Conversation service
 * @param  {Object} response The response from the Conversation service
 * @return {Object}          The response with the updated message
 */
function updateMessage(input, response) {
  var responseText = null;
  if (!response.output) {
    response.output = {};
  } else {
    return response;
  }
  if (response.intents && response.intents[0]) {
    var intent = response.intents[0];
    // Depending on the confidence of the response the app can return different messages.
    // The confidence will vary depending on how well the system is trained. The service will always try to assign
    // a class/intent to the input. If the confidence is low, then it suggests the service is unsure of
    // the user's intent . In these cases it is usually best to return a disambiguation message
    // ('I did not understand your intent, please rephrase your question', etc..)
    if (intent.confidence >= 0.75) {
      responseText = 'I understood your intent was ' + intent.intent;
    } else if (intent.confidence >= 0.5) {
      responseText = 'I think your intent was ' + intent.intent;
    } else {
      responseText = 'I did not understand your intent';
    }
  }
  response.output.text = responseText;
  return response;
}

module.exports = app;
