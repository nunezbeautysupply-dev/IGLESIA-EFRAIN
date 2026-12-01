// ═══════════════════════════════════════════════════════════════
//  IGLESIA EFRAIN — guardián de la app ADMIN (V5.0 ADMIN / V2.3 USUARIOS · 30 nov 2026)
//  Es la MISMA cura que se le hizo a DOJO MENTAL (V1.2), ya probada.
//  Guarda una copia de la APP para que abra sin internet. AQUÍ NUNCA SE GUARDA NINGÚN LIBRO.
//  · La app SIEMPRE se pide por la raíz ("/"). Cloudflare contesta "/index.html" con un
//    "ve a /" y el ícono abre justo "/index.html": antes eso salía como respuesta mala y
//    abría SIEMPRE la copia vieja (por eso el ícono no se actualizaba y el link sí).
//  · Internet primero, con tope de 2 s; si tarda, la copia, pero la nueva se guarda por detrás.
//  · La pregunta de versión de la app ("?revisar") va directo a internet.
//  · La copia guarda las cabeceras de seguridad, y nunca gana una copia más vieja.
//  · Al cambiar de versión borra SOLO sus copias viejas (no las voces que bajaste).
// ═══════════════════════════════════════════════════════════════
var CACHE = 'efd-v10';
var BASE = ['./manifest.json', './icon-192.png', './icon-512.png'];
var ESPERA_APP = 2000, ESPERA_OTRO = 4000;

function deAqui(r){ try{ return !r.url || new URL(r.url).origin === self.location.origin; }catch(e){ return false; } }
function sana(r){ return !!r && r.type !== 'opaque' && r.type !== 'opaqueredirect' && r.status === 200 && deAqui(r); }
function conLimite(p, ms){
  return new Promise(function(ok, mal){
    var reloj = setTimeout(function(){ mal(new Error('lenta')); }, ms);
    p.then(function(r){ clearTimeout(reloj); ok(r); }, function(e){ clearTimeout(reloj); mal(e); });
  });
}
function redConLimite(req, ms){ return conLimite(fetch(req), ms); }
/* ¿es la APP en sí? (la raíz o index.html; nada más) */
function esLaApp(u){
  var base = self.registration.scope, sin = u.href.split('?')[0].split('#')[0];
  return sin === base || sin === base + 'index.html';
}
/* trae la app de internet por la raíz y deja la copia guardada (con sus cabeceras de seguridad).
   Devuelve { r: la respuesta, guardar: la promesa de la copia } */
function traerApp(){
  return fetch(new Request(self.registration.scope, { cache: 'no-cache', credentials: 'same-origin' })).then(function(r){
    if(!sana(r)) throw new Error('respuesta rara');
    /* una respuesta que llegó por redirección no se le puede dar tal cual a una página: se copia limpia */
    var buena = r.redirected ? new Response(r.body, { status: r.status, statusText: r.statusText, headers: r.headers }) : r;
    var guardar = guardarSiEsMasNueva(buena.clone());
    return { r: buena, guardar: guardar };
  });
}
/* la versión de una página ("20261130c" de su app-version) */
function versionDe(html){ var m = /<meta name="app-version" content="(\d{8}[a-z]?)/i.exec(html || ''); return m ? m[1].toLowerCase() : ''; }
/* guarda la copia SOLO si no es más vieja que la que ya hay (si dos pedidos se cruzan, nunca gana el viejo) */
function guardarSiEsMasNueva(r){
  return r.text().then(function(html){
    return caches.open(CACHE).then(function(c){
      return c.match('./index.html').then(function(hay){ return hay ? hay.text() : ''; }).then(function(viejo){
        if(viejo && versionDe(viejo) > versionDe(html)) return;
        function copia(){ return new Response(html, { status: 200, statusText: r.statusText, headers: r.headers }); }
        return Promise.all([c.put('./index.html', copia()), c.put('./', copia())]);
      });
    });
  }).catch(function(){});
}
function laCopia(){
  return caches.match('./index.html').then(function(hay){ return hay || caches.match('./'); });
}

self.addEventListener('install', function(e){
  self.skipWaiting();
  e.waitUntil(Promise.all([
    traerApp().then(function(x){ return x.guardar; }).catch(function(){}),
    caches.open(CACHE).then(function(c){
      return Promise.all(BASE.map(function(u){
        return fetch(u, { cache: 'reload' }).then(function(r){ if(sana(r) && !r.redirected) return c.put(u, r.clone()); }).catch(function(){});
      }));
    })
  ]));
});
/* al cambiar de versión se borran SOLO las copias viejas del guardián;
   lo demás que el navegador guarda (por ejemplo las voces) no se toca */
self.addEventListener('activate', function(e){
  e.waitUntil(caches.keys().then(function(ns){
    return Promise.all(ns.map(function(n){ if(/^efd-v\d+$/.test(n) && n !== CACHE) return caches.delete(n); }));
  }).then(function(){ return self.clients.claim(); }));
});
self.addEventListener('message', function(e){
  var d = e.data || {};
  if(d.tipo === 'saltar') self.skipWaiting();
  /* la app pide "deja guardada la versión de internet" antes de recargarse */
  if(d.tipo === 'refrescar'){
    var p = e.ports && e.ports[0];
    if(p) p.postMessage({ recibido: true });   // «te oí» enseguida: la app sabe que este guardián sí entiende
    e.waitUntil(traerApp().then(function(x){ return x.guardar.then(function(){ return x.r.text(); }); }).then(function(html){
      var m = /<meta name="app-version" content="([^"]+)"/.exec(html);
      if(p) p.postMessage({ ok: true, version: m ? m[1] : '' });
    }).catch(function(){ if(p) p.postMessage({ ok: false }); }));
  }
});

self.addEventListener('fetch', function(e){
  var req = e.request;
  if(req.method !== 'GET') return;
  var u; try{ u = new URL(req.url); }catch(err){ return; }
  if(u.origin !== self.location.origin) return;

  if(esLaApp(u)){
    if(u.searchParams.has('revisar')) return;          // la revisión de versión: directo a internet
    var pide = traerApp();
    e.waitUntil(pide.then(function(x){ return x.guardar; }).catch(function(){}));   // aunque tarde, se guarda
    e.respondWith(
      conLimite(pide.then(function(x){ return x.r; }), ESPERA_APP).catch(function(){
        return laCopia().then(function(hay){
          if(hay) return hay;
          /* sin copia guardada: se espera a internet lo que haga falta */
          return pide.then(function(x){ return x.r; }).catch(function(){
            return new Response('Sin conexión y sin copia guardada.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
          });
        });
      })
    );
    return;
  }
  /* otra página del sitio (si algún día la hay): internet, sin guardarla como la app */
  if(req.mode === 'navigate'){ e.respondWith(fetch(req).catch(function(){ return laCopia(); })); return; }

  e.respondWith(caches.match(req).then(function(hay){
    if(hay && sana(hay)){
      e.waitUntil(redConLimite(req, 8000).then(function(r){
        if(sana(r) && !r.redirected) return caches.open(CACHE).then(function(c){ return c.put(req, r.clone()); });
      }).catch(function(){}));
      return hay;
    }
    return redConLimite(req, ESPERA_OTRO).then(function(r){
      if(sana(r) && !r.redirected) caches.open(CACHE).then(function(c){ c.put(req, r.clone()); });
      return r;
    }).catch(function(){ return new Response('', { status: 503 }); });
  }));
});
