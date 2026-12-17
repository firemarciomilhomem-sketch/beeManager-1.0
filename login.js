import {
  signInWithEmailAndPassword,
  signInWithPopup,
  browserPopupRedirectResolver,
  sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import { auth, googleProvider } from "./firebase.js";

const formLogin = document.getElementById("formLogin");
const mensagem = document.getElementById("mensagemLogin");
const btnGoogle = document.getElementById("btnGoogle");
const linkRecuperarSenha = document.getElementById("linkRecuperarSenha");

function mostrarMensagem(texto, tipo) {
  mensagem.textContent = texto;
  mensagem.className = `mensagem-formulario ${tipo}`;
}

// LOGIN COM E-MAIL E SENHA

formLogin.addEventListener("submit", async (event) => {
  event.preventDefault();

  const email = document.getElementById("email").value.trim();
  const senha = document.getElementById("senha").value;

  try {
    await signInWithEmailAndPassword(auth, email, senha);

    window.location.href = "index.html";
  } catch (erro) {
    console.error("Erro no login:", erro);

    if (
      erro.code === "auth/invalid-credential" ||
      erro.code === "auth/wrong-password" ||
      erro.code === "auth/user-not-found"
    ) {
      mostrarMensagem("E-mail ou senha incorretos.", "erro");
    } else if (erro.code === "auth/invalid-email") {
      mostrarMensagem("Digite um e-mail válido.", "erro");
    } else {
      mostrarMensagem("Não foi possível entrar. Tente novamente.", "erro");
    }
  }
});

// LOGIN COM GOOGLE

btnGoogle.addEventListener("click", async () => {
  try {
    await signInWithPopup(auth, googleProvider, browserPopupRedirectResolver);

    window.location.href = "index.html";
  } catch (erro) {
    console.error("DETALHES DO ERRO GOOGLE:", {
      code: erro.code,
      message: erro.message,
      name: erro.name,
      customData: erro.customData,
      stack: erro.stack,
    });

    mostrarMensagem(`Erro: ${erro.code} - ${erro.message}`, "erro");
  }
});
// RECUPERAÇÃO DE SENHA

linkRecuperarSenha.addEventListener("click", async (event) => {
    event.preventDefault();

    const email = document.getElementById("email").value.trim();

    if (!email) {
        mostrarMensagem("Digite seu e-mail para recuperar a senha.", "erro");
        return;
    }

    try {
        await sendPasswordResetEmail(auth, email);

        mostrarMensagem(
            "Se o endereço estiver cadastrado, você receberá um e-mail com as instruções para redefinir sua senha.",
            "sucesso"
        );

    } catch (erro) {
        console.error("Erro ao recuperar senha:", erro);

        if (erro.code === "auth/invalid-email") {
            mostrarMensagem("Digite um e-mail válido.", "erro");
        } else {
            mostrarMensagem(
                "Não foi possível enviar o e-mail. Tente novamente.",
                "erro"
            );
        }
    }
});
