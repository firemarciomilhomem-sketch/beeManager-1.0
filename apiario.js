import {
  doc,
  getDoc,
  getDocFromCache,
  updateDoc,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import { auth, db } from "./firebase.js";

// =================================
// VARIÁVEIS
// =================================

const params = new URLSearchParams(window.location.search);
const id = params.get("id");

const CHAVE_UID = "beeManager_uid";

let usuarioAtual = null;
let apiario = null;
let uidCacheCarregado = null;


let caixaParaExcluir = null;
let caixaEditando = null;
let caixaColheita = null;
let mostrarTodasVisitas = false;

const dataVisita = document.getElementById("dataVisita");

// =================================
// REFERÊNCIA DO APIÁRIO NO FIRESTORE
// =================================

function referenciaApiario() {
  if (!usuarioAtual) {
    throw new Error("Usuário não autenticado.");
  }

  return doc(db, "usuarios", usuarioAtual.uid, "apiarios", id);
}

// =================================
// ATUALIZAR CÓPIA LOCAL
// =================================

function atualizarCopiaLocal() {
  if (!usuarioAtual || !apiario) return;

  const chave = `beeManager_apiarios_${usuarioAtual.uid}`;

  try {
    const armazenados = localStorage.getItem(chave);

    if (!armazenados) return;

    const dados = JSON.parse(armazenados);

    if (!Array.isArray(dados)) return;

    const indice = dados.findIndex((item) => item.id === apiario.id);

    if (indice >= 0) {
      dados[indice] = apiario;

      localStorage.setItem(chave, JSON.stringify(dados));
    }
  } catch (erro) {
    console.warn("Erro ao atualizar cópia local:", erro);
  }
}

// =================================
// SALVAR ALTERAÇÕES
// =================================

async function salvarApiario() {

  if (!usuarioAtual || !apiario) {
    throw new Error("Apiário ou usuário não disponível.");
  }

  // Atualiza os dados locais imediatamente.
  atualizarCopiaLocal();

  // Sincroniza com o Firestore.
    await updateDoc(referenciaApiario(), {
    caixas: apiario.caixas,
    visitas: apiario.visitas,
    proximaVisita: apiario.proximaVisita,
    ultimaVisita: apiario.ultimaVisita || null,
  });
}

// =================================
// PREPARAR E EXIBIR APIÁRIO
// =================================

function exibirApiario(dados) {
  apiario = dados;

  if (!Array.isArray(apiario.caixas)) {
    apiario.caixas = [];
  }

  if (!Array.isArray(apiario.visitas)) {
    apiario.visitas = [];
  }

  if (!apiario.proximaVisita) {
    apiario.proximaVisita = null;
  }
  if (!apiario.ultimaVisita) {
    apiario.ultimaVisita = null;
  }

  // Atualiza o contador de visitas realizadas.
  const totalVisitas = document.getElementById("totalVisitas");

  if (totalVisitas) {
    totalVisitas.textContent = apiario.visitas.length;
  }

  apiario.caixas.forEach((caixa) => {
    if (
      !caixa.producao ||
      typeof caixa.producao !== "object" ||
      Array.isArray(caixa.producao)
    ) {
      caixa.producao = {
        mel: 0,
        polen: 0,
        propolis: 0,
        apitoxina: 0,
      };
    } else {
      caixa.producao.mel = Number(caixa.producao.mel) || 0;
      caixa.producao.polen = Number(caixa.producao.polen) || 0;
      caixa.producao.propolis = Number(caixa.producao.propolis) || 0;
      caixa.producao.apitoxina = Number(caixa.producao.apitoxina) || 0;
    }

    if (!caixa.produz) {
      caixa.produz = {
        mel: false,
        propolis: false,
        polen: false,
        apitoxina: false,
      };
    }
  });

  document.getElementById("nomeApiario").textContent = apiario.nome;
  document.getElementById("enderecoApiario").textContent = apiario.endereco;

  renderizarCaixas();
  renderizarHistoricoVisitas();
  atualizarProducaoApiario();
  mostrarProximaVisita();
}

// =================================
// CARREGAMENTO ANTECIPADO LOCAL
// =================================

function carregarApiarioAntecipado() {
  const uidSalvo = localStorage.getItem(CHAVE_UID);

  if (!uidSalvo || !id) return;

  try {
    const chave = `beeManager_apiarios_${uidSalvo}`;

    const dados = JSON.parse(localStorage.getItem(chave) || "[]");

    const encontrado = dados.find((item) => item.id === id);

    if (!encontrado) {
      console.log("Apiário não encontrado na cópia local.");
      return;
    }

    exibirApiario(encontrado);

    uidCacheCarregado = uidSalvo;

    console.log("Apiário exibido imediatamente pela cópia local!");
  } catch (erro) {
    console.error("Erro ao carregar apiário local:", erro);
  }
}

// =================================
// LIMPAR DADOS DA TELA
// =================================

function limparApiarioTela() {
  apiario = null;

  document.getElementById("nomeApiario").textContent = "";
  document.getElementById("enderecoApiario").textContent = "";
  document.getElementById("listaCaixas").innerHTML = "";
  document.getElementById("totalCaixas").textContent = "0";
  document.getElementById("totalMel").textContent = "0 Kg";
  document.getElementById("dataProximaVisita").textContent = "";
}

// =================================
// CARREGAR APIÁRIO DO FIRESTORE
// =================================

async function carregarApiario() {
  console.time("Carregamento do apiário");

  try {
    if (!id) {
      alert("ID do apiário não informado.");
      window.location.href = "index.html";
      return;
    }

    const referencia = referenciaApiario();

    let resultado;

    if (navigator.onLine) {
      try {
        resultado = await getDoc(referencia);
      } catch (erroOnline) {
        console.warn("Falha online. Tentando cache...", erroOnline);
        resultado = await getDocFromCache(referencia);
      }
    } else {
      resultado = await getDocFromCache(referencia);
    }

    if (!resultado.exists()) {
      alert("Apiário não encontrado.");
      window.location.href = "index.html";
      return;
    }

    exibirApiario({
      id: resultado.id,
      ...resultado.data(),
    });

    uidCacheCarregado = usuarioAtual.uid;

    atualizarCopiaLocal();

    console.log("Apiário carregado com sucesso!");
  } catch (erro) {
    console.error("Erro ao carregar apiário:", erro);

    if (!navigator.onLine) {
      alert(
        "Não foi possível encontrar os dados deste apiário no dispositivo.",
      );
    } else {
      alert("Não foi possível carregar os dados do apiário.");
    }
  } finally {
    console.timeEnd("Carregamento do apiário");
  }
}

// =================================
// TEXTO STATUS
// =================================

function textoStatus(status) {
  if (status === "forte") return "🐝 Forte";
  if (status === "media") return "🟡 Média";

  return "🔴 Fraca";
}

function textoProduz(caixa) {
  const produtos = [];

  if (caixa.produz?.mel) produtos.push("Mel");
  if (caixa.produz?.propolis) produtos.push("Própolis");
  if (caixa.produz?.polen) produtos.push("Pólen");
  if (caixa.produz?.apitoxina) produtos.push("Apitoxina");

  return produtos.join(", ");
}

function escaparHTML(valor) {
  return String(valor ?? "").replace(/[&<>"']/g, (caractere) => {
    const caracteres = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;",
    };

    return caracteres[caractere];
  });
}

