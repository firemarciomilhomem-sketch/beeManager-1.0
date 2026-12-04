
const CACHE_NAME = "beemanager-v5";

const ARQUIVOS = [
    "./",
    "./index.html",
    "./style.css",
    "./script.js",
    "./apiario.html",
    "./apiario.js",
    "./login.html",
    "./login.css",
    "./login.js",
    "./cadastro.html",
    "./cadastro.css",
    "./cadastro.js",
    "./firebase.js",
    "./protecao.js",
    "./usuario.js",
    "./manifest.json"
];

// Instalação: armazena os arquivos atualizados
self.addEventListener("install", (evento) => {
    evento.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => cache.addAll(ARQUIVOS))
            .then(() => self.skipWaiting())
    );
});

// Ativação: limpa caches antigos
self.addEventListener("activate", (evento) => {
    evento.waitUntil(
        caches.keys()
            .then((nomes) => {
                return Promise.all(
                    nomes
                        .filter((nome) => nome !== CACHE_NAME)
                        .map((nome) => caches.delete(nome))
                );
            })
            .then(() => self.clients.claim())
    );
});

self.addEventListener("fetch", (evento) => {
    if (evento.request.method !== "GET") return;

    const url = new URL(evento.request.url);

    // Firebase SDK: cache primeiro
    const firebaseSDK =
        url.hostname === "www.gstatic.com" &&
        url.pathname.startsWith("/firebasejs/");

    if (firebaseSDK) {
        evento.respondWith(
            (async () => {
                const cache = await caches.open(CACHE_NAME);

                const arquivoSalvo = await cache.match(evento.request);

                if (arquivoSalvo) return arquivoSalvo;

                const resposta = await fetch(evento.request);

                if (resposta.ok) {
                    await cache.put(evento.request, resposta.clone());
                }

                return resposta;
            })()
        );

        return;
    }

    // Não intercepta arquivos externos
    if (url.origin !== self.location.origin) return;

    // Arquivos locais: internet primeiro, cache como alternativa
    evento.respondWith(
        (async () => {
            const cache = await caches.open(CACHE_NAME);

            try {
                const resposta = await fetch(evento.request);

                if (resposta.ok) {
                    await cache.put(
                        evento.request,
                        resposta.clone()
                    );
                }

                return resposta;

            } catch (erro) {
                const arquivoSalvo = await cache.match(
                    evento.request,
                    { ignoreSearch: true }
                );

                if (arquivoSalvo) return arquivoSalvo;

                if (evento.request.mode === "navigate") {
                    const paginaInicial = await cache.match("./index.html");

                    if (paginaInicial) return paginaInicial;
                }

                return new Response(
                    "Recurso indisponível no momento.",
                    {
                        status: 503,
                        headers: {
                            "Content-Type": "text/plain; charset=utf-8"
                        }
                    }
                );
            }
        })()
    );
});
