// The Api module is designed to handle all interactions with the server

var Api = (function() {
  var requestPayload;
  var responsePayload;
  var errorPayload;

  // The endpoint is resolved against the address of the page, so the chat
  // also works when it is hosted under a path such as the GitHub Pages
  // project URL instead of the root of a domain.
  var messageEndpoint = new URL('api/message', document.baseURI).toString();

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
    setErrorPayload: function(newPayloadStr, status, isGreeting) {
      var message = errorMessage(status);
      try {
        var parsed = JSON.parse(newPayloadStr);
        if (parsed && parsed.error) {
          message = parsed.error;
          if (parsed.detail) {
            // The detail of the service explains what to do, so it belongs
            // in the conversation as well.
            message += ' ' + parsed.detail;
          }
        }
      } catch (error) {
        // The answer was not the error document of the service.
      }
      errorPayload = { output: { text: message }, status: status, isGreeting: isGreeting };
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
        // The greeting request and a question are handled differently. A
        // missing greeting falls back to the local welcome message, while a
        // question that cannot be answered is reported in the conversation.
        Api.setErrorPayload(http.responseText, http.status, !text);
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

  // Explains why the assistant could not answer. The status of the response
  // decides the wording, so a deployment that publishes the interface without
  // the backend is not reported as a temporary outage.
  function errorMessage(status) {
    if (status === 404 || status === 405 || status === 501) {
      return 'This deployment publishes the chat interface only, so the assistant backend cannot be reached here. Run the chat service locally to talk to the assistant.';
    }
    if (status === 503) {
      return 'The chatbot service is not configured. Set the Watson credentials in the server environment and try again.';
    }
    if (status === 504) {
      return 'The chatbot service took too long to answer. Please try again.';
    }
    return 'The chatbot service is not available right now. Please try again later.';
  }
}());