// =================================
// RENDERIZAR CAIXAS
// =================================

function renderizarCaixas() {
  const lista = document.getElementById("listaCaixas");
  const totalCaixas = document.getElementById("totalCaixas");

  if (!lista || !totalCaixas || !apiario) return;

  totalCaixas.textContent = apiario.caixas.length;
  lista.innerHTML = "";

  if (apiario.caixas.length === 0) {
    lista.innerHTML = "<p>Nenhuma caixa cadastrada.</p>";
    return;
  }

  apiario.caixas.forEach((caixa) => {

    const dataCapturaFormatada = caixa.dataCaptura
      ? new Date(`${caixa.dataCaptura}T00:00:00`).toLocaleDateString("pt-BR")
      : "Não informada";

    const forcaInicialTexto = {
      forte: "🐝 Forte",
      media: "🟡 Média",
      fraca: "🔴 Fraca",
    }[caixa.forcaInicial] || "Não informada";

    lista.innerHTML += `
      <div class="caixa">

        <div class="topo">

          <h2>${escaparHTML(caixa.nome)}</h2>

          <div class="cabecalho-direita">

            <div class="acoes-caixa">

              <button
                class="btn-colheita"
                onclick="abrirModalColheita(${caixa.id})">
                🍯
              </button>

              <button
                class="btn-editar"
                onclick="editarCaixa(${caixa.id})">
                ✏️
              </button>

              <button
                class="btn"
                onclick="abrirModalExcluirCaixa(${caixa.id})">
                ×
              </button>

            </div>

          </div>

        </div>

        <div class="linha-status">

          <p class="produzindo">
            🌿 Produzindo:
            ${textoProduz(caixa)}
          </p>

          <span class="status-caixa ${caixa.status}">
            Colmeia: ${textoStatus(caixa.status)}
          </span>

        </div>

        <div class="badges">

          <span class="info melgueira">
            📦 Melgueiras: ${caixa.melgueiras}
          </span>

          <span class="info alimentador">
            🥤 Alimentador:
            ${caixa.alimentador ? "Sim" : "Não"}
          </span>

          <span class="info realeiras">
            👑 Realeiras: ${caixa.realeiras || 0}
          </span>

          <span class="info realeira">
            👑 Rainha:
            ${caixa.rainha ? "Sim" : "Não"}
          </span>

          <div class="info producao">
            🍯 Produção:
            <div>
              ${listarProducao(caixa)}
            </div>
          </div>

        </div>

        <div class="historico-caixa">

          <h3>🐝 Histórico da Captura</h3>

          <p>
            <strong>📍 Local:</strong>
            ${escaparHTML(caixa.localCaptura || "Não informado")}
          </p>

          <p>
            <strong>📅 Data:</strong>
            ${dataCapturaFormatada}
          </p>

          <p>
            <strong>💪 Condição inicial:</strong>
            ${forcaInicialTexto}
          </p>

          <p>
            <strong>🐝 Quantidade de abelhas:</strong>
            ${escaparHTML(caixa.quantidadeAbelhas || "Não informado")}
          </p>

          <p class="observacoes-caixa">
            <strong>📝 Observações:</strong>
            ${escaparHTML(caixa.observacoesCaptura || "Nenhuma observação registrada.")}
          </p>

        </div>

      </div>
    `;
  });
}


