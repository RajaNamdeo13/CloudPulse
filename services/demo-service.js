// A real target to monitor: open /break, /slow or /fix in the browser.
import http from 'node:http';
let mode = 'fix';
http.createServer((req, res) => {
  const command = req.url.slice(1);
  if (['break', 'slow', 'fix'].includes(command)) { mode = command; return res.end(`mode: ${mode}`); }
  setTimeout(() => { res.statusCode = mode === 'break' ? 503 : 200; res.end(mode); }, mode === 'slow' ? 2500 : 0);
}).listen(Number(process.env.PORT) || 4101, () => console.log('Demo service on http://localhost:4101/health'));
