'use strict';
const CACHE='nr-shell-v1';const SHELL=['./','./index.html','./app.css','./app.js','./manifest.webmanifest','./icon.svg','./icon-180.png'];
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('nr-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',event=>{const r=event.request;const u=new URL(r.url);if(r.method!=='GET'||u.origin!==self.location.origin||r.headers.has('Authorization'))return;const allowed=SHELL.some(p=>new URL(p,self.registration.scope).href===u.href);if(!allowed)return;event.respondWith(fetch(r).then(response=>{if(response.ok){const clone=response.clone();caches.open(CACHE).then(c=>c.put(r,clone)).catch(()=>{})}return response}).catch(()=>caches.match(r).then(x=>x||Response.error())))});
