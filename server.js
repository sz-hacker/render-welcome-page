'use strict';

const { readFileSync } = require('node:fs');
const { createServer } = require('node:http');
const { join } = require('node:path');

// 启动时读取模板；使用 __dirname，避免依赖启动命令的工作目录。
const welcomeTemplate = readFileSync(join(__dirname, 'public', 'index.html'), 'utf8');

// 统一设置 UTF-8 和字节长度。HEAD 与 GET 共用响应头，但不发送正文。
function sendResponse(request, response, status, contentType, body, extraHeaders = {}) {
  response.writeHead(status, {
    'Content-Type': `${contentType}; charset=utf-8`,
    'Content-Length': Buffer.byteLength(body, 'utf8'),
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  response.end(request.method === 'HEAD' ? undefined : body);
}

// 创建无外部依赖的 HTTP 服务；测试可注入时钟，验证每次请求都重新渲染。
function createWelcomeServer({ now = () => new Date() } = {}) {
  return createServer((request, response) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      sendResponse(request, response, 405, 'text/plain', 'Method not allowed\n', {
        Allow: 'GET, HEAD',
      });
      return;
    }

    // 路由只匹配固定路径；查询字符串不参与匹配，也不写入页面。
    const requestPath = request.url.split('?', 1)[0];
    if (requestPath === '/healthz') {
      sendResponse(request, response, 200, 'text/plain', 'ok\n');
      return;
    }

    if (requestPath === '/' || requestPath === '/index.html') {
      // ISO 格式时间同时用于 <time> 的可见正文和 datetime 属性。
      const html = welcomeTemplate.replaceAll('{{SERVER_TIME}}', now().toISOString());
      sendResponse(request, response, 200, 'text/html', html);
      return;
    }

    sendResponse(request, response, 404, 'text/plain', 'Not found\n');
  });
}

// 直接运行时启动监听；由测试导入时不占用固定端口。
if (require.main === module) {
  // Render 通过 PORT 指定端口；本地没有设置时沿用 Render 的默认值。
  const port = Number(process.env.PORT ?? '10000');
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT 必须是 1 到 65535 之间的整数。');
  }

  createWelcomeServer().listen(port, '0.0.0.0', () => {
    console.log(`欢迎页已启动，端口：${port}`);
  });
}

module.exports = { createWelcomeServer };
