// Administrator application for the UMKC Chatbot.
//
// The application authenticates against Firebase, then reads the chat
// messages that the Chat Bot writes to the Realtime Database so that an
// administrator can follow the conversation in real time.
var imageApp = angular.module('starter', ['ionic', 'ngCordova', 'firebase']);

// Initialize Firebase with the configuration from js/config.js
firebase.initializeApp(window.EUTILITY_CONFIG.firebase);

imageApp.run(function($ionicPlatform) {
  $ionicPlatform.ready(function() {
    if (window.cordova && window.cordova.plugins.Keyboard) {
      cordova.plugins.Keyboard.hideKeyboardAccessoryBar(true);
    }
    if (window.StatusBar) {
      StatusBar.styleDefault();
    }
  });
});

imageApp.config(function($stateProvider, $urlRouterProvider) {
  $stateProvider
    .state('firebase', {
      url: '/firebase',
      templateUrl: 'templates/firebase.html',
      controller: 'FirebaseController',
      cache: false
    })
    .state('secure', {
      url: '/secure',
      templateUrl: 'templates/secure.html',
      controller: 'SecureController'
    })
    .state('adminhome', {
      url: '/adminhome',
      templateUrl: 'templates/adminhome.html',
      controller: 'FirebaseController',
      cache: false
    });
  $urlRouterProvider.otherwise('/firebase');
});

imageApp.controller('FirebaseController', function($scope, $state, $firebaseAuth, $ionicPopup) {

  var fbAuth = $firebaseAuth();

  $scope.login = function(username, password) {
    fbAuth.$signInWithEmailAndPassword(username, password).then(function(authData) {
      $state.go('adminhome');
    }).catch(function(error) {
      console.error('ERROR: ' + error);
    });
  };

  $scope.register = function(username, password) {
    fbAuth.$createUserWithEmailAndPassword(username, password).then(function(userData) {
      return fbAuth.$signInWithEmailAndPassword(username, password);
    }).then(function(authData) {
      $state.go('adminhome');
    }).catch(function(error) {
      console.error('ERROR: ' + error);
    });
  };

  $scope.showPopup = function() {
    $scope.data = {};
    var myPopup = $ionicPopup.show({
      template: '<input type = "text" ng-model="data.model">',
      title: 'Add question',
      scope: $scope,
      buttons: [
        {text: 'Cancel'}, {
          text: '<b>Save</b>',
          type: 'button-positive',
          onTop: function(e) {
            if (!$scope.data.model) {
              e.preventDefault();
            } else {
              return $scope.data.model;
            }
          }
        }
      ]
    });
    myPopup.then(function(res) {
      console.log('Tapped!', res);
    });
  };

  // Reads the chat messages from the Realtime Database.
  // The signed in administrator is used when there is one, otherwise the
  // credentials entered on the screen are used to sign in.
  $scope.retrive = function(username, password) {
    var loadMessages = function() {
      var ref = firebase.database().ref();
      ref.on('value', gotData, errData);
    };

    var signedIn = fbAuth.$getAuth();
    if (signedIn) {
      loadMessages();
    } else if (username && password) {
      fbAuth.$signInWithEmailAndPassword(username, password).then(loadMessages, errData);
    } else {
      errData('Enter the administrator credentials first.');
    }

    function gotData(data) {
      var msgs = data.val();
      var keys = Object.keys(msgs);
      $scope.itemsList = [];
      for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        var message = msgs[k].message;
        var user = msgs[k].user;
        $scope.itemsList.push({ 'name': user, 'message': message });
      }
    }

    function errData(err) {
      console.error('ERROR: ' + err);
    }
  };
});

imageApp.controller('AdminHomeController', function($scope, $state, $firebaseAuth) {

  var fbAuth = $firebaseAuth();

  $scope.retrive = function(username, password) {
    var loadMessages = function() {
      var ref = firebase.database().ref();
      ref.on('value', gotData, errData);
    };

    var signedIn = fbAuth.$getAuth();
    if (signedIn) {
      loadMessages();
    } else if (username && password) {
      fbAuth.$signInWithEmailAndPassword(username, password).then(loadMessages, errData);
    } else {
      errData('Enter the administrator credentials first.');
    }

    function gotData(data) {
      var msgs = data.val();
      var keys = Object.keys(msgs);
      $scope.itemsList = [];
      for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        var message = msgs[k].message;
        var user = msgs[k].user;
        $scope.itemsList.push({ 'name': user, 'message': message });
      }
    }

    function errData(err) {
      console.error('ERROR: ' + err);
    }
  };
});

imageApp.controller('SecureController', function($scope, $ionicHistory, $firebaseObject, $firebaseArray, $firebaseAuth, $cordovaCamera, $state) {

  $ionicHistory.clearHistory(); // for clearing user login history

  $scope.images = [];
  $scope.fb = $firebaseAuth();
  var fbAuth = $scope.fb.$getAuth();
  var ref = firebase.database().ref();
  var obj = $firebaseObject(ref);
  if (fbAuth) {
    // capture the user reference in the data structure, it navigates to the
    // specific user page
    var userReference = ref.child('users/' + fbAuth.uid);
    // bind a specific node in firebase to an array object in angularjs
    var syncArray = $firebaseArray(userReference.child('images'));
    $scope.images = syncArray;
  } else {
    $state.go('firebase'); // directs to the login page
  }

  $scope.upload = function() {
    var options = {
      quality: 75,
      destinationType: Camera.DestinationType.DATA_URL,
      sourceType: Camera.PictureSourceType.CAMERA,
      allowEdit: true,
      encodingType: Camera.EncodingType.JPEG,
      popoverOptions: CameraPopoverOptions,
      targetWidth: 500,
      targetHeight: 500,
      saveToPhotoAlbum: false
    };
    $cordovaCamera.getPicture(options).then(function(imageData) {
      syncArray.$add({ image: imageData }).then(function() {
        alert('Image has been uploaded');
      });
    }, function(error) {
      console.error(error);
    });
  };
});