// =================================
// HISTÓRICO DE VISITAS
// =================================


function renderizarHistoricoVisitas() {
  const lista = document.getElementById("listaHistoricoVisitas");

  if (!lista || !apiario) return;

  lista.innerHTML = "";

  if (!Array.isArray(apiario.visitas) || apiario.visitas.length === 0) {
    lista.innerHTML = "<p>Nenhuma visita registrada.</p>";
    return;
  }

  const historico = apiario.visitas
    .map((visita) => {
      // Compatibilidade com registros antigos.
      if (typeof visita === "string") {
        return {
          data: visita,
          observacoes: "Registro antigo, sem observações."
        };
      }

      return {
        data: visita.data,
        observacoes: visita.observacoes || "Sem observações registradas."
      };
    })
    .filter((visita) => visita.data)
    .sort((a, b) => b.data.localeCompare(a.data));

  // Mostra todas ou somente as 5 mais recentes.
  const visitasExibidas = mostrarTodasVisitas
    ? historico
    : historico.slice(0, 5);

  visitasExibidas.forEach((visita) => {
    const item = document.createElement("div");
    item.className = "item-historico-visita";

    const titulo = document.createElement("h3");
    titulo.textContent = `📅 ${new Date(
      `${visita.data}T00:00:00`
    ).toLocaleDateString("pt-BR")}`;

    const observacoes = document.createElement("p");
    observacoes.textContent = visita.observacoes;

    item.appendChild(titulo);
    item.appendChild(observacoes);

    lista.appendChild(item);
  });

  // Botão para expandir ou recolher o histórico.
  if (historico.length > 5) {
    const botao = document.createElement("button");

    botao.type = "button";
    botao.className = "btn-ver-visitas";

    botao.textContent = mostrarTodasVisitas
      ? "Mostrar somente as 5 mais recentes"
      : `Ver todas as visitas (${historico.length})`;

    botao.addEventListener("click", () => {
      mostrarTodasVisitas = !mostrarTodasVisitas;
      renderizarHistoricoVisitas();
    });

    lista.appendChild(botao);
  }
}


