import http from 'node:http';
import { packGLB } from './tools/meshopt.mjs';
const packed = new Map();
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 5173;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webm': 'video/webm',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.ico': 'image/x-icon',
};

const server = http.createServer((req, res) => {
  let urlPath;
  try {
    urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
    if (urlPath.includes('\0')) throw new Error('Invalid path');
  } catch {
    res.writeHead(400);
    res.end('Invalid path');
    return;
  }
  const safePath = path.normalize(urlPath === '/' ? '/index.html' : urlPath).replace(/^(\.\.[/\\])+/, '');
  const filePath = path.join(ROOT, safePath);

  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.stat(filePath, async (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const compress = ext === '.glb' && req.headers['x-aurelia-meshopt'] === '1';
    if (ext === '.glb') res.setHeader('Vary', 'X-Aurelia-Meshopt');
    const etag = 'W/"' + (compress ? 'meshopt-' : '') + stat.size + '-' + stat.mtimeMs + '"';
    res.setHeader('ETag', etag);
    res.setHeader('Cache-Control', 'no-cache');
    if (req.headers['if-none-match'] === etag) {
      res.writeHead(304);
      res.end();
      return;
    }
    if (compress) {
      // Encode on first request only. Files are cached independently and
      // invalidated when a model is exported again during development.
      if (packed.get(filePath)?.etag !== etag)
        packed.set(filePath, { etag, data: fs.promises.readFile(filePath).then(packGLB) });
      try {
        const data = await packed.get(filePath).data;
        res.writeHead(200, { 'Content-Type': MIME[ext], 'Content-Length': data.length });
        res.end(data);
        return;
      } catch (error) {
        packed.delete(filePath);
        res.removeHeader('ETag');
        console.warn('Serving original GLB', safePath, error.message);
      }
    }
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': stat.size,
    });
    const file = fs.createReadStream(filePath);
    res.on('close', () => file.destroy());
    file.on('error', () => res.destroy());
    file.pipe(res);
  });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Aurelia 3D World running at http://127.0.0.1:${PORT}`);
});
