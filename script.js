
import {
  collection,
  getDocs,
  getDocsFromCache,
  deleteDoc,
  doc,
  setDoc
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import { auth, db } from "./firebase.js";

// =================================
// VARIÁVEIS
// =================================

let apiarios = [];
let apiarioParaExcluir = null;
let usuarioAtual = null;

const CHAVE_UID = "beeManager_uid";
let uidCacheCarregado = null;
let promessaCacheAntecipado = null;
let authSemUsuario = false;

// =================================
// FORMULÁRIO APIÁRIO
// =================================

function abrirFormulario() {
  document.getElementById("formApiario").classList.remove("escondido");
}

function fecharFormulario() {
  document.getElementById("formApiario").classList.add("escondido");
}

// =================================
// MODAL EXCLUSÃO
// =================================

function excluirApiario(id) {
  apiarioParaExcluir = id;
  document.getElementById("modalExcluir").classList.remove("escondido");
}

function fecharModalExcluir() {
  apiarioParaExcluir = null;
  document.getElementById("modalExcluir").classList.add("escondido");
}

async function confirmarExclusao() {
  if (!apiarioParaExcluir || !usuarioAtual) return;

  const idExcluido = apiarioParaExcluir;
  const uid = usuarioAtual.uid;

  const referencia = doc(
    db,
    "usuarios",
    uid,
    "apiarios",
    idExcluido
  );

  // Guarda os dados para eventual recuperação
  const listaAnterior = [...apiarios];

  // Remove imediatamente da interface
  apiarios = apiarios.filter(
    (apiario) => apiario.id !== idExcluido
  );

  atualizarPainel();
  fecharModalExcluir();

  // Atualiza a cópia local
  try {
    localStorage.setItem(
      `beeManager_apiarios_${uid}`,
      JSON.stringify(apiarios)
    );
  } catch (erro) {
    console.warn("Erro ao atualizar cópia local:", erro);
  }

  console.log("Apiário removido da interface:", idExcluido);

  // Solicita a exclusão no Firestore
  deleteDoc(referencia)
    .then(() => {
      console.log("Apiário excluído e sincronizado com sucesso.");
    })
    .catch(async (erro) => {
      console.error("Erro ao sincronizar exclusão:", erro);

      // Se falhar enquanto está online, recupera os dados
      if (navigator.onLine) {
        alert("Não foi possível excluir o apiário. Verifique sua conexão e tente novamente.");

        await carregarApiarios(uid);
      }
    });
}

// =================================
// ABRIR APIÁRIO
// =================================

function abrirApiario(id) {
  window.location.href = `apiario.html?id=${id}`;
}

// =================================
// CONTADORES
// =================================

function atualizarCardApiarios() {
  const card = document.getElementById("totalApiarios");
  if (card) card.textContent = apiarios.length;
}

function atualizarTotalCaixas() {
  let totalCaixas = 0;

  apiarios.forEach((apiario) => {
    if (Array.isArray(apiario.caixas)) {
      totalCaixas += apiario.caixas.length;
    }
  });

  const card = document.getElementById("totalCaixas");
  if (card) card.textContent = totalCaixas;
}

// =================================
// LISTAGEM DOS APIÁRIOS
// =================================

function renderizarApiarios() {
  const lista = document.getElementById("listaApiarios");
  if (!lista) return;

  lista.innerHTML = "";

  if (apiarios.length === 0) {
    lista.innerHTML = `<p>Nenhum apiário cadastrado.</p>`;
    atualizarCardApiarios();
    return;
  }

  apiarios.forEach((apiario) => {
    lista.innerHTML += `
      <div
        class="item-apiario"
        onclick="abrirApiario('${apiario.id}')">

        <button
          class="btn-excluir"
          onclick="event.stopPropagation(); excluirApiario('${apiario.id}')">
          ✖
        </button>

        <h3>${apiario.nome}</h3>

        <p>📍 ${apiario.endereco}</p>
      </div>
    `;
  });

  atualizarCardApiarios();
}

// =================================
// ATUALIZAR PAINEL
// =================================

function atualizarPainel() {
  renderizarApiarios();
  atualizarProducaoTotal();
  atualizarVisitasAtrasadas();
  atualizarTotalCaixas();
}

// =================================
// PRODUÇÃO TOTAL
// =================================

function atualizarProducaoTotal() {
  let totais = {
    mel: 0,
    polen: 0,
    propolis: 0,
    apitoxina: 0
  };

  apiarios.forEach((apiario) => {
    if (!Array.isArray(apiario.caixas)) return;

    apiario.caixas.forEach((caixa) => {
      const producao = caixa.producao || {};

      totais.mel += Number(producao.mel) || 0;
      totais.polen += Number(producao.polen) || 0;
      totais.propolis += Number(producao.propolis) || 0;
      totais.apitoxina += Number(producao.apitoxina) || 0;
    });
  });

  const cardProducao = document.getElementById("totalProducao");

  if (cardProducao) {
    cardProducao.innerHTML = `
      <div>🍯 Mel: ${(totais.mel / 1000).toLocaleString("pt-BR")} kg</div>
      <div>🌼 Pólen: ${totais.polen.toLocaleString("pt-BR")} g</div>
      <div>🟤 Própolis: ${totais.propolis.toLocaleString("pt-BR")} g</div>
      <div>💧 Apitoxina: ${totais.apitoxina.toLocaleString("pt-BR")} g</div>
    `;
  }
}

// =================================
// SALVAR NOVO APIÁRIO
// =================================

const formulario = document.getElementById("novoApiario");

if (formulario) {
  formulario.addEventListener("submit", async function (event) {
    event.preventDefault();

    const usuario = usuarioAtual;

    if (!usuario) {
      alert("Você precisa estar conectado para cadastrar um apiário.");
      return;
    }

    const nome = document.getElementById("nomeApiario").value.trim();
    const endereco = document.getElementById("endereco").value.trim();

    const novoApiario = {
      nome,
      endereco,
      caixas: [],
      ultimaVisita: null,
      intervaloInspecao: 30,
      dataCriacao: new Date().toISOString()
    };

    try {
      const referenciaApiarios = collection(
        db,
        "usuarios",
        usuario.uid,
        "apiarios"
      );

      const referenciaNovoApiario = doc(referenciaApiarios);

      const gravacao = setDoc(referenciaNovoApiario, novoApiario);

      formulario.reset();
      fecharFormulario();

      await carregarApiarios(usuario.uid);

      gravacao.catch((erro) => {
        console.error("Erro ao sincronizar apiário:", erro);
      });

    } catch (erro) {
      console.error("Erro ao cadastrar apiário:", erro);
      alert("Não foi possível iniciar o cadastro do apiário.");
    }
  });
}

// =================================
// VISITAS ATRASADAS
// =================================

function atualizarVisitasAtrasadas() {
  const hoje = new Date().toLocaleDateString("en-CA");
  let totalAtrasadas = 0;

  apiarios.forEach((apiario) => {
    if (apiario.proximaVisita && apiario.proximaVisita < hoje) {
      totalAtrasadas++;
    }
  });

  const card = document.getElementById("totalVisitasAtrasadas");
  if (card) card.textContent = totalAtrasadas;
}

// =================================
// CARREGAR APIÁRIOS DO FIRESTORE
// =================================

async function carregarApiarios(uid) {
  console.time("TEMPO TOTAL carregarApiarios");

  try {
    const referenciaApiarios = collection(
      db,
      "usuarios",
      uid,
      "apiarios"
    );

    let consulta;

    if (navigator.onLine) {
      try {
        consulta = await getDocs(referenciaApiarios);
      } catch (erroOnline) {
        console.warn("Falha online. Tentando cache...", erroOnline);
        consulta = await getDocsFromCache(referenciaApiarios);
      }
    } else {
      consulta = await getDocsFromCache(referenciaApiarios);
    }

    apiarios = consulta.docs.map((documento) => ({
      id: documento.id,
      ...documento.data()
    }));

    // Guarda uma cópia rápida, separada por usuário.
    try {
      localStorage.setItem(
        `beeManager_apiarios_${uid}`,
        JSON.stringify(apiarios)
      );
    } catch (erro) {
      console.warn("Não foi possível salvar a cópia local:", erro);
    }

    uidCacheCarregado = uid;
    atualizarPainel();

    console.log("Apiários carregados:", apiarios.length);

  } catch (erro) {
    console.error("Erro ao carregar apiários:", erro);

  } finally {
    console.timeEnd("TEMPO TOTAL carregarApiarios");
  }
}

// =================================
// CARREGAMENTO ANTECIPADO DO CACHE
// =================================

function carregarCacheAntecipado() {
  const uidSalvo = localStorage.getItem(CHAVE_UID);

  if (!uidSalvo) return;

  console.time("CACHE LOCAL ANTECIPADO");

  try {
    const dadosSalvos = localStorage.getItem(
      `beeManager_apiarios_${uidSalvo}`
    );

    if (!dadosSalvos) {
      console.log("Ainda não existe cópia local dos apiários.");
      return;
    }

    if (authSemUsuario) return;

    apiarios = JSON.parse(dadosSalvos);
    uidCacheCarregado = uidSalvo;

    atualizarPainel();

    console.timeEnd("CACHE LOCAL ANTECIPADO");

    console.log("Apiários exibidos pelo localStorage:", apiarios.length);

  } catch (erro) {
    console.error("Erro ao ler cópia local:", erro);
  }
}

// =================================
// FUNÇÕES DISPONÍVEIS NO HTML
// =================================

window.abrirFormulario = abrirFormulario;
window.fecharFormulario = fecharFormulario;
window.excluirApiario = excluirApiario;
window.fecharModalExcluir = fecharModalExcluir;
window.confirmarExclusao = confirmarExclusao;
window.abrirApiario = abrirApiario;

// =================================
// INICIALIZAÇÃO COM FIREBASE
// =================================

// Começa a leitura do cache antes de aguardar a autenticação.
carregarCacheAntecipado();

onAuthStateChanged(auth, async (usuario) => {
  if (!usuario) {
    authSemUsuario = true;
    usuarioAtual = null;
    apiarios = [];
    atualizarPainel();
    return;
  }

  usuarioAtual = usuario;
  authSemUsuario = false;

  // Aguarda a tentativa antecipada de leitura do cache.
  if (promessaCacheAntecipado) {
    await promessaCacheAntecipado;
  }

  // Se o cache antecipado pertence à conta confirmada,
  // não precisamos fazer outra leitura quando estivermos offline.
  if (!navigator.onLine && uidCacheCarregado === usuario.uid) {
    console.log("Cache antecipado confirmado pela autenticação.");
    return;
  }

  // Se a conta mudou, limpa os dados anteriores antes de carregar.
  if (uidCacheCarregado && uidCacheCarregado !== usuario.uid) {
    apiarios = [];
    atualizarPainel();
  }

  await carregarApiarios(usuario.uid);
});

// =================================
// SERVICE WORKER - PWA
// =================================

if ("serviceWorker" in navigator) {
  window.addEventListener("load", async () => {
    try {
      const registro = await navigator.serviceWorker.register(
        "./service-worker.js"
      );

      console.log("BeeManager offline ativado!", registro);

    } catch (erro) {
      console.error("Erro ao registrar Service Worker:", erro);
    }
  });
}
