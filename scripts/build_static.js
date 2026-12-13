#!/usr/bin/env node
/**
 * Copies the chat interface into the public folder of the repository so that
 * the Vercel deployment can publish it as static assets.
 *
 * The serverless function has to sit at the root of the repository, because
 * the name of a Vercel function must not contain a space and the chat
 * service lives in a folder whose name has one. The interface itself is
 * copied here for the same reason: the deployment root is the repository.
 *
 * Author: Cavin Otieno <cavin.otieno012@gmail.com>
 */

'use strict';

var fs = require('fs');
var path = require('path');

var source = path.join(__dirname, '..', 'Chat Bot', 'public');
var target = path.join(__dirname, '..', 'public');

function copyDirectory(from, to) {
  fs.mkdirSync(to, { recursive: true });
  fs.readdirSync(from, { withFileTypes: true }).forEach(function(entry) {
    var sourcePath = path.join(from, entry.name);
    var targetPath = path.join(to, entry.name);
    if (entry.isDirectory()) {
      copyDirectory(sourcePath, targetPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(sourcePath, targetPath);
    }
  });
}

if (!fs.existsSync(source)) {
  console.error('The chat interface is missing at ' + source);
  process.exit(1);
}

fs.rmSync(target, { recursive: true, force: true });
copyDirectory(source, target);
console.log('Published the chat interface to ' + target);
