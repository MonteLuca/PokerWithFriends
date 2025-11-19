import { WebSocket } from 'ws';

const WS_URL = process.env.WS_URL || 'ws://localhost:8081';
const TOKEN = process.env.ADMIN_RESET_TOKEN || 'local-reset';
const TIMEOUT_MS = 3_000;

function resetTable() {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(WS_URL);
    let finished = false;
    const onDone = (error, message = '') => {
      if (finished) {
        return;
      }
      finished = true;
      try {
        ws.close();
      } catch (closeError) {
        // ignore
      }
      if (error) {
        reject(error);
      } else {
        resolve(message);
      }
    };

    const timeout = setTimeout(() => {
      onDone(new Error('Tiempo de espera agotado al contactar al servidor.'));
    }, TIMEOUT_MS);

    ws.on('open', () => {
      ws.send(JSON.stringify({ type: 'admin:reset', payload: { token: TOKEN } }));
    });

    ws.on('message', (raw) => {
      let message;
      try {
        message = JSON.parse(raw.toString());
      } catch (error) {
        return;
      }
      if (message?.type === 'ack') {
        clearTimeout(timeout);
        onDone(null, message.payload?.message ?? 'Mesa reiniciada.');
      } else if (message?.type === 'error') {
        clearTimeout(timeout);
        onDone(new Error(message.payload?.message ?? 'Error al reiniciar la mesa.'));
      }
    });

    ws.on('error', (error) => {
      clearTimeout(timeout);
      onDone(error);
    });

    ws.on('close', () => {
      clearTimeout(timeout);
      if (!finished) {
        onDone(null, 'Mesa reiniciada.');
      }
    });
  });
}

resetTable()
  .then((message) => {
    console.log(message);
    process.exit(0);
  })
  .catch((error) => {
    console.error(`No se pudo reiniciar la mesa: ${error.message}`);
    process.exit(1);
  });

