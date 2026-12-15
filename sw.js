/* =========================================================
   DocSafe 4.5.1 - Service Worker & Motor PWA
   Sello: medbasha
   ========================================================= */

const CACHE_NAME = 'docsafe-v4-5-1';
const URLS_TO_CACHE = [
  './',
  './index.html',
  './manifest.json',
  './sw.js',
  './icon.svg',
  'https://cdn.tailwindcss.com',
  'https://unpkg.com/alpinejs@3.x.x/dist/cdn.min.js',
  'https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@24,400,0,0',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.4.120/pdf.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.4.120/pdf.worker.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
  'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(URLS_TO_CACHE);
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cache) => {
          if (cache !== CACHE_NAME && cache !== 'docsafe-share') {
            return caches.delete(cache);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

function inferirExtensionPorMime(mime) {
  if (!mime) return 'bin';
  if (mime.includes('pdf')) return 'pdf';
  if (mime.includes('jpeg') || mime.includes('jpg')) return 'jpg';
  if (mime.includes('png')) return 'png';
  if (mime.includes('webp')) return 'webp';
  if (mime.includes('wordprocessingml')) return 'docx';
  if (mime.includes('msword')) return 'doc';
  if (mime.includes('spreadsheetml')) return 'xlsx';
  if (mime.includes('ms-excel')) return 'xls';
  if (mime.includes('csv')) return 'csv';
  if (mime.includes('zip')) return 'zip';
  if (mime.includes('audio')) return 'mp3';
  if (mime.includes('text')) return 'txt';
  return 'bin';
}

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Intercepta el envío POST de Android al compartir archivos, texto o enlaces hacia DocSafe
  if (event.request.method === 'POST' && url.searchParams.has('shared')) {
    event.respondWith(
      (async () => {
        try {
          const formData = await event.request.formData();
          let archivoCapturado = formData.get('file');

          // Respaldo por si Android envía el archivo bajo otro nombre de campo
          if (!archivoCapturado || typeof archivoCapturado === 'string') {
            for (const [, valor] of formData.entries()) {
              if (valor && typeof valor === 'object' && typeof valor.arrayBuffer === 'function') {
                archivoCapturado = valor;
                break;
              }
            }
          }

          if (archivoCapturado) {
            let nombreFinal = archivoCapturado.name || '';
            if (!nombreFinal || !nombreFinal.includes('.')) {
              const ext = inferirExtensionPorMime(archivoCapturado.type);
              nombreFinal = (nombreFinal || 'Documento_Compartido') + '.' + ext;
            }

            const shareCache = await caches.open('docsafe-share');
            const headers = new Headers({
              'Content-Type': archivoCapturado.type || 'application/octet-stream',
              'X-File-Name': encodeURIComponent(nombreFinal)
            });
            await shareCache.put('/shared-file', new Response(archivoCapturado, { headers }));
          } else {
            // Si no viene archivo pero sí texto o enlace compartido, crear un .txt limpio
            const tituloComp = (formData.get('title') || '').toString().trim();
            const textoComp = (formData.get('text') || '').toString().trim();
            const urlComp = (formData.get('url') || '').toString().trim();
            const contenidoTexto = [tituloComp, textoComp, urlComp].filter(Boolean).join('\n\n');

            if (contenidoTexto) {
              const nombreTxt = (tituloComp ? tituloComp.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 40) : 'Nota_Compartida') + '.txt';
              const blobTxt = new Blob([contenidoTexto], { type: 'text/plain;charset=utf-8' });
              const shareCache = await caches.open('docsafe-share');
              const headers = new Headers({
                'Content-Type': 'text/plain;charset=utf-8',
                'X-File-Name': encodeURIComponent(nombreTxt)
              });
              await shareCache.put('/shared-file', new Response(blobTxt, { headers }));
            }
          }
        } catch (err) {
          console.error('Error capturando contenido compartido:', err);
        }
        const redirectUrl = new URL('./index.html?shared=1', self.location.href).href;
        return Response.redirect(redirectUrl, 303);
      })()
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then((response) => {
      return response || fetch(event.request);
    })
  );
});
