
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
// DATAS
// =================================

function obterDataHoje() {
  const hoje = new Date();

  const ano = hoje.getFullYear();
  const mes = String(hoje.getMonth() + 1).padStart(2, "0");
  const dia = String(hoje.getDate()).padStart(2, "0");

  return `${ano}-${mes}-${dia}`;
}

function formatarData(data) {
  if (!data || !/^\d{4}-\d{2}-\d{2}$/.test(data)) {
    return "Não registrada";
  }

  const [ano, mes, dia] = data.split("-");

  return `${dia}/${mes}/${ano}`;
}

function calcularDiasAtraso(data) {
  if (!data || !/^\d{4}-\d{2}-\d{2}$/.test(data)) {
    return 0;
  }

  const [ano, mes, dia] = data.split("-").map(Number);

  const dataAgendada = Date.UTC(ano, mes - 1, dia);

  const [anoHoje, mesHoje, diaHoje] = obterDataHoje()
    .split("-")
    .map(Number);

  const dataAtual = Date.UTC(anoHoje, mesHoje - 1, diaHoje);

  return Math.floor(
    (dataAtual - dataAgendada) / (1000 * 60 * 60 * 24)
  );
}

// =================================
// ÚLTIMA VISITA REALIZADA
// =================================

function obterUltimaVisita(apiario) {
  if (
    apiario.ultimaVisita &&
    /^\d{4}-\d{2}-\d{2}$/.test(apiario.ultimaVisita)
  ) {
    return apiario.ultimaVisita;
  }

  if (!Array.isArray(apiario.visitas)) {
    return null;
  }

  const datasValidas = apiario.visitas.filter(
    (data) =>
      typeof data === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(data)
  );

  if (datasValidas.length === 0) {
    return null;
  }

  return datasValidas.sort().at(-1);
}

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

   console.log("CLIQUEI EM CONFIRMAR EXCLUSÃO");
  console.log("ID para excluir:", apiarioParaExcluir);
  console.log("Usuário atual:", usuarioAtual);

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

  apiarios = apiarios.filter(
    (apiario) => apiario.id !== idExcluido
  );

  atualizarPainel();
  fecharModalExcluir();

  try {
    localStorage.setItem(
      `beeManager_apiarios_${uid}`,
      JSON.stringify(apiarios)
    );
  } catch (erro) {
    console.warn("Erro ao atualizar cópia local:", erro);
  }

  console.log("Apiário removido da interface:", idExcluido);

  deleteDoc(referencia)
    .then(() => {
      console.log("Apiário excluído e sincronizado com sucesso.");
    })
    .catch(async (erro) => {
      console.error("Erro ao sincronizar exclusão:", erro);

      if (navigator.onLine) {
        alert(
          "Não foi possível excluir o apiário. Verifique sua conexão e tente novamente."
        );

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

  if (card) {
    card.textContent = apiarios.length;
  }
}

function atualizarTotalCaixas() {
  let totalCaixas = 0;

  apiarios.forEach((apiario) => {
    if (Array.isArray(apiario.caixas)) {
      totalCaixas += apiario.caixas.length;
    }
  });

  const card = document.getElementById("totalCaixas");

  if (card) {
    card.textContent = totalCaixas;
  }
}

// =================================
// LISTAGEM DOS APIÁRIOS
// =================================

function renderizarApiarios() {
  const lista = document.getElementById("listaApiarios");

  if (!lista) return;

  lista.innerHTML = "";

  if (apiarios.length === 0) {
    lista.innerHTML = "<p>Nenhum apiário cadastrado.</p>";

    atualizarCardApiarios();
    return;
  }

  const hoje = obterDataHoje();

  apiarios.forEach((apiario) => {
    const atrasado =
      apiario.proximaVisita &&
      apiario.proximaVisita < hoje;

    const diasAtraso = atrasado
      ? calcularDiasAtraso(apiario.proximaVisita)
      : 0;

    lista.innerHTML += `
      <div
        class="item-apiario ${atrasado ? "atrasado" : ""}"
        onclick="abrirApiario('${apiario.id}')">

        <button
          class="btn-excluir"
          onclick="event.stopPropagation(); excluirApiario('${apiario.id}')">
          ✖
        </button>

        <h3>${apiario.nome}</h3>

        <p>📍 ${apiario.endereco || "Endereço não informado"}</p>

        ${
          atrasado
            ? `
              <div class="aviso-apiario-atrasado">
                ⚠️ Visita atrasada há ${diasAtraso} ${
                  diasAtraso === 1 ? "dia" : "dias"
                }
              </div>
            `
            : ""
        }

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
  const totais = {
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

    if (!nome) {
      alert("Informe o nome do apiário.");
      return;
    }

    const novoApiario = {
      nome,
      endereco,
      caixas: [],
      visitas: [],
      ultimaVisita: null,
      proximaVisita: null,
      intervaloInspecao: 30,
      dataCriacao: new Date().toISOString()
    };

    try {
      // Gera um ID único para o apiário
      const referenciaApiarios = collection(
        db,
        "usuarios",
        usuario.uid,
        "apiarios"
      );

      const referenciaNovoApiario = doc(referenciaApiarios);

      const apiarioComId = {
        id: referenciaNovoApiario.id,
        ...novoApiario
      };

      // Atualiza imediatamente a interface
      apiarios.push(apiarioComId);

      localStorage.setItem(
        `beeManager_apiarios_${usuario.uid}`,
        JSON.stringify(apiarios)
      );

      atualizarPainel();

      formulario.reset();
      fecharFormulario();

      console.log("Apiário adicionado localmente:", apiarioComId.id);

      // Firestore aceita a gravação offline e sincroniza depois
      setDoc(referenciaNovoApiario, novoApiario)
        .then(() => {
          console.log("Apiário sincronizado com Firestore.");
        })
        .catch((erro) => {
          console.error("Erro ao sincronizar apiário:", erro);
        });

    } catch (erro) {
      console.error("Erro ao cadastrar apiário:", erro);
      alert("Não foi possível cadastrar o apiário.");
    }
  });
}


// =================================
// VISITAS ATRASADAS
// =================================

function atualizarVisitasAtrasadas() {
  const hoje = obterDataHoje();

  const apiariosAtrasados = apiarios
    .filter((apiario) => {
      return (
        apiario.proximaVisita &&
        apiario.proximaVisita < hoje
      );
    })
    .map((apiario) => ({
      ...apiario,
      diasAtraso: calcularDiasAtraso(apiario.proximaVisita),
      ultimaVisitaRealizada: obterUltimaVisita(apiario)
    }))
    .sort((a, b) => b.diasAtraso - a.diasAtraso);

  const card = document.getElementById("totalVisitasAtrasadas");

  if (card) {
    card.textContent = apiariosAtrasados.length;
  }

  const lista = document.getElementById("listaVisitasAtrasadas");

  if (!lista) return;

  if (apiariosAtrasados.length === 0) {
    lista.innerHTML = `
      <p class="sem-visitas-atrasadas">
        <span>🐝</span>
        Nenhum apiário com visita atrasada.
      </p>
    `;

    return;
  }

  lista.innerHTML = "";

  apiariosAtrasados.forEach((apiario) => {
    lista.innerHTML += `
      <div class="item-visita-atrasada">

        <h3>🐝 ${apiario.nome}</h3>

        <p>
          📍 ${apiario.endereco || "Endereço não informado"}
        </p>

        <p>
          📝 Última visita realizada:
          <strong>
            ${formatarData(apiario.ultimaVisitaRealizada)}
          </strong>
        </p>

        <p>
          📅 Próxima visita agendada:
          <strong>
            ${formatarData(apiario.proximaVisita)}
          </strong>
        </p>

        <div class="badge-atraso">
          ⚠️ ${apiario.diasAtraso} ${
            apiario.diasAtraso === 1 ? "dia de atraso" : "dias de atraso"
          }
        </div>

        <button
          class="btn-abrir-apiario"
          onclick="abrirApiario('${apiario.id}')">
          Abrir apiário
        </button>

      </div>
    `;
  });
}

// =================================
// ABRIR E FECHAR MODAL DE ATRASOS
// =================================

function abrirModalVisitasAtrasadas() {
  const modal = document.getElementById("modalVisitasAtrasadas");

  if (modal) {
    modal.classList.remove("escondido");
  }

  atualizarVisitasAtrasadas();
}

function fecharModalVisitasAtrasadas() {
  const modal = document.getElementById("modalVisitasAtrasadas");

  if (modal) {
    modal.classList.add("escondido");
  }
}

// =================================
// CLIQUE NO CARD DE VISITAS ATRASADAS
// =================================

const cardVisitasAtrasadas = document.getElementById(
  "cardVisitasAtrasadas"
);

if (cardVisitasAtrasadas) {
  cardVisitasAtrasadas.addEventListener(
    "click",
    abrirModalVisitasAtrasadas
  );

  cardVisitasAtrasadas.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      abrirModalVisitasAtrasadas();
    }
  });
}

const fecharAtrasos = document.getElementById(
  "fecharModalVisitasAtrasadas"
);

if (fecharAtrasos) {
  fecharAtrasos.addEventListener(
    "click",
    fecharModalVisitasAtrasadas
  );
}

const modalAtrasos = document.getElementById(
  "modalVisitasAtrasadas"
);

if (modalAtrasos) {
  modalAtrasos.addEventListener("click", (event) => {
    if (event.target === modalAtrasos) {
      fecharModalVisitasAtrasadas();
    }
  });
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

    if (!Array.isArray(apiarios)) {
      apiarios = [];
      return;
    }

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
window.abrirModalVisitasAtrasadas = abrirModalVisitasAtrasadas;
window.fecharModalVisitasAtrasadas = fecharModalVisitasAtrasadas;

// =================================
// INICIALIZAÇÃO COM FIREBASE
// =================================

carregarCacheAntecipado();

onAuthStateChanged(auth, async (usuario) => {
  if (!usuario) {
    authSemUsuario = true;
    usuarioAtual = null;
    apiarios = [];
    uidCacheCarregado = null;

    atualizarPainel();
    return;
  }

  usuarioAtual = usuario;
  authSemUsuario = false;

  if (promessaCacheAntecipado) {
    await promessaCacheAntecipado;
  }

  if (!navigator.onLine && uidCacheCarregado === usuario.uid) {
    console.log("Cache antecipado confirmado pela autenticação.");
    return;
  }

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

const botaoTopo = document.getElementById("voltarTopo");

window.addEventListener("scroll", () => {
    if (window.scrollY > 300) {
        botaoTopo.style.display = "block";
    } else {
        botaoTopo.style.display = "none";
    }
});

botaoTopo.addEventListener("click", () => {
    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });
});