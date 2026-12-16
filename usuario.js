export async function registrarUsuario(usuario) {
    console.log("TESTE NOVO USUARIO.JS");
    
import {
    doc,
    getDoc,
    setDoc,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

import { db } from "./firebase.js";

// ============================
// REGISTRAR USUÁRIO NO FIRESTORE
// ============================

export async function registrarUsuario(usuario) {

    if (!usuario) return;

    const referenciaUsuario = doc(
        db,
        "usuarios",
        usuario.uid
    );

    const documento = await getDoc(referenciaUsuario);
    console.log("DOCUMENTO DO USUÁRIO EXISTE:", documento.exists());

    const dadosUsuario = {
        nome: usuario.displayName || "",
        email: usuario.email || ""
    };

    if (!documento.exists()) {
console.count("GRAVAÇÃO AUTOMÁTICA DO USUÁRIO");
        await setDoc(referenciaUsuario, {
            ...dadosUsuario,
            criadoEm: serverTimestamp()
        });

        return;
    }

    const dadosAtuais = documento.data();

    const nomeMudou = dadosAtuais.nome !== dadosUsuario.nome;
    const emailMudou = dadosAtuais.email !== dadosUsuario.email;

    if (nomeMudou || emailMudou) {

        await setDoc(referenciaUsuario, dadosUsuario, {
            merge: true
        });

    }

}
