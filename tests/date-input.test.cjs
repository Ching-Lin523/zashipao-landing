const { test } = require('node:test');
const assert = require('node:assert/strict');
const ts = require('typescript');
const fs = require('node:fs');
const vm = require('node:vm');
const api = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/dateInput.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
}).outputText, { exports: api, Date });

test('prefills the device calendar day and time across UTC date boundaries', () => {
  const previous = process.env.TZ;
  try {
    process.env.TZ = 'America/Los_Angeles';
    const fields = api.localDateTimeFields('2026-12-19T06:00:00Z');
    assert.equal(fields.date, '2026-12-18');
    assert.equal(fields.time, '22:00');
    process.env.TZ = 'Asia/Taipei';
    const taipei = api.localDateTimeFields('2026-12-19T06:00:00Z');
    assert.equal(taipei.date, '2026-12-19');
    assert.equal(taipei.time, '14:00');
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
});

test('retains a legacy non-quarter-hour start without rounding or duplicates', () => {
  const options = api.sessionTimeOptions('23:32');
  assert.ok(options.includes('23:32'));
  assert.equal(options.length, 97);
  assert.equal(options[options.indexOf('23:32') - 1], '23:30');
  assert.equal(api.sessionTimeOptions('22:00').length, 96);
});

test('picker respects disabled fields and falls back to keyboard entry', () => {
  let opened = 0;
  let focused = 0;
  const input = { matches: () => false, readOnly: false, showPicker: () => opened++, focus: () => focused++ };
  api.openDatePicker({currentTarget: input});
  assert.equal(opened, 1);
  input.matches = () => true;
  api.openDatePicker({currentTarget: input});
  assert.equal(opened, 1);
  input.matches = () => false;
  input.showPicker = () => { throw new Error('unsupported'); };
  api.openDatePicker({currentTarget: input});
  assert.equal(focused, 1);
});
