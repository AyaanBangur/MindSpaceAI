// Run by test_richtext.py:  node richtext_check.js
// Plain asserts, no framework. Exits non-zero (with a message) on the first failure.
const assert = require('assert');
const { renderRich, stripRich } = require('../../assets/richtext.js');

let n = 0;
function eq(input, expected, label) {
  n += 1;
  assert.strictEqual(renderRich(input), expected, label || JSON.stringify(input));
}

// --- the safety property: nothing the model writes can become markup ---
eq('<script>alert(1)</script>', '<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>');
eq('<img src=x onerror=alert(1)>', '<p>&lt;img src=x onerror=alert(1)&gt;</p>');
eq('[click](javascript:alert(1))', '<p>[click](javascript:alert(1))</p>', 'links are never rendered');
eq('visit https://example.com now', '<p>visit https://example.com now</p>', 'urls stay plain text');
eq('**<b>x</b>**', '<p><strong>&lt;b&gt;x&lt;/b&gt;</strong></p>', 'bold content is still escaped');
eq('a "quote" & \'apos\'', '<p>a &quot;quote&quot; &amp; &#39;apos&#39;</p>');
assert.ok(!/<(?!\/?(p|br|strong|em|ul|ol|li)>)/.test(renderRich('<a href=x>y</a> **b** - z\n- <u>1</u>')), 'only the allowed tags can appear');

// --- paragraphs and line breaks ---
eq('one', '<p>one</p>');
eq('one\n\ntwo', '<p>one</p><p>two</p>');
eq('one\ntwo', '<p>one<br>two</p>');
eq('one\r\n\r\ntwo', '<p>one</p><p>two</p>');
eq('  \n\n one \n\n  ', '<p>one</p>');
eq('', '');
eq(null, '');

// --- inline marks ---
eq('this is **really** it', '<p>this is <strong>really</strong> it</p>');
eq('this is *softly* said', '<p>this is <em>softly</em> said</p>');
eq('5 * 3 * 2', '<p>5 * 3 * 2</p>', 'spaced asterisks are not emphasis');
eq('**a** and **b**', '<p><strong>a</strong> and <strong>b</strong></p>');
eq('unclosed **bold', '<p>unclosed **bold</p>');
eq('snake_case_name stays', '<p>snake_case_name stays</p>');

// --- lists ---
eq('try:\n- breathe\n- walk\n- water', '<p>try:</p><ul><li>breathe</li><li>walk</li><li>water</li></ul>');
eq('- **Breathe** slowly\n- Walk', '<ul><li><strong>Breathe</strong> slowly</li><li>Walk</li></ul>');
eq('* one\n* two', '<ul><li>one</li><li>two</li></ul>');
eq('1. first\n2. second', '<ol><li>first</li><li>second</li></ol>');
eq('**Bold** first line\nnext', '<p><strong>Bold</strong> first line<br>next</p>', 'a line starting with ** is not a bullet');
eq('- a\n\npara', '<ul><li>a</li></ul><p>para</p>');

// --- headings are flattened to a bold line ---
eq('## Tips\nstay hydrated', '<p><strong>Tips</strong></p><p>stay hydrated</p>');

// --- non-Latin text passes through ---
eq('我很在这里。**慢慢来**。', '<p>我很在这里。<strong>慢慢来</strong>。</p>');
eq('मैं सुन रहा हूँ', '<p>मैं सुन रहा हूँ</p>');

// --- stripRich: what the voice reads ---
assert.strictEqual(stripRich('That sounds **hard**.\n\n- breathe\n- walk'), 'That sounds hard.\nbreathe\nwalk'); n += 1;
assert.strictEqual(stripRich('## Hi\n*soft*'), 'Hi\nsoft'); n += 1;
assert.strictEqual(stripRich('5 * 3'), '5 * 3'); n += 1;

console.log('richtext: ' + n + ' checks passed');