// =================================
// PRÓXIMA VISITA
// =================================

function mostrarProximaVisita() {
  const elemento = document.getElementById("dataProximaVisita");

  if (!elemento || !apiario) return;

  if (apiario.proximaVisita) {
    const dataFormatada = new Date(
      `${apiario.proximaVisita}T00:00:00`,
    ).toLocaleDateString("pt-BR");

    const agora = new Date();

    const ano = agora.getFullYear();
    const mes = String(agora.getMonth() + 1).padStart(2, "0");
    const dia = String(agora.getDate()).padStart(2, "0");

    const hoje = `${ano}-${mes}-${dia}`;

    if (apiario.proximaVisita < hoje) {
      elemento.textContent = "⚠️ Visita atrasada!";
    } else if (apiario.proximaVisita === hoje) {
      elemento.textContent = "📅 Visita prevista para hoje!";
    } else {
      elemento.textContent = dataFormatada;
    }
  } else {
    elemento.textContent = "Nenhuma visita agendada.";
  }
}

// =================================
// MODAL NOVA CAIXA
// =================================

function abrirModalCaixa() {
  const modal = document.getElementById("modalCaixa");

  modal.classList.remove("escondido");

  const formulario = document.getElementById("formNovaCaixa");

  formulario.scrollTop = 0;
  modal.scrollTop = 0;

  window.scrollTo(0, 0);
}

function fecharModalCaixa() {
  document.getElementById("modalCaixa").classList.add("escondido");
}

// =================================
// CADASTRAR / EDITAR CAIXA
// =================================


// =================================
// CADASTRAR / EDITAR CAIXA
// =================================

const formNovaCaixa = document.getElementById("formNovaCaixa");

if (formNovaCaixa) {
  formNovaCaixa.addEventListener("submit", async function (event) {
    event.preventDefault();

    if (!apiario || !usuarioAtual) return;

    // Dados do histórico da captura.
    const nome = document.getElementById("nomeCaixa").value.trim();

    const localCaptura = document.getElementById("localCaptura").value.trim();
    const dataCaptura = document.getElementById("dataCaptura").value;
    const forcaInicial = document.getElementById("forcaInicial").value;
    const quantidadeAbelhas = document.getElementById("quantidadeAbelhas").value.trim();
    const observacoesCaptura = document.getElementById("observacoesCaptura").value.trim();

    if (caixaEditando) {
      // Atualiza os dados da caixa existente.
      caixaEditando.nome = document.getElementById("nomeCaixa").value;

      caixaEditando.melgueiras = Number(
        document.getElementById("melgueiras").value,
      );

      caixaEditando.realeiras =
        Number(document.getElementById("realeiras").value) || 0;

      caixaEditando.alimentador =
        document.getElementById("alimentador").value === "true";

      caixaEditando.rainha =
        document.getElementById("rainha").value === "true";

      caixaEditando.status =
        document.getElementById("statusCaixa").value;

      caixaEditando.produz = {
        mel: document.getElementById("prodMel").checked,
        propolis: document.getElementById("prodPropolis").checked,
        polen: document.getElementById("prodPolen").checked,
        apitoxina: document.getElementById("prodApitoxina").checked,
      };

      // Atualiza os dados do histórico da captura.
      caixaEditando.localCaptura = localCaptura;
      caixaEditando.dataCaptura = dataCaptura;
      caixaEditando.forcaInicial = forcaInicial;
      caixaEditando.quantidadeAbelhas = quantidadeAbelhas;
      caixaEditando.observacoesCaptura = observacoesCaptura;

      caixaEditando = null;

    } else {
      // Cria uma nova caixa.
      const novaCaixa = {
        id: Date.now(),

        nome: document.getElementById("nomeCaixa").value,

        melgueiras: Number(
          document.getElementById("melgueiras").value,
        ),

        realeiras:
          Number(document.getElementById("realeiras").value) || 0,

        alimentador:
          document.getElementById("alimentador").value === "true",

        rainha:
          document.getElementById("rainha").value === "true",

        producao: {
          mel: 0,
          propolis: 0,
          polen: 0,
          apitoxina: 0,
        },

        producaoEmGramas: true,

        status: document.getElementById("statusCaixa").value,

        produz: {
          mel: document.getElementById("prodMel").checked,
          propolis: document.getElementById("prodPropolis").checked,
          polen: document.getElementById("prodPolen").checked,
          apitoxina: document.getElementById("prodApitoxina").checked,
        },

        // Histórico da captura.
        localCaptura,
        dataCaptura,
        forcaInicial,
        quantidadeAbelhas,
        observacoesCaptura,
      };

      apiario.caixas.push(novaCaixa);
    }

    formNovaCaixa.reset();

    fecharModalCaixa();

    renderizarCaixas();
    atualizarProducaoApiario();

    salvarApiario().catch((erro) => {
      console.error("Erro ao sincronizar caixa:", erro);
    });
  });
}


