/**
 * Client side configuration for the chat interface.
 *
 * The message log that feeds the administrator application is off by
 * default, so that no question of a visitor leaves the deployment. To turn
 * it on, set the web configuration of your own Firebase project below and
 * add the Firebase script to the head of the page:
 *
 *   <script src="https://www.gstatic.com/firebasejs/3.8.0/firebase.js"></script>
 *
 * The web configuration of Firebase is not a secret: it is delivered to
 * every browser that opens the chat page.
 *
 * The questions of the suggestions are the fallback for a deployment that
 * publishes the interface only, where the service cannot offer them.
 */
window.EUTILITY_CONFIG = {
  // The web configuration of the Firebase project of the message log. It is
  // empty as long as the message log is off.
  firebase: null,

  // The questions that the assistant can answer.
  suggestions: [
    'Where is the hospital?',
    'What are the timings of the clinic?',
    'List all the doctors',
    'Is a doctor available?',
    'What are the most common heart diseases?'
  ]
};
