import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderRich } from '../plugins/dots-in-telegram/relay/dist/server/rich.js';
const card = { heading: 'Тест', paragraph: 'Привіт 🦆!' };
const url = 'https://docs.telegram.org/path#heading';
const render = (a) => renderRich({ ...card, ...a }, (x) => x !== 'private');
test('valid link, Unicode bold', () => {
  let x = render({ bold: '🦆', button: { label: 'Далі', url } });
  assert.equal(x.blocks[2].buttons[0].url, url);
  assert.deepEqual(x.blocks[1].text, ['Привіт ', { type: 'bold', text: '🦆' }, '!']);
  assert.equal(render({}).blocks[1].text, card.paragraph);
});
test('reject invalid text', () => {
  for (let a of [
    { heading: ' ' },
    { heading: false },
    { heading: 'private' },
    { heading: 'a'.repeat(121) },
    { paragraph: '<' },
    { heading: '\ud800' },
    { bold: '?' },
    { bold: '' },
    { paragraph: 'aa', bold: 'a' },
  ])
    assert.equal(render(a), null);
});
test('reject invalid button fields', () => {
  for (let button of [null, [], true, { label: 'x', url, extra: 1 }, { label: ' ', url }])
    assert.equal(render({ button }), null);
});
test('reject malformed, reserved and ambiguous destinations', () => {
  for (let url of [
    ' ',
    'http://example.org',
    'https://a?b',
    'https://example.org/%20',
    'https://example.org/\\',
    'https://example.org/u@v',
    'https://999.999.999.999',
    'https://a',
    'https://foo.local',
    'https://xn--x.com',
    'https://site.org/' + 'і'.repeat(400),
  ])
    assert.equal(render({ button: { label: 'go', url } }), null, url);
});
