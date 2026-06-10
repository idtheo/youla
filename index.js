const http = require('http');
const https = require('https');
const net = require('net');
const { WebSocketServer, WebSocket } = require('ws');

const TARGET_HOST = 'akbar.xdclc.workers.dev';
const TARGET_PORT = 443;
const PORT = process.env.PORT || 3000;

const server = http.createServer((req, res) => {
  const options = {
    hostname: TARGET_HOST,
    port: TARGET_PORT,
    path: req.url,
    method: req.method,
    headers: {
      ...req.headers,
      host: TARGET_HOST,
    },
  };

  const proxyReq = https.request(options, (proxyRes) => {
    res.writeHead(proxyRes.statusCode, proxyRes.headers);
    proxyRes.pipe(res);
  });

  proxyReq.on('error', (err) => {
    console.error('Proxy error:', err);
    res.writeHead(502);
    res.end('Bad Gateway');
  });

  req.pipe(proxyReq);
});

// WebSocket proxy
const wss = new WebSocketServer({ server });

wss.on('connection', (clientWs, req) => {
  console.log('New WS connection:', req.url);

  const targetWs = new WebSocket(`wss://${TARGET_HOST}${req.url}`, {
    headers: {
      host: TARGET_HOST,
      origin: `https://${TARGET_HOST}`,
    },
  });

  targetWs.on('open', () => {
    console.log('Connected to target');
  });

  // Client → Target
  clientWs.on('message', (data, isBinary) => {
    if (targetWs.readyState === WebSocket.OPEN) {
      targetWs.send(data, { binary: isBinary });
    }
  });

  // Target → Client
  targetWs.on('message', (data, isBinary) => {
    if (clientWs.readyState === WebSocket.OPEN) {
      clientWs.send(data, { binary: isBinary });
    }
  });

  clientWs.on('close', (code, reason) => {
    targetWs.close(code, reason);
  });

  targetWs.on('close', (code, reason) => {
    clientWs.close(code, reason);
  });

  clientWs.on('error', (err) => {
    console.error('Client WS error:', err);
    targetWs.close();
  });

  targetWs.on('error', (err) => {
    console.error('Target WS error:', err);
    clientWs.close();
  });
});

server.listen(PORT, () => {
  console.log(`Proxy server running on port ${PORT}`);
  console.log(`Forwarding to: ${TARGET_HOST}:${TARGET_PORT}`);
});
