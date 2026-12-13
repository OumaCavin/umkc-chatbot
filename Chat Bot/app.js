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
var Conversation = require('watson-developer-cloud/conversation/v1'); // watson sdk
var AssistantV2 = require('./lib/assistantv2'); // watsonx assistant v2 client
var LocalAnswers = require('./lib/localAnswers'); // answers from the workspace data

var app = express();

// Bootstrap application settings
app.use(express.static('./public')); // load UI from public folder
app.use(bodyParser.json());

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
var WATSON_API_KEY = process.env.WATSON_API_KEY || '';
var WATSON_ACCESS_TOKEN = process.env.WATSON_ACCESS_TOKEN || '';
var WATSON_ASSISTANT_ID = process.env.WATSON_ASSISTANT_ID || '';
var WATSON_ENVIRONMENT_ID = process.env.WATSON_ENVIRONMENT_ID || 'draft';
var WATSON_SERVICE_URL = process.env.WATSON_SERVICE_URL || 'https://api.us-south.assistant.watson.cloud.ibm.com';

// The answers of the workspace data are used when no assistant is configured,
// so that the interface works without an IBM account. Set CHAT_LOCAL_ANSWERS
// to 0 to turn the local answers off.
var LOCAL_ANSWERS = process.env.CHAT_LOCAL_ANSWERS !== '0';

var GREETING = 'Welcome to the UMKC Chatbot. Ask about a doctor, heart symptoms or hospital services.';
var LOCAL_LABEL = ' (Local answer from the workspace data of the repository - the Watson assistant is not configured.)';

var conversation = null;
var assistant = null;
var localAnswers = null;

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
      serviceUrl: WATSON_SERVICE_URL,
      assistantId: WATSON_ASSISTANT_ID,
      environmentId: WATSON_ENVIRONMENT_ID,
      apiKey: WATSON_API_KEY,
      accessToken: WATSON_ACCESS_TOKEN,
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
  return !!(WATSON_ASSISTANT_ID && (WATSON_API_KEY || WATSON_ACCESS_TOKEN));
}

// The retired Conversation Service is used when it is configured.
function legacyConfigured() {
  return !!(WATSON_USERNAME && WATSON_PASSWORD && WORKSPACE_ID);
}

// Endpoint to be call from the client side
app.post('/api/message', function(req, res) {
  var text = (req.body && req.body.input && req.body.input.text) || '';
  var context = (req.body && req.body.context) || {};

  // The greeting does not need the service, and the retired service does not
  // answer it either.
  if (!text) {
    return res.json({ output: { text: [GREETING] }, context: context });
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
  if (!WATSON_ASSISTANT_ID) {
    missing.push('WATSON_ASSISTANT_ID');
  }
  if (!WATSON_API_KEY && !WATSON_ACCESS_TOKEN) {
    missing.push('WATSON_API_KEY');
  }
  return res.status(503).json({
    error: 'The chatbot is not configured.',
    detail: 'Set ' + missing.join(', ') + ' in the environment of the server and restart the service.'
  });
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
