/**
 * A small client for the watsonx Assistant v2 runtime API.
 *
 * The chat service was written for the Watson Conversation Service, whose
 * version 1 was retired in May 2021. The runtime that replaced it is the
 * watsonx Assistant v2 API:
 *
 *   POST /v2/assistants/{assistant_id}/environments/{environment_id}/sessions
 *   POST /v2/assistants/{assistant_id}/environments/{environment_id}/sessions/{session_id}/message
 *
 * The client only needs these two calls, so it is written directly against
 * the HTTP stack of Node instead of adding a dependency. The API key is
 * exchanged for an access token at the identity service, and the token is
 * kept until it is about to expire.
 *
 * Author: Cavin Otieno <cavin.otieno012@gmail.com>
 */

'use strict';

var http = require('http');
var https = require('https');
var url = require('url');

var IAM_URL = 'https://iam.cloud.ibm.com/identity/token';
var IAM_GRANT = 'urn:ibm:params:oauth:grant-type:apikey';
var DEFAULT_SERVICE_URL = 'https://api.us-south.assistant.watson.cloud.ibm.com';

// Sends a request and hands the answer to the callback.
function request(options, callback) {
  var target = url.parse(options.url);
  var transport = target.protocol === 'http:' ? http : https;
  var body = options.body || '';
  var headers = {};
  var names = Object.keys(options.headers || {});
  for (var h = 0; h < names.length; h++) {
    headers[names[h]] = options.headers[names[h]];
  }
  headers['Content-Length'] = Buffer.byteLength(body);

  var done = false;
  function finish(error, response, data) {
    if (done) {
      return;
    }
    done = true;
    callback(error, response, data);
  }

  var req = transport.request({
    protocol: target.protocol,
    hostname: target.hostname,
    port: target.port,
    path: target.path,
    method: options.method || 'GET',
    headers: headers
  }, function(res) {
    var chunks = [];
    res.on('data', function(chunk) {
      chunks.push(chunk);
    });
    res.on('end', function() {
      finish(null, res, Buffer.concat(chunks).toString('utf8'));
    });
  });

  req.setTimeout(options.timeout || 20000, function() {
    req.destroy(new Error('The request to ' + options.url + ' timed out.'));
  });
  req.on('error', function(error) {
    finish(error);
  });

  if (body) {
    req.write(body);
  }
  req.end();
}

// Creates a client for the runtime of an assistant.
function AssistantV2(options) {
  options = options || {};
  this.serviceUrl = String(options.serviceUrl || DEFAULT_SERVICE_URL).replace(/\/$/, '');
  this.assistantId = options.assistantId || '';
  this.environmentId = options.environmentId || 'draft';
  this.apiKey = options.apiKey || '';
  this.accessToken = options.accessToken || '';
  this.iamUrl = options.iamUrl || IAM_URL;
  this.timeout = options.timeout || 20000;
  this.tokenExpiresAt = 0;
}

// The header that authorises a request. An API key is exchanged for an
// access token, which is kept until it is about to expire.
AssistantV2.prototype.authorization = function(callback) {
  if (this.accessToken && Date.now() < this.tokenExpiresAt) {
    return callback(null, 'Bearer ' + this.accessToken);
  }
  if (!this.apiKey) {
    return callback(new Error('The assistant service has neither an API key nor an access token.'));
  }
  var self = this;
  var body = 'grant_type=' + encodeURIComponent(IAM_GRANT) + '&apikey=' + encodeURIComponent(this.apiKey);
  request({
    method: 'POST',
    url: this.iamUrl,
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Accept': 'application/json'
    },
    body: body,
    timeout: this.timeout
  }, function(error, response, data) {
    if (error) {
      return callback(error);
    }
    if (response.statusCode !== 200) {
      return callback(new Error('The identity service answered with the status ' + response.statusCode + '.'));
    }
    var parsed;
    try {
      parsed = JSON.parse(data);
    } catch (parseError) {
      return callback(new Error('The identity service answered with a document that could not be read.'));
    }
    if (!parsed.access_token) {
      return callback(new Error('The identity service did not return an access token.'));
    }
    var lifetime = parseInt(parsed.expires_in, 10) || 3600;
    self.accessToken = parsed.access_token;
    self.tokenExpiresAt = Date.now() + Math.max(lifetime - 60, 60) * 1000;
    return callback(null, 'Bearer ' + self.accessToken);
  });
};

// Opens a session and hands the session id to the callback.
AssistantV2.prototype.createSession = function(callback) {
  var self = this;
  var path = '/v2/assistants/' + encodeURIComponent(this.assistantId) +
    '/environments/' + encodeURIComponent(this.environmentId) + '/sessions';
  this.authorization(function(error, header) {
    if (error) {
      return callback(error);
    }
    request({
      method: 'POST',
      url: self.serviceUrl + path,
      headers: {
        'Authorization': header,
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: '{}',
      timeout: self.timeout
    }, function(requestError, response, data) {
      if (requestError) {
        return callback(requestError);
      }
      if (response.statusCode !== 200 && response.statusCode !== 201) {
        return callback(new Error('The assistant service answered with the status ' + response.statusCode + '.'));
      }
      var parsed;
      try {
        parsed = JSON.parse(data);
      } catch (parseError) {
        return callback(new Error('The assistant service answered with a document that could not be read.'));
      }
      if (!parsed.session_id) {
        return callback(new Error('The assistant service did not return a session id.'));
      }
      return callback(null, parsed.session_id);
    });
  });
};

// Sends a message to a session and hands the answer to the callback.
AssistantV2.prototype.message = function(sessionId, text, callback) {
  var self = this;
  var path = '/v2/assistants/' + encodeURIComponent(this.assistantId) +
    '/environments/' + encodeURIComponent(this.environmentId) +
    '/sessions/' + encodeURIComponent(sessionId) + '/message';
  this.authorization(function(error, header) {
    if (error) {
      return callback(error);
    }
    request({
      method: 'POST',
      url: self.serviceUrl + path,
      headers: {
        'Authorization': header,
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify({ input: { text: text } }),
      timeout: self.timeout
    }, function(requestError, response, data) {
      if (requestError) {
        return callback(requestError);
      }
      if (response.statusCode !== 200) {
        return callback(new Error('The assistant service answered with the status ' + response.statusCode + '.'));
      }
      var parsed;
      try {
        parsed = JSON.parse(data);
      } catch (parseError) {
        return callback(new Error('The assistant service answered with a document that could not be read.'));
      }
      return callback(null, parsed);
    });
  });
};

// Turns the answer of the runtime into the document the interface expects.
// The runtime answers with a list of generic replies, while the interface
// reads the text of the answer.
function toClientPayload(result, sessionId) {
  var texts = [];
  var generic = (result && result.output && result.output.generic) || [];
  for (var i = 0; i < generic.length; i++) {
    if (generic[i] && generic[i].text) {
      texts.push(generic[i].text);
    }
  }
  if (!texts.length) {
    texts.push('The assistant did not return an answer for that.');
  }
  return {
    output: { text: texts },
    context: { session_id: sessionId },
    intents: (result && result.intents) || []
  };
}

module.exports = AssistantV2;
module.exports.toClientPayload = toClientPayload;
module.exports.IAM_URL = IAM_URL;
