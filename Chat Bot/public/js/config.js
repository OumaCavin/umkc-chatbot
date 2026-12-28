/**
 * Client side configuration for the chat interface.
 *
 * The Firebase web configuration is not a secret: it is delivered to every
 * browser that opens the chat page. It is kept in a single file so that it
 * can be replaced with the web configuration of your own Firebase project
 * before the application is deployed.
 *
 * The questions of the suggestions are the fallback for a deployment that
 * publishes the interface only, where the service cannot offer them.
 */
window.EUTILITY_CONFIG = {
  firebase: {
    apiKey: 'AIzaSyCFBE-nzOxJzSlOprMeSDdQI5I8phT-MZs',
    authDomain: 'user-chat-f892b.firebaseapp.com',
    databaseURL: 'https://user-chat-f892b.firebaseio.com',
    projectId: 'user-chat-f892b',
    storageBucket: 'user-chat-f892b.appspot.com',
    messagingSenderId: '912237082611'
  },
  suggestions: [
    'Where is the hospital?',
    'What are the timings of the clinic?',
    'List all the doctors',
    'Is a doctor available?',
    'What are the most common heart diseases?'
  ]
};
