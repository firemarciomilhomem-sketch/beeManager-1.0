
import {
  onAuthStateChanged,
  signOut,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import { auth } from "./firebase.js";
import { registrarUsuario } from "./usuario.js";

const CHAVE_UID = "beeManager_uid";

console.time("Tempo até autenticação");

onAuthStateChanged(auth, (usuario) => {
  console.timeEnd("Tempo até autenticação");

  if (!usuario) {
    window.location.replace("login.html");
    return;
  }

  // Guardar somente o UID da última conta autenticada
  localStorage.setItem(CHAVE_UID, usuario.uid);

  // Registrar usuário em segundo plano
  console.time("Registro do usuário");

  registrarUsuario(usuario)
    .then(() => {
      console.timeEnd("Registro do usuário");
      console.log("Usuário sincronizado com o Firestore.");
    })
    .catch((erro) => {
      console.timeEnd("Registro do usuário");
      console.error("Erro ao registrar usuário:", erro);
    });

  // Exibir nome
  const mensagemUsuario = document.getElementById("mensagemUsuario");

  if (mensagemUsuario) {
    const nome = usuario.displayName || usuario.email;
    mensagemUsuario.textContent = `🐝 Bem-vindo, ${nome}! É bom ter você por aqui.`;
  }
});

// Botão sair
const btnSair = document.querySelector(".btn-sair");

if (btnSair) {
  btnSair.addEventListener("click", async () => {
    try {
      await signOut(auth);

      localStorage.removeItem(CHAVE_UID);

      window.location.replace("login.html");
    } catch (erro) {
      console.error("Erro ao sair:", erro);
      alert("Não foi possível sair da conta.");
    }
  });
}
