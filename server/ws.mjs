import crypto from 'node:crypto';

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX_PAYLOAD_BYTES = 16 * 1024; // 16 KiB safety cap for JSON game protocol

export const WS_OPEN = 1;
export const WS_CLOSING = 2;
export const WS_CLOSED = 3;

const OPCODE_CONT = 0x0;
const OPCODE_TEXT = 0x1;
const OPCODE_BINARY = 0x2;
const OPCODE_CLOSE = 0x8;
const OPCODE_PING = 0x9;
const OPCODE_PONG = 0xa;

export function encodeFrame(opcode, payload = Buffer.alloc(0)) {
  const body = Buffer.isBuffer(payload) ? payload : Buffer.from(String(payload), 'utf8');
  const len = body.length;

  let header;
  if (len < 126) {
    header = Buffer.allocUnsafe(2);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = len;
  } else if (len <= 0xffff) {
    header = Buffer.allocUnsafe(4);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.allocUnsafe(10);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }

  return len > 0 ? Buffer.concat([header, body]) : header;
}

function encodeClosePayload(code = 1000, reason = '') {
  const reasonBuf = reason ? Buffer.from(String(reason), 'utf8') : Buffer.alloc(0);
  const buf = Buffer.allocUnsafe(2 + reasonBuf.length);
  buf.writeUInt16BE(code, 0);
  if (reasonBuf.length > 0) {
    reasonBuf.copy(buf, 2);
  }
  return buf;
}

function createConnection(socket, req) {
  const listeners = new Map();
  let readyState = WS_OPEN;
  let closedEmitted = false;
  let buffer = Buffer.alloc(0);
  let fragmentOpcode = null;
  let fragments = [];

  function emit(event, ...args) {
    const set = listeners.get(event);
    if (!set) return;
    for (const fn of [...set]) {
      try {
        fn(...args);
      } catch (err) {
        if (event !== 'error') {
          emit('error', err);
        }
      }
    }
  }

  function finalizeClose(code = 1006, reason = '') {
    if (closedEmitted) return;
    closedEmitted = true;
    readyState = WS_CLOSED;
    buffer = Buffer.alloc(0);
    fragments = [];
    fragmentOpcode = null;
    emit('close', code, reason);
  }

  function writeRaw(frame) {
    if (readyState === WS_CLOSED || socket.destroyed || !socket.writable) return false;
    try {
      socket.write(frame);
      return true;
    } catch {
      return false;
    }
  }

  const ws = {
    req,
    get readyState() {
      return readyState;
    },
    on(event, fn) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event).add(fn);
      return ws;
    },
    off(event, fn) {
      listeners.get(event)?.delete(fn);
      return ws;
    },
    send(data) {
      if (readyState !== WS_OPEN) return false;
      if (Buffer.isBuffer(data)) {
        return writeRaw(encodeFrame(OPCODE_BINARY, data));
      }
      return writeRaw(encodeFrame(OPCODE_TEXT, Buffer.from(String(data), 'utf8')));
    },
    sendJson(obj) {
      return ws.send(JSON.stringify(obj));
    },
    ping(data = Buffer.alloc(0)) {
      if (readyState !== WS_OPEN) return false;
      return writeRaw(encodeFrame(OPCODE_PING, data));
    },
    close(code = 1000, reason = '') {
      if (readyState === WS_CLOSED) return;
      if (readyState === WS_OPEN) {
        readyState = WS_CLOSING;
        writeRaw(encodeFrame(OPCODE_CLOSE, encodeClosePayload(code, reason)));
      }
      try {
        socket.end();
      } catch {
        // ignore
      }
      finalizeClose(code, reason);
    },
    terminate() {
      readyState = WS_CLOSED;
      try {
        socket.destroy();
      } catch {
        // ignore
      }
      finalizeClose(1006, '');
    },
  };

  function handleData(chunk) {
    if (readyState === WS_CLOSED || !chunk || chunk.length === 0) return;
    buffer = buffer.length === 0 ? Buffer.from(chunk) : Buffer.concat([buffer, chunk]);

    while (buffer.length >= 2) {
      const byte0 = buffer[0];
      const byte1 = buffer[1];

      const fin = (byte0 & 0x80) !== 0;
      const opcode = byte0 & 0x0f;
      const masked = (byte1 & 0x80) !== 0;
      let payloadLen = byte1 & 0x7f;
      let offset = 2;

      if (payloadLen === 126) {
        if (buffer.length < 4) return;
        payloadLen = buffer.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (buffer.length < 10) return;
        const bigLen = buffer.readBigUInt64BE(2);
        if (bigLen > BigInt(MAX_PAYLOAD_BYTES)) {
          ws.close(1009, 'Message too big');
          return;
        }
        payloadLen = Number(bigLen);
        offset = 10;
      }

      if (payloadLen > MAX_PAYLOAD_BYTES) {
        ws.close(1009, 'Message too big');
        return;
      }

      // Per RFC 6455 section 5.1, client-to-server frames MUST be masked.
      if (!masked) {
        ws.close(1002, 'Protocol error: unmasked client frame');
        return;
      }

      if (buffer.length < offset + 4 + payloadLen) return;

      const maskKey = buffer.subarray(offset, offset + 4);
      offset += 4;

      const payload = Buffer.allocUnsafe(payloadLen);
      for (let i = 0; i < payloadLen; i++) {
        payload[i] = buffer[offset + i] ^ maskKey[i & 3];
      }

      buffer = buffer.subarray(offset + payloadLen);

      if (opcode === OPCODE_CLOSE) {
        let code = 1000;
        let reason = '';
        if (payload.length >= 2) {
          code = payload.readUInt16BE(0);
          reason = payload.subarray(2).toString('utf8');
        }
        if (readyState === WS_OPEN) {
          readyState = WS_CLOSING;
          writeRaw(encodeFrame(OPCODE_CLOSE, encodeClosePayload(code, reason)));
        }
        try {
          socket.end();
        } catch {
          // ignore
        }
        finalizeClose(code, reason);
        return;
      }

      if (opcode === OPCODE_PING) {
        writeRaw(encodeFrame(OPCODE_PONG, payload));
        continue;
      }

      if (opcode === OPCODE_PONG) {
        emit('pong', payload);
        continue;
      }

      if (opcode === OPCODE_TEXT || opcode === OPCODE_BINARY) {
        if (fragmentOpcode !== null) {
          ws.close(1002, 'Protocol error: interleaved data frame');
          return;
        }
        if (fin) {
          emit('message', opcode === OPCODE_TEXT ? payload.toString('utf8') : payload);
        } else {
          fragmentOpcode = opcode;
          fragments = [payload];
        }
        continue;
      }

      if (opcode === OPCODE_CONT) {
        if (fragmentOpcode === null) {
          ws.close(1002, 'Protocol error: unexpected continuation frame');
          return;
        }
        fragments.push(payload);
        const totalFragBytes = fragments.reduce((sum, b) => sum + b.length, 0);
        if (totalFragBytes > MAX_PAYLOAD_BYTES) {
          ws.close(1009, 'Message too big');
          return;
        }
        if (fin) {
          const full = Buffer.concat(fragments);
          const op = fragmentOpcode;
          fragments = [];
          fragmentOpcode = null;
          emit('message', op === OPCODE_TEXT ? full.toString('utf8') : full);
        }
        continue;
      }

      ws.close(1002, 'Unsupported opcode');
      return;
    }
  }

  socket.on('data', handleData);
  socket.on('error', (err) => {
    emit('error', err);
    finalizeClose(1006, '');
  });
  socket.on('close', () => {
    finalizeClose(1000, '');
  });

  return { ws, handleData };
}