// =================================
// MODAL COLHEITA
// =================================

function abrirModalColheita(idCaixa) {
  caixaColheita = apiario?.caixas.find((caixa) => caixa.id === idCaixa);

  if (!caixaColheita) return;

  document.getElementById("nomeCaixaColheita").textContent = caixaColheita.nome;

  const produtoSelect = document.getElementById("produtoColheita");

  produtoSelect.innerHTML = '<option value="">Selecione o produto</option>';

  const produtos = [
    { chave: "mel", nome: "Mel" },
    { chave: "polen", nome: "Pólen" },
    { chave: "propolis", nome: "Própolis" },
    { chave: "apitoxina", nome: "Apitoxina" },
  ];

  produtos.forEach((produto) => {
    if (caixaColheita.produz?.[produto.chave]) {
      const opcao = document.createElement("option");
      opcao.value = produto.chave;
      opcao.textContent = produto.nome;
      produtoSelect.appendChild(opcao);
    }
  });

  document.getElementById("modalColheita").classList.remove("escondido");
}

function fecharModalColheita() {
  caixaColheita = null;
  document.getElementById("modalColheita").classList.add("escondido");
}

// =================================
// MODAL EXCLUIR CAIXA
// =================================

function abrirModalExcluirCaixa(idCaixa) {
  caixaParaExcluir = apiario?.caixas.find((caixa) => caixa.id === idCaixa);

  if (!caixaParaExcluir) return;

  document.getElementById("textoExcluirCaixa").textContent =
    `Deseja realmente excluir "${caixaParaExcluir.nome}"?`;

  document.getElementById("modalExcluirCaixa").classList.remove("escondido");
}

function fecharModalExcluirCaixa() {
  caixaParaExcluir = null;
  document.getElementById("modalExcluirCaixa").classList.add("escondido");
}

function confirmarExclusaoCaixa() {
  if (!caixaParaExcluir || !apiario || !usuarioAtual) return;

  const idExcluido = caixaParaExcluir.id;

  apiario.caixas = apiario.caixas.filter((caixa) => caixa.id !== idExcluido);

  fecharModalExcluirCaixa();
  renderizarCaixas();
  atualizarProducaoApiario();

  salvarApiario().catch((erro) => {
    console.error("Erro ao sincronizar exclusão:", erro);
  });
}

// =================================
// SALVAR COLHEITA
// =================================

const formColheita = document.getElementById("formColheita");

if (formColheita) {
  formColheita.addEventListener("submit", function (event) {
    event.preventDefault();

    const produto = document.getElementById("produtoColheita").value;

    const quantidade = Number(
      document.getElementById("quantidadeColheita").value,
    );

    if (!caixaColheita || !produto || quantidade <= 0) return;

    const quantidadeEmGramas =
      produto === "mel" ? quantidade * 1000 : quantidade;

    caixaColheita.producao[produto] += quantidadeEmGramas;

    renderizarCaixas();
    atualizarProducaoApiario();

    formColheita.reset();

    document.getElementById("unidadeColheita").textContent = "Kg";

    fecharModalColheita();

    salvarApiario().catch((erro) => {
      console.error("Erro ao sincronizar colheita:", erro);
    });
  });
}

