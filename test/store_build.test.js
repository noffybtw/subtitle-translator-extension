// The public tree is the 1.22.0 store build: these tests pin the parts a reader of the
// repo relies on (manifest surface and locales), so a drift from the store build shows up.
'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');
var vm = require('vm');
var u = require('./unit.js');

var manifest = JSON.parse(u.read('manifest.json'));

test('manifest: version 1.22.0, MV3, permissions and hosts of the store build', function () {
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.version, '1.22.0');
  assert.deepEqual(manifest.permissions, ['storage', 'activeTab', 'contextMenus']);
  assert.deepEqual(manifest.host_permissions, ['https://api-free.deepl.com/*', 'https://api.deepl.com/*']);
  assert.equal(manifest.background.service_worker, 'background.js');
});

test('one version everywhere: manifest, package.json, newest entry of CHANGELOG.md, README', function () {
  var read = function (f) { return fs.readFileSync(path.join(u.BASE, f), 'utf8'); };
  assert.equal(JSON.parse(read('package.json')).version, manifest.version);
  assert.equal(/^## (\d+\.\d+\.\d+) - \d{4}-\d{2}-\d{2}$/m.exec(read('CHANGELOG.md'))[1], manifest.version);
  assert.ok(read('README.md').indexOf('version ' + manifest.version + ', as published') !== -1, 'README names another version');
});

test('manifest: every referenced file exists in extension/', function () {
  var files = [manifest.background.service_worker, manifest.action.default_popup]
    .concat(Object.values(manifest.icons));
  manifest.content_scripts.forEach(function (cs) { files = files.concat(cs.js); });
  files.forEach(function (f) {
    assert.ok(fs.existsSync(path.join(u.EXT, f)), 'missing ' + f);
  });
});

test('locales: each _locales folder has messages.json with extName and extDesc, default locale present', function (t) {
  var dir = path.join(u.EXT, '_locales');
  var locales = fs.readdirSync(dir).filter(function (n) {
    return fs.existsSync(path.join(dir, n, 'messages.json'));
  });
  t.diagnostic('locales: ' + locales.length);
  assert.equal(locales.length, 17);
  assert.ok(locales.indexOf(manifest.default_locale) !== -1);
  locales.forEach(function (n) {
    var m = JSON.parse(fs.readFileSync(path.join(dir, n, 'messages.json'), 'utf8'));
    assert.ok(m.extName && m.extName.message, n + ': extName');
    assert.ok(m.extDesc && m.extDesc.message, n + ': extDesc');
  });
});

test('features: typed text to DeepL stays off in this build (deepl-user-text)', function () {
  // extension/PRIVACY.md says typed text does not go over the network; features.js keeps
  // this switch off until the policy covers it.
  var ctx = vm.createContext({});
  vm.runInContext(u.read('features.js'), ctx);
  assert.equal(typeof ctx.isProFeatureEnabled, 'function');
  assert.equal(ctx.isProFeatureEnabled('deepl-user-text'), false);
});