export function attachWebSocketServer(
  httpServer,
  { path = '/ws', heartbeatMs = 25000, onConnection } = {}
) {
  const clients = new Set();
  const aliveState = new WeakMap();

  let heartbeatTimer = null;
  if (Number.isFinite(heartbeatMs) && heartbeatMs > 0) {
    heartbeatTimer = setInterval(() => {
      for (const ws of [...clients]) {
        if (aliveState.get(ws) === false) {
          ws.terminate();
          continue;
        }
        aliveState.set(ws, false);
        ws.ping();
      }
    }, heartbeatMs);
    if (typeof heartbeatTimer.unref === 'function') {
      heartbeatTimer.unref();
    }
  }

  function onUpgrade(req, socket, head) {
    let pathname = '/';
    try {
      const parsed = new URL(req.url || '/', 'http://localhost');
      pathname = parsed.pathname;
    } catch {
      socket.write('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }

    if (pathname !== path) {
      socket.write('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }

    const upgradeHeader = String(req.headers.upgrade || '').toLowerCase();
    const wsKey = req.headers['sec-websocket-key'];
    if (upgradeHeader !== 'websocket' || !wsKey || typeof wsKey !== 'string') {
      socket.write('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }

    const acceptKey = crypto
      .createHash('sha1')
      .update(wsKey.trim() + WS_GUID)
      .digest('base64');

    const responseHeaders = [
      'HTTP/1.1 101 Switching Protocols',
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Sec-WebSocket-Accept: ${acceptKey}`,
      '\r\n',
    ].join('\r\n');

    socket.setNoDelay(true);
    socket.write(responseHeaders);

    const { ws, handleData } = createConnection(socket, req);
    clients.add(ws);
    aliveState.set(ws, true);
    ws.on('pong', () => {
      aliveState.set(ws, true);
    });
    ws.on('message', () => {
      aliveState.set(ws, true);
    });
    ws.on('close', () => {
      clients.delete(ws);
    });

    if (typeof onConnection === 'function') {
      onConnection(ws, req);
    }

    if (head && head.length > 0) {
      handleData(head);
    }
  }

  httpServer.on('upgrade', onUpgrade);

  return {
    clients,
    closeAll(code = 1001, reason = 'Server shutting down') {
      if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
      for (const ws of [...clients]) {
        ws.close(code, reason);
      }
      clients.clear();
    },
    detach() {
      if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
      httpServer.off('upgrade', onUpgrade);
    },
  };
}
