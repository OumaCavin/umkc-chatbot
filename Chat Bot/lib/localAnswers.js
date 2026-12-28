/**
 * Answers questions from the workspace data that ships with the repository.
 *
 * The chat service can talk to the IBM Watson Conversation Service, but that
 * service is no longer available and the credentials live outside the
 * repository. This module answers the same questions from the workspace file
 * in the training folder, so the interface is usable without an IBM account.
 *
 * The workspace is the format of the retired Conversation Service: intents
 * with example phrases, entities with values and a tree of dialog nodes whose
 * conditions select one of the answers. The engine below reads that tree the
 * same way the service did: it recognises the intent, recognises the entity
 * values and then walks the tree to the node whose conditions are met.
 *
 * Every answer is marked as a local answer, so it is never confused with an
 * answer of the assistant.
 *
 * Author: Cavin Otieno <cavin.otieno012@gmail.com>
 */

'use strict';

var fs = require('fs');
var path = require('path');

var DEFAULT_WORKSPACE = path.join(__dirname, '..', 'training', 'hackathon.json');

// The workspace links to the appointment pages of a local server, which does
// not exist in a deployment. The link points at the documentation of the
// appointment pages instead.
var APPOINTMENT_LINK = 'https://github.com/OumaCavin/umkc-chatbot#appointment-pages';

// Words that carry no meaning when an intent is recognised.
var STOP_WORDS = [
  'a', 'an', 'the', 'is', 'are', 'am', 'i', 'me', 'my', 'we', 'our', 'you',
  'your', 'of', 'for', 'to', 'in', 'on', 'at', 'do', 'does', 'did', 'can',
  'could', 'would', 'please', 'tell', 'show', 'give', 'get', 'need', 'want',
  'it', 'this', 'that', 'and', 'or', 'but', 'with', 'about', 'there', 'have',
  'has', 'was', 'were', 'be', 'been', 'am', 's', 't'
];

// Phrases that stand in for a value of an entity. The workspace of the
// repository misses the definition of the hospital_reply entity, so the
// conditions of the dialog nodes are the only place where its values live.
var SYNONYMS = {
  address: ['where', 'location', 'situated', 'directions', 'address'],
  contact: ['call', 'phone', 'number', 'contact', 'reach'],
  mail: ['email', 'mail', 'gmail', 'write'],
  list: ['list', 'names', 'all', 'who', 'which'],
  details: ['detail', 'details', 'information', 'info', 'about', 'profile'],
  email: ['email', 'mail', 'gmail', 'contact'],
  call: ['call', 'phone', 'number', 'reach'],
  appointment: ['appointment', 'booking', 'book', 'schedule', 'timings', 'hours', 'available']
};

// The values of the entity of the doctors that describe what a question is
// about. The other values of that entity are the names of the doctors.
var DOCTOR_ENTITY = 'Doctors_reply';
var DOCTOR_KINDS = ['appointment', 'call', 'details', 'email', 'list'];

// The ways a question can begin. The questions that read like a question are
// offered to a visitor first.
var QUESTION_STEMS = [
  'where', 'what', 'list', 'is', 'show', 'tell', 'which', 'who', 'when', 'how',
  'can', 'do', 'best', 'chest', 'most common', 'specialization', 'specialized',
  'contact', 'email', 'call', 'medical', 'ratings', 'the location'
];

var GREETING = 'Welcome to the UMKC Chatbot. Ask about a doctor, heart symptoms or hospital services.';

function tokenize(text) {
  var words = String(text || '').toLowerCase().split(/[^a-z0-9]+/);
  var tokens = [];
  for (var i = 0; i < words.length; i++) {
    var word = words[i];
    if (!word || STOP_WORDS.indexOf(word) !== -1) {
      continue;
    }
    tokens.push(word);
  }
  return tokens;
}

// Stems a word so that "doctors" and "doctor" count as the same word.
function stem(word) {
  var stemmed = String(word).toLowerCase();
  if (stemmed.length > 3 && stemmed.slice(-1) === 's') {
    return stemmed.slice(0, -1);
  }
  return stemmed;
}

