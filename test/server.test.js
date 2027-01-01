'use strict';

const assert = require('node:assert/strict');
const { once } = require('node:events');
const { test } = require('node:test');
const { createWelcomeServer } = require('../server');

// 使用系统分配的回环端口，避免并行运行测试时发生端口冲突。
async function startTestServer(t, options) {
  const server = createWelcomeServer(options);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return `http://127.0.0.1:${server.address().port}`;
}

test('首页返回 UTF-8 的欢迎页，并按请求刷新 UTC 时间', async (t) => {
  // 用固定时钟验证两次渲染，不依赖测试机器的时区或运行速度。
  let time = new Date('2027-01-01T00:00:00.000Z');
  const baseUrl = await startTestServer(t, { now: () => time });
  const first = await fetch(`${baseUrl}/`);
  const html = await first.text();
  assert.equal(first.status, 200);
  assert.equal(first.headers.get('content-type'), 'text/html; charset=utf-8');
  assert.equal(first.headers.get('cache-control'), 'no-store');
  assert.equal(Number(first.headers.get('content-length')), Buffer.byteLength(html));
  assert.match(html, /欢迎来访。/u);
  assert.ok(html.includes(`<time datetime="${time.toISOString()}">${time.toISOString()}</time>`));

  time = new Date('2027-01-01T00:01:00.000Z');
  const second = await fetch(`${baseUrl}/index.html?preview=1`);
  assert.equal(second.status, 200);
  assert.ok((await second.text()).includes(`<time datetime="${time.toISOString()}">`));
});

test('健康检查可用，HEAD 无正文，其余路由返回预期状态', async (t) => {
  const baseUrl = await startTestServer(t);
  const health = await fetch(`${baseUrl}/healthz`);
  assert.equal(health.status, 200);
  assert.equal(await health.text(), 'ok\n');

  const head = await fetch(`${baseUrl}/`, { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(head.headers.get('content-type'), 'text/html; charset=utf-8');
  assert.equal(await head.text(), '');

  const missing = await fetch(`${baseUrl}/missing`);
  assert.equal(missing.status, 404);
  assert.equal(await missing.text(), 'Not found\n');

  const post = await fetch(`${baseUrl}/`, { method: 'POST' });
  assert.equal(post.status, 405);
  assert.equal(post.headers.get('allow'), 'GET, HEAD');
  assert.equal(await post.text(), 'Method not allowed\n');
});