// =================================
// EDITAR CAIXA
// =================================




function editarCaixa(idCaixa) {
  caixaEditando = apiario?.caixas.find(
    (caixa) => caixa.id === idCaixa
  );

  if (!caixaEditando) return;

  document.getElementById("nomeCaixa").value =
    caixaEditando.nome || "";

  document.getElementById("melgueiras").value =
    caixaEditando.melgueiras ?? 0;

  document.getElementById("realeiras").value =
    caixaEditando.realeiras || 0;

  document.getElementById("alimentador").value =
    caixaEditando.alimentador.toString();

  document.getElementById("rainha").value =
    caixaEditando.rainha.toString();

  document.getElementById("statusCaixa").value =
    caixaEditando.status || "media";

  document.getElementById("prodMel").checked =
    caixaEditando.produz?.mel || false;

  document.getElementById("prodPropolis").checked =
    caixaEditando.produz?.propolis || false;

  document.getElementById("prodPolen").checked =
    caixaEditando.produz?.polen || false;

  document.getElementById("prodApitoxina").checked =
    caixaEditando.produz?.apitoxina || false;

  // Recupera o histórico da captura.
  document.getElementById("localCaptura").value =
    caixaEditando.localCaptura || "";

  document.getElementById("dataCaptura").value =
    caixaEditando.dataCaptura || "";

  document.getElementById("forcaInicial").value =
    caixaEditando.forcaInicial || "";

  document.getElementById("quantidadeAbelhas").value =
    caixaEditando.quantidadeAbelhas || "";

  document.getElementById("observacoesCaptura").value =
    caixaEditando.observacoesCaptura || "";

  abrirModalCaixa();
}

// =================================
// PRODUÇÃO
// =================================

function atualizarProducaoApiario() {
  if (!apiario) return;

  let total = 0;

  apiario.caixas.forEach((caixa) => {
    total += Number(caixa.producao?.mel) || 0;
  });

  document.getElementById("totalMel").textContent =
    `${(total / 1000).toLocaleString("pt-BR")} Kg`;
}

function listarProducao(caixa) {
  const producao = caixa.producao || {};

  const produtos = [
    { nome: "Mel", valor: producao.mel, unidade: "kg", divisor: 1000 },
    { nome: "Pólen", valor: producao.polen, unidade: "g", divisor: 1 },
    { nome: "Própolis", valor: producao.propolis, unidade: "g", divisor: 1 },
    { nome: "Apitoxina", valor: producao.apitoxina, unidade: "g", divisor: 1 },
  ];

  const registrados = produtos.filter((produto) => Number(produto.valor) > 0);

  if (registrados.length === 0) {
    return "Nenhuma colheita registrada.";
  }

  return registrados
    .map((produto) => {
      const quantidade = Number(produto.valor) / produto.divisor;

      return `${produto.nome}: ${quantidade.toLocaleString("pt-BR")} ${produto.unidade}`;
    })
    .join("<br>");
}

// =================================
// UNIDADE DA COLHEITA
// =================================

const produtoColheita = document.getElementById("produtoColheita");

if (produtoColheita) {
  produtoColheita.addEventListener("change", function () {
    const unidade = document.getElementById("unidadeColheita");

    unidade.textContent = produtoColheita.value === "mel" ? "Kg" : "g";
  });
}

// =================================
// MODAL AGENDAR VISITA
// =================================

function abrirModalVisita() {
  document.getElementById("modalVisita").classList.remove("escondido");
}

function fecharModalVisita() {
  document.getElementById("modalVisita").classList.add("escondido");
}

const formVisita = document.getElementById("formVisita");

if (formVisita) {
  formVisita.addEventListener("submit", function (event) {
    event.preventDefault();

    if (!apiario) return;

    const dataEscolhida = dataVisita.value;

    if (!dataEscolhida) return;

    apiario.proximaVisita = dataEscolhida;

    fecharModalVisita();
    mostrarProximaVisita();

    salvarApiario().catch((erro) => {
      console.error("Erro ao sincronizar visita:", erro);
    });
  });
}
// =================================
// MODAL REGISTRAR VISITA REALIZADA
// =================================