function stems(tokens) {
  var result = [];
  for (var i = 0; i < tokens.length; i++) {
    result.push(stem(tokens[i]));
  }
  return result;
}

// Reads the condition of a dialog node. The conditions of the workspace look
// like "@Doctors_reply:list" or "@Doctors_reply:Bob && @Doctors_reply:details".
function parseConditions(condition) {
  var parsed = [];
  if (!condition) {
    return parsed;
  }
  var parts = String(condition).split('&&');
  for (var i = 0; i < parts.length; i++) {
    var part = parts[i].trim();
    var entity = part.match(/^@([A-Za-z0-9_]+):([A-Za-z0-9_]+)$/);
    if (entity) {
      parsed.push({ entity: entity[1], value: entity[2] });
      continue;
    }
    var intent = part.match(/^#([A-Za-z0-9_]+)$/);
    if (intent) {
      parsed.push({ intent: intent[1] });
      continue;
    }
    // A condition may name an entity without a value, which is how the
    // branches of the workspace are marked.
    var entityOnly = part.match(/^@([A-Za-z0-9_]+)$/);
    if (entityOnly) {
      parsed.push({ entity: entityOnly[1] });
    }
  }
  return parsed;
}

// Reads the workspace. The file is required first, because the bundler
// of the deployment keeps a required file inside the function, while a file
// that is only read at runtime can be left out of it.
function loadWorkspace(workspacePath) {
  try {
    return require('../training/hackathon.json');
  } catch (error) {
    return JSON.parse(fs.readFileSync(workspacePath || DEFAULT_WORKSPACE, 'utf8'));
  }
}

function LocalAnswers(workspacePath) {
  this.workspace = loadWorkspace(workspacePath);
  this.intents = [];
  this.nodes = {};
  this.children = {};
  this.roots = [];
  this.load();
}

LocalAnswers.prototype.load = function() {
  var workspace = this.workspace;
  var i;

  this.intents = [];
  for (i = 0; i < (workspace.intents || []).length; i++) {
    var intent = workspace.intents[i];
    var examples = [];
    for (var e = 0; e < (intent.examples || []).length; e++) {
      examples.push(intent.examples[e].text);
    }
    this.intents.push({
      name: intent.intent,
      examples: examples,
      exampleTokens: examples.map(function(example) { return stems(tokenize(example)); }),
      nameTokens: stems(tokenize(intent.intent))
    });
  }

  this.nodes = {};
  this.children = {};
  this.roots = [];
  for (i = 0; i < (workspace.dialog_nodes || []).length; i++) {
    var node = workspace.dialog_nodes[i];
    this.nodes[node.dialog_node] = node;
    if (node.parent) {
      if (!this.children[node.parent]) {
        this.children[node.parent] = [];
      }
      this.children[node.parent].push(node);
    } else {
      this.roots.push(node);
    }
  }

  // The values of every entity, including the ones that the workspace only
  // mentions in the conditions of its dialog nodes.
  this.entityValues = {};
  for (i = 0; i < (workspace.entities || []).length; i++) {
    var entity = workspace.entities[i];
    var values = [];
    for (var v = 0; v < (entity.values || []).length; v++) {
      values.push(entity.values[v].value);
    }
    this.entityValues[entity.entity] = values;
  }
  var nodeNames = Object.keys(this.nodes);
  for (i = 0; i < nodeNames.length; i++) {
    var conditions = parseConditions(this.nodes[nodeNames[i]].conditions);
    for (var c = 0; c < conditions.length; c++) {
      if (conditions[c].entity && conditions[c].value) {
        if (!this.entityValues[conditions[c].entity]) {
          this.entityValues[conditions[c].entity] = [];
        }
        if (this.entityValues[conditions[c].entity].indexOf(conditions[c].value) === -1) {
          this.entityValues[conditions[c].entity].push(conditions[c].value);
        }
      }
    }
  }

  // Every root knows the entity values of its own branch, which are a strong
  // signal for the intent of a question.
  this.branchValues = {};
  this.branchIntent = {};
  for (i = 0; i < this.roots.length; i++) {
    var root = this.roots[i];
    var collected = [];
    var intentName = null;
    var rootConditions = parseConditions(root.conditions);
    for (var r = 0; r < rootConditions.length; r++) {
      if (rootConditions[r].intent) {
        intentName = rootConditions[r].intent;
      }
    }
    this.collectBranch(root.dialog_node, collected);
    this.branchValues[root.dialog_node] = collected;
    this.branchIntent[root.dialog_node] = intentName;
  }
};

// Collects the entity values that are used below a dialog node.
LocalAnswers.prototype.collectBranch = function(nodeId, values) {
  var node = this.nodes[nodeId];
  if (!node) {
    return;
  }
  var conditions = parseConditions(node.conditions);
  for (var i = 0; i < conditions.length; i++) {
    if (conditions[i].entity && values.indexOf(conditions[i].value) === -1) {
      values.push(conditions[i].value);
    }
  }
  var children = this.children[nodeId] || [];
  for (var c = 0; c < children.length; c++) {
    this.collectBranch(children[c].dialog_node, values);
  }
};

// Finds the root of the branch that belongs to an intent.
LocalAnswers.prototype.rootForIntent = function(intentName) {
  for (var i = 0; i < this.roots.length; i++) {
    var root = this.roots[i];
    if (this.branchIntent[root.dialog_node] === intentName) {
      return root;
    }
    var conditions = parseConditions(root.conditions);
    for (var c = 0; c < conditions.length; c++) {
      if (conditions[c].entity) {
        var entity = stem(conditions[c].entity.replace(/_reply$/, ''));
        if (entity === stem(intentName)) {
          return root;
        }
      }
      if (conditions[c].intent && stem(conditions[c].intent) === stem(intentName)) {
        return root;
      }
    }
  }
  return null;
};

// Recognises the entity values that the question mentions.
LocalAnswers.prototype.detectEntities = function(tokens) {
  var detected = {};
  var names = Object.keys(this.entityValues);
  for (var i = 0; i < names.length; i++) {
    var values = this.entityValues[names[i]];
    for (var v = 0; v < values.length; v++) {
      var raw = String(values[v]).toLowerCase();
      var value = stem(raw);
      if (!value) {
        continue;
      }
      var found = tokens.indexOf(value) !== -1;
      if (!found) {
        // The synonyms are written with the word as it appears in the
        // workspace, so they are looked up before the word is stemmed.
        var alternatives = SYNONYMS[raw] || SYNONYMS[value] || [];
        for (var a = 0; a < alternatives.length && !found; a++) {
          found = tokens.indexOf(stem(alternatives[a])) !== -1;
        }
      }
      if (found) {
        detected[names[i]] = detected[names[i]] || [];
        detected[names[i]].push(String(values[v]));
      }
    }
  }
  return detected;
};

// Recognises the intent of a question.
LocalAnswers.prototype.detectIntent = function(tokens) {
  var best = null;
  var bestScore = 0;
  for (var i = 0; i < this.intents.length; i++) {
    var intent = this.intents[i];
    var exampleScore = 0;
    for (var e = 0; e < intent.exampleTokens.length; e++) {
      var example = intent.exampleTokens[e];
      var hits = 0;
      for (var t = 0; t < example.length; t++) {
        if (tokens.indexOf(example[t]) !== -1) {
          hits++;
        }
      }
      if (example.length && hits / example.length > exampleScore) {
        exampleScore = hits / example.length;
      }
    }
    var nameScore = 0;
    for (var n = 0; n < intent.nameTokens.length; n++) {
      if (tokens.indexOf(intent.nameTokens[n]) !== -1) {
        nameScore = 1;
      }
    }
    var entityScore = 0;
    var root = this.rootForIntent(intent.name);
    if (root) {
      var branchValues = this.branchValues[root.dialog_node] || [];
      for (var b = 0; b < branchValues.length; b++) {
        if (tokens.indexOf(stem(String(branchValues[b]).toLowerCase())) !== -1) {
          entityScore = 1;
        }
      }
    }
    var score = Math.max(exampleScore, nameScore) + 0.6 * entityScore;
    if (score > bestScore) {
      bestScore = score;
      best = intent.name;
    }
  }
  if (bestScore < 0.4) {
    return null;
  }
  return best;
};

// The answers of a dialog node.
LocalAnswers.prototype.answersOf = function(node) {
  if (!node || !node.output || !node.output.text || !node.output.text.values) {
    return [];
  }
  var values = node.output.text.values;
  var answers = [];
  for (var i = 0; i < values.length; i++) {
    var value = String(values[i]).replace(/\\@/g, '@');
    value = value.replace(/http:\/\/localhost:8080\/com\.pavan\.conversation\/index\.jsp/g, APPOINTMENT_LINK);
    if (value.trim()) {
      answers.push(value);
    }
  }
  return answers;
};

// All answers of a branch. The nodes with the fewest conditions come first,
// because they answer the most general question of the branch.
LocalAnswers.prototype.branchAnswers = function(root) {
  var answers = [];
  var children = (this.children[root.dialog_node] || []).slice(0);
  children.sort(function(left, right) {
    return parseConditions(left.conditions).length - parseConditions(right.conditions).length;
  });
  for (var i = 0; i < children.length; i++) {
    var childAnswers = this.answersOf(children[i]);
    for (var a = 0; a < childAnswers.length; a++) {
      answers.push(childAnswers[a]);
    }
  }
  return answers;
};

// Picks the answer of a question.
LocalAnswers.prototype.answer = function(text, callback) {
  var question = String(text || '').trim();
  if (!question) {
    return callback(null, GREETING);
  }
  var tokens = stems(tokenize(question));
  var intentName = this.detectIntent(tokens);
  if (!intentName) {
    return callback(null, this.unknownAnswer());
  }
  var root = this.rootForIntent(intentName);
  if (!root) {
    return callback(null, this.unknownAnswer());
  }
  var detected = this.detectEntities(tokens);
  var children = this.children[root.dialog_node] || [];
  var exact = null;
  var candidates = [];
  for (var i = 0; i < children.length; i++) {
    var conditions = parseConditions(children[i].conditions);
    if (!conditions.length) {
      continue;
    }
    var hits = 0;
    var possible = true;
    var satisfied = [];
    for (var c = 0; c < conditions.length; c++) {
      if (!conditions[c].entity) {
        continue;
      }
      var found = detected[conditions[c].entity] || [];
      var match = false;
      for (var f = 0; f < found.length; f++) {
        if (stem(String(found[f]).toLowerCase()) === stem(conditions[c].value)) {
          match = true;
        }
      }
      if (match) {
        hits++;
        satisfied.push(stem(conditions[c].value));
      } else {
        possible = false;
      }
    }
    if (possible && hits === conditions.length && hits > 0) {
      if (!exact) {
        exact = children[i];
      }
    } else if (hits > 0 && hits * 2 >= conditions.length) {
      candidates.push({ node: children[i], hits: hits, satisfied: satisfied });
    }
  }
  var partial = this.closestCandidate(candidates);
  var node = exact || partial;
  var answers = node ? this.answersOf(node) : [];
  if (!answers.length) {
    answers = this.branchAnswers(root);
  }
  if (!answers.length) {
    answers = this.branchAnswers(root);
  }
  if (!answers.length) {
    return callback(null, this.unknownAnswer());
  }
  if (answers.length > 4) {
    answers = answers.slice(0, 4);
    answers.push('...');
  }
  return callback(null, answers.join(' | '));
};

// Picks the candidate that fits the question best. Candidates that meet
// the same number of conditions are separated by the condition that only one
// of them meets, so a question about an address does not end up with the
// phone number of the same branch.
LocalAnswers.prototype.closestCandidate = function(candidates) {
  if (!candidates.length) {
    return null;
  }
  var best = null;
  var bestHits = 0;
  for (var i = 0; i < candidates.length; i++) {
    if (candidates[i].hits > bestHits) {
      bestHits = candidates[i].hits;
      best = candidates[i];
    }
  }
  var tied = [];
  for (var t = 0; t < candidates.length; t++) {
    if (candidates[t].hits === bestHits) {
      tied.push(candidates[t]);
    }
  }
  if (tied.length < 2) {
    return best ? best.node : null;
  }
  var shared = null;
  for (var s = 0; s < tied.length; s++) {
    var values = tied[s].satisfied;
    if (shared === null) {
      shared = values.slice();
      continue;
    }
    var next = [];
    for (var v = 0; v < shared.length; v++) {
      if (values.indexOf(shared[v]) !== -1) {
        next.push(shared[v]);
      }
    }
    shared = next;
  }
  for (var u = 0; u < tied.length; u++) {
    for (var w = 0; w < tied[u].satisfied.length; w++) {
      if (shared.indexOf(tied[u].satisfied[w]) === -1) {
        return tied[u].node;
      }
    }
  }
  return tied[0].node;
};

// The questions that the assistant can answer. They are the example phrases
// of the intents of the workspace, so a question that is offered here is a
// question that the workspace knows the answer of.
LocalAnswers.prototype.suggestions = function(limit) {
  var max = limit || 5;
  var names = this.personNames();
  var candidates = [];
  for (var i = 0; i < this.intents.length; i++) {
    var examples = this.intents[i].examples || [];
    for (var e = 0; e < examples.length; e++) {
      var text = String(examples[e]).replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
      if (!text || mentionsName(text, names)) {
        continue;
      }
      candidates.push({
        text: capitalize(text),
        intent: this.intents[i].name,
        rank: questionRank(text)
      });
    }
  }
  // The questions that read like a question come first, and no intent offers
  // more than two of them, so that the list covers every topic.
  candidates.sort(function(a, b) {
    return a.rank - b.rank;
  });
  var chosen = [];
  var perIntent = {};
  for (var c = 0; c < candidates.length && chosen.length < max; c++) {
    var candidate = candidates[c];
    var used = perIntent[candidate.intent] || 0;
    if (used >= 2) {
      continue;
    }
    perIntent[candidate.intent] = used + 1;
    chosen.push(candidate.text);
  }
  return chosen;
};

// The names of the doctors. A question that names one doctor is not a
// general question, so it is not offered to a visitor.
LocalAnswers.prototype.personNames = function() {
  var names = [];
  var values = this.entityValues[DOCTOR_ENTITY] || [];
  for (var v = 0; v < values.length; v++) {
    var value = String(values[v]).toLowerCase();
    if (DOCTOR_KINDS.indexOf(value) !== -1) {
      continue;
    }
    var name = stem(value);
    if (name && names.indexOf(name) === -1) {
      names.push(name);
    }
  }
  return names;
};

// Tells whether a question names one of the doctors.
function mentionsName(text, names) {
  if (!names.length) {
    return false;
  }
  var tokens = stems(tokenize(text));
  for (var i = 0; i < tokens.length; i++) {
    if (names.indexOf(tokens[i]) !== -1) {
      return true;
    }
  }
  return false;
}

// The first letter of a question is a capital, because a question is read
// as a sentence in the interface.
function capitalize(text) {
  var value = String(text);
  if (!value.length) {
    return value;
  }
  return value.charAt(0).toUpperCase() + value.slice(1);
}

// The place of a question in the list of the questions that read like a
// question. A question that begins with none of them comes last.
function questionRank(text) {
  var lower = String(text).toLowerCase();
  for (var i = 0; i < QUESTION_STEMS.length; i++) {
    if (lower.indexOf(QUESTION_STEMS[i]) === 0) {
      return i;
    }
  }
  return QUESTION_STEMS.length;
}

// The answer to a question that no intent matches.
LocalAnswers.prototype.unknownAnswer = function() {
  return 'I do not have an answer for that. I know about the doctors (list, details, email, ' +
    'call and appointments), about heart symptoms and about the hospital.';
};

module.exports = LocalAnswers;
module.exports.GREETING = GREETING;
