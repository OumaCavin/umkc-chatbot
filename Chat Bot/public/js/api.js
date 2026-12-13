// The Api module is designed to handle all interactions with the server

var Api = (function() {
  var requestPayload;
  var responsePayload;
  var errorPayload;
  var messageEndpoint = '/api/message';

  // Publicly accessible methods defined
  return {
    sendRequest: sendRequest,

    // The request/response getters/setters are defined here to prevent internal methods
    // from calling the methods without any of the callbacks that are added elsewhere.
    getRequestPayload: function() {
      return requestPayload;
    },
    setRequestPayload: function(newPayloadStr) {
      requestPayload = JSON.parse(newPayloadStr);
    },
    getResponsePayload: function() {
      return responsePayload;
    },
    setResponsePayload: function(newPayloadStr) {
      responsePayload = JSON.parse(newPayloadStr);
    },
    getErrorPayload: function() {
      return errorPayload;
    },
    setErrorPayload: function(newPayloadStr, status) {
      var message = 'The chatbot is not available right now.';
      try {
        var parsed = JSON.parse(newPayloadStr);
        if (parsed && parsed.error) {
          message = parsed.error;
        }
      } catch (error) {
        if (status) {
          message = 'The chatbot is not available right now (HTTP ' + status + ').';
        }
      }
      errorPayload = { output: { text: message } };
    }
  };

  // Send a message request to the server
  function sendRequest(text, context) {
    // Build request payload
    var payloadToWatson = {};
    if (text) {
      payloadToWatson.input = {
        text: text
      };
    }
    if (context) {
      payloadToWatson.context = context;
    }

    // Built http request
    var http = new XMLHttpRequest();
    http.open('POST', messageEndpoint, true);
    http.setRequestHeader('Content-type', 'application/json');
    http.onreadystatechange = function() {
      if (http.readyState !== 4) {
        return;
      }
      if (http.status === 200 && http.responseText) {
        Api.setResponsePayload(http.responseText);
      } else {
        // The service is unavailable or not configured. The reason is shown
        // in the conversation instead of leaving the question unanswered.
        Api.setErrorPayload(http.responseText, http.status);
      }
    };

    var params = JSON.stringify(payloadToWatson);
    // Stored in variable (publicly visible through Api.getRequestPayload)
    // to be used throughout the application
    if (Object.getOwnPropertyNames(payloadToWatson).length !== 0) {
      Api.setRequestPayload(params);
    }

    // Send request
    http.send(params);
  }
}());