function obterDataHoje() {
  const hoje = new Date();

  const ano = hoje.getFullYear();
  const mes = String(hoje.getMonth() + 1).padStart(2, "0");
  const dia = String(hoje.getDate()).padStart(2, "0");

  return `${ano}-${mes}-${dia}`;
}

function abrirModalRegistrarVisita() {
  const campoData = document.getElementById("dataVisitaRealizada");

  campoData.value = obterDataHoje();

  document.getElementById("modalRegistrarVisita").classList.remove("escondido");
}

function fecharModalRegistrarVisita() {
  document.getElementById("modalRegistrarVisita").classList.add("escondido");
}

const formRegistrarVisita = document.getElementById("formRegistrarVisita");

if (formRegistrarVisita) {
  formRegistrarVisita.addEventListener("submit", async function (event) {
    event.preventDefault();

    if (!apiario || !usuarioAtual) return;

    const dataRealizada = document.getElementById(
      "dataVisitaRealizada"
    ).value;

    const observacoes = document.getElementById(
      "observacoesVisita"
    ).value.trim();

    if (!dataRealizada) return;

    if (!Array.isArray(apiario.visitas)) {
      apiario.visitas = [];
    }

    const novoRegistro = {
      data: dataRealizada,
      observacoes: observacoes
    };

    // Evita duplicar registros da mesma data.
    const indiceExistente = apiario.visitas.findIndex((visita) => {
      const data = typeof visita === "string"
        ? visita
        : visita.data;

      return data === dataRealizada;
    });

    if (indiceExistente >= 0) {
      apiario.visitas[indiceExistente] = novoRegistro;
    } else {
      apiario.visitas.push(novoRegistro);
    }

    apiario.ultimaVisita = dataRealizada;
    // Limpa o agendamento após registrar a visita.
    apiario.proximaVisita = null;

    mostrarProximaVisita();

    document.getElementById("totalVisitas").textContent =
      apiario.visitas.length;

    renderizarHistoricoVisitas();

    formRegistrarVisita.reset();

    fecharModalRegistrarVisita();

    // Atualiza o cache local e sincroniza com o Firebase.
    try {
      await salvarApiario();

      console.log("Visita registrada com sucesso!");
    } catch (erro) {
      console.error("Erro ao sincronizar visita:", erro);
    }
  });
}

// =================================
// FUNÇÕES DISPONÍVEIS NO HTML
// =================================

window.abrirModalCaixa = abrirModalCaixa;
window.fecharModalCaixa = fecharModalCaixa;
window.abrirModalColheita = abrirModalColheita;
window.fecharModalColheita = fecharModalColheita;
window.abrirModalExcluirCaixa = abrirModalExcluirCaixa;
window.fecharModalExcluirCaixa = fecharModalExcluirCaixa;
window.confirmarExclusaoCaixa = confirmarExclusaoCaixa;
window.editarCaixa = editarCaixa;
window.abrirModalVisita = abrirModalVisita;
window.fecharModalVisita = fecharModalVisita;
window.abrirModalRegistrarVisita = abrirModalRegistrarVisita;
window.fecharModalRegistrarVisita = fecharModalRegistrarVisita;

// =================================
// INICIALIZAÇÃO
// =================================

// Exibe a cópia local antes de aguardar a autenticação.
carregarApiarioAntecipado();

console.time("Autenticação Firebase");

onAuthStateChanged(auth, async (usuario) => {
  console.timeLog("Autenticação Firebase", "Estado de autenticação recebido");

  if (!usuario) {
    usuarioAtual = null;

    // Não mantém dados de uma conta anterior na tela.
    limparApiarioTela();

    return;
  }

  usuarioAtual = usuario;

  // Se a conta confirmada é a mesma da cópia local,
  // e estamos offline, não precisamos buscar novamente.
  if (!navigator.onLine && uidCacheCarregado === usuario.uid) {
    console.log("Apiário confirmado pela autenticação.");
    return;
  }

  // Se a conta mudou, limpa os dados anteriores.
  if (uidCacheCarregado && uidCacheCarregado !== usuario.uid) {
    limparApiarioTela();
    uidCacheCarregado = null;
  }

  // Busca os dados atualizados ou utiliza o cache do Firestore.
  await carregarApiario();
});
