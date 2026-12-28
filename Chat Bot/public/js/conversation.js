// The ConversationPanel module is designed to handle
// all display and behaviors of the conversation column of the app.
/* eslint no-unused-vars: "off" */
/* global Api: true, Common: true, firebase: true */

var ConversationPanel = (function() {
  var settings = {
    selectors: {
      chatBox: '#scrollingChat',
      fromUser: '.from-user',
      fromWatson: '.from-watson',
      latest: '.latest',
      suggestions: '.suggestions'
    },
    authorTypes: {
      user: 'user',
      watson: 'watson'
    },
    welcomeMessage: 'Welcome to the UMKC Chatbot. Ask about a doctor, heart symptoms or hospital services.'
  };

  // The placeholder that is shown while the assistant prepares an answer and
  // the timer that removes it when no answer ever arrives.
  var pendingMessage = null;
  var pendingTimer = null;

  // The questions that the service offers. They are shown once, before the
  // visitor asks a question of its own.
  var suggestionsShown = false;
  var questionSent = false;

  // The message log of the administrator application. It stays empty as
  // long as the interface is not configured for it.
  var messageLog = null;

  // Publicly accessible methods defined
  return {
    init: init,
    inputKeyDown: inputKeyDown
  };

  // Initialize the module
  function init() {
    // The message log of the administrator application is opened when the
    // configuration of the interface holds a Firebase project.
    messageLog = setupMessageLog();

    chatUpdateSetup();
    Api.sendRequest('', null);
    setupInputBox();
  }

  // Set up callbacks on payload setters in Api module
  // This causes the displayMessage function to be called when messages are sent / received
  function chatUpdateSetup() {
    var currentRequestPayloadSetter = Api.setRequestPayload;
    Api.setRequestPayload = function(newPayloadStr) {
      currentRequestPayloadSetter.call(Api, newPayloadStr);
      displayMessage(JSON.parse(newPayloadStr), settings.authorTypes.user);
    };

    var currentResponsePayloadSetter = Api.setResponsePayload;
    Api.setResponsePayload = function(newPayloadStr) {
      currentResponsePayloadSetter.call(Api, newPayloadStr);
      hidePending();
      var payload = JSON.parse(newPayloadStr);
      displayMessage(payload, settings.authorTypes.watson);
      showSuggestions(payload);
    };

    var currentErrorPayloadSetter = Api.setErrorPayload;
    Api.setErrorPayload = function(newPayloadStr, status, isGreeting) {
      currentErrorPayloadSetter.call(Api, newPayloadStr, status, isGreeting);
      hidePending();
      var payload = Api.getErrorPayload();
      if (payload.isGreeting) {
        // The service did not answer the greeting request, so the local
        // welcome message is shown instead of an error.
        displayMessage({ output: { text: settings.welcomeMessage } }, settings.authorTypes.watson);
      } else {
        displayMessage(payload, settings.authorTypes.watson);
      }
      showSuggestions(null);
    };
  }

  // Set up the input box to underline text as it is typed.
  // The input always fills the width of the composer, so only the state of
  // the field has to follow the text that was typed.
  function setupInputBox() {
    var input = document.getElementById('textInput');

    function adjustInput() {
      if (input.value === '') {
        // If the input box is empty, remove the underline
        input.classList.remove('underline');
      } else {
        input.classList.add('underline');
      }
    }

    // Any time the input changes, adjust the state of the input box
    input.addEventListener('input', adjustInput);

    // Trigger the input event once to set up the input box
    Common.fireEvent(input, 'input');
  }

  // Display a user or Watson message that has just been sent/received
  function displayMessage(newPayload, typeValue) {
    var isUser = isUserMessage(typeValue);
    var textExists = (newPayload.input && newPayload.input.text)
      || (newPayload.output && newPayload.output.text);
    if (isUser !== null && textExists) {
      // Create new message DOM element
      var messageDivs = buildMessageDomElements(newPayload, isUser);
      var chatBoxElement = document.querySelector(settings.selectors.chatBox);
      var previousLatest = chatBoxElement.querySelectorAll((isUser
              ? settings.selectors.fromUser : settings.selectors.fromWatson)
              + settings.selectors.latest);
      // Previous "latest" message is no longer the most recent
      if (previousLatest) {
        Common.listForEach(previousLatest, function(element) {
          element.classList.remove('latest');
        });
      }

      messageDivs.forEach(function(currentDiv) {
        chatBoxElement.appendChild(currentDiv);
        // Class to start fade in animation
        currentDiv.classList.add('load');
      });
      // Move chat to the most recent messages when new messages are added
      scrollToChatBottom();
    }
  }

  // Checks if the given typeValue matches with the user "name", the Watson "name", or neither
  // Returns true if user, false if Watson, and null if neither
  // Used to keep track of whether a message was from the user or Watson
  function isUserMessage(typeValue) {
    if (typeValue === settings.authorTypes.user) {
      return true;
    } else if (typeValue === settings.authorTypes.watson) {
      return false;
    }
    return null;
  }

  // Constructs new DOM element from a message payload
  function buildMessageDomElements(newPayload, isUser) {
    var textArray = isUser ? newPayload.input.text : newPayload.output.text;
    if (Object.prototype.toString.call(textArray) !== '[object Array]') {
      textArray = [textArray];
    }
    var messageArray = [];

    textArray.forEach(function(currentText) {
      if (currentText) {
        var messageJson = {
          // <div class='segments'>
          'tagName': 'div',
          'classNames': ['segments'],
          'children': [{
            // <div class='from-user/from-watson latest'>
            'tagName': 'div',
            'classNames': [(isUser ? 'from-user' : 'from-watson'), 'latest', ((messageArray.length === 0) ? 'top' : 'sub')],
            'children': [{
              // <div class='message-inner'>
              'tagName': 'div',
              'classNames': ['message-inner'],
              'children': [{
                // <p>{messageText}</p>
                'tagName': 'p',
                'text': currentText
              }]
            }]
          }]
        };
        messageArray.push(Common.buildDomElement(messageJson));
      }
    });

    return messageArray;
  }

  // Scroll to the bottom of the chat window (to the most recent messages)
  // Note: This method will bring the most recent user message into view,
  //   even if the most recent message is from Watson.
  //   This is done so that the "context" of the conversation is maintained in the view,
  //   even if the Watson message is long.
  function scrollToChatBottom() {
    var scrollingChat = document.querySelector('#scrollingChat');

    // Scroll to the latest message sent by the user
    var scrollEl = scrollingChat.querySelector(settings.selectors.fromUser
            + settings.selectors.latest);
    if (scrollEl) {
      scrollingChat.scrollTop = scrollEl.offsetTop;
    }
  }

  // Shows a placeholder while the assistant is preparing an answer.
  function showPending() {
    hidePending();
    var pendingJson = {
      'tagName': 'div',
      'classNames': ['from-watson', 'latest', 'top'],
      'children': [{
        'tagName': 'div',
        'classNames': ['message-inner'],
        'children': [{
          'tagName': 'p',
          'text': 'The assistant is writing an answer...'
        }]
      }]
    };
    pendingMessage = Common.buildDomElement(pendingJson);
    pendingMessage.classList.add('load');
    var chatBoxElement = document.querySelector(settings.selectors.chatBox);
    chatBoxElement.appendChild(pendingMessage);
    scrollToChatBottom();
    // The placeholder is removed as soon as the answer arrives. The timer is
    // a safety net for a request that never comes back.
    pendingTimer = setTimeout(hidePending, 20000);
  }

  // Removes the placeholder of the pending answer.
  function hidePending() {
    if (pendingTimer) {
      clearTimeout(pendingTimer);
      pendingTimer = null;
    }
    if (pendingMessage && pendingMessage.parentNode) {
      pendingMessage.parentNode.removeChild(pendingMessage);
    }
    pendingMessage = null;
  }

  // The questions that the visitor can click on. The service sends them with
  // the greeting, and the configuration of the interface holds them for a
  // deployment that publishes the interface only.
  function offeredQuestions(payload) {
    if (payload && payload.suggestions && payload.suggestions.length) {
      return payload.suggestions;
    }
    var config = window.EUTILITY_CONFIG || {};
    if (config.suggestions && config.suggestions.length) {
      return config.suggestions;
    }
    return [];
  }

  // Shows the questions that the assistant can answer.
  function showSuggestions(payload) {
    if (suggestionsShown || questionSent) {
      return;
    }
    var questions = offeredQuestions(payload);
    if (!questions.length) {
      return;
    }
    suggestionsShown = true;

    var container = document.createElement('div');
    container.className = 'suggestions';

    var label = document.createElement('span');
    label.className = 'suggestions__label';
    label.textContent = 'Try one of these questions:';
    container.appendChild(label);

    questions.forEach(function(question) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'suggestions__chip';
      button.textContent = question;
      button.addEventListener('click', function() {
        sendQuestion(question);
      });
      container.appendChild(button);
    });

    var chatBoxElement = document.querySelector(settings.selectors.chatBox);
    chatBoxElement.appendChild(container);
    scrollToChatBottom();
  }

  // Removes the questions from the conversation.
  function removeSuggestions() {
    var elements = document.querySelectorAll(settings.selectors.suggestions);
    Common.listForEach(elements, function(element) {
      if (element.parentNode) {
        element.parentNode.removeChild(element);
      }
    });
  }

  // Sends a question of the visitor, the same way the keyboard does.
  function sendQuestion(text) {
    questionSent = true;
    removeSuggestions();

    var inputBox = document.getElementById('textInput');

    // Retrieve the context from the previous server response
    var context;
    var latestResponse = Api.getResponsePayload();
    if (latestResponse) {
      context = latestResponse.context;
    }

    // Send the visitor message. The request payload is displayed before the
    // request is sent, so the placeholder of the pending answer has to be
    // added afterwards to keep the order of the conversation.
    Api.sendRequest(text, context);
    showPending();

    // Clear input box for further messages
    inputBox.value = '';
    Common.fireEvent(inputBox, 'input');
    inputBox.focus();
  }

  // Opens the message log, when the interface is configured for it.
  function setupMessageLog() {
    var config = window.EUTILITY_CONFIG || {};
    if (!config.firebase) {
      // The message log is off, so no question of a visitor is stored.
      return null;
    }
    if (typeof firebase === 'undefined') {
      /* eslint-disable no-console */
      console.error('The message log needs the Firebase script in the page.');
      /* eslint-enable no-console */
      return null;
    }
    try {
      firebase.initializeApp(config.firebase);
      return firebase.database();
    } catch (error) {
      // The message log only feeds the administrator application, so a
      // project that cannot be opened must not break the conversation.
      /* eslint-disable no-console */
      console.error('The message log could not be opened: ' + error);
      /* eslint-enable no-console */
      return null;
    }
  }

  // Stores a question of the visitor in the message log.
  function logMessage(message) {
    if (!messageLog) {
      return;
    }
    try {
      var ref = messageLog.ref('messages');
      var write = ref.push({
        user: 'Guest',
        message: message
      });
      if (write && typeof write.then === 'function') {
        write.catch(function(error) {
          /* eslint-disable no-console */
          console.error('The message could not be stored: ' + error);
          /* eslint-enable no-console */
        });
      }
    } catch (error) {
      /* eslint-disable no-console */
      console.error('The message could not be stored: ' + error);
      /* eslint-enable no-console */
    }
  }

  // Handles the submission of input
  function inputKeyDown(event, inputBox) {
    // Submit on enter key, dis-allowing blank messages
    if (event.keyCode === 13 && inputBox.value) {
      // Store the message in the Firebase Realtime Database so that the
      // administrator application can display it.
      logMessage(inputBox.value);

      sendQuestion(inputBox.value);
    }
  }
}());
