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

var conversation = null;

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

// Endpoint to be call from the client side
app.post('/api/message', function(req, res) {
  // The assistant needs its credentials before it can answer. The response
  // names the settings that are missing, so the chat can tell the reader
  // what to do instead of only reporting that something went wrong.
  var missing = [];
  if (!WATSON_USERNAME) {
    missing.push('WATSON_USERNAME');
  }
  if (!WATSON_PASSWORD) {
    missing.push('WATSON_PASSWORD');
  }
  if (!WORKSPACE_ID) {
    missing.push('WATSON_WORKSPACE_ID');
  }
  if (missing.length) {
    return res.status(503).json({
      error: 'The chatbot is not configured.',
      detail: 'Set ' + missing.join(', ') + ' in the environment of the server and restart the service.'
    });
  }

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
});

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
    // a class/intent to the input. If the confidence is low, then it suggests the service is unsure of the
    // user's intent . In these cases it is usually best to return a disambiguation message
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
