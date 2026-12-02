const express = require("express");
const router = express.Router();
const supabase = require("../db");
const bcrypt = require("bcrypt");

// CADASTRO
router.post("/cadastro", async (req, res) => {
  try {
    const { nome, email, senha } = req.body;
    const senhaHash = await bcrypt.hash(senha, 10);

    const { error } = await supabase
      .from("tb_usuarios")
      .insert([{ nome_usuario: nome, email_usuario: email, senha_usuario: senhaHash }]);

    if (error) return res.status(500).json(error);
    res.json({ message: "Usuário criado!" });
  } catch (err) {
    res.status(500).json(err);
  }
});

// LOGIN
router.post("/login", async (req, res) => {
  try {
    const { email, senha } = req.body;

    const { data: results, error } = await supabase
      .from("tb_usuarios")
      .select("*")
      .eq("email_usuario", email);

    if (error) return res.status(500).json(error);
    if (!results || results.length === 0) {
      return res.status(401).json({ message: "Usuário não encontrado" });
    }

    const usuario = results[0];
    const senhaValida = await bcrypt.compare(senha, usuario.senha_usuario);

    if (!senhaValida) {
      return res.status(401).json({ message: "Senha inválida" });
    }

    const { senha_usuario, ...usuarioSeguro } = usuario;

    res.json({ message: "Login OK", usuario: usuarioSeguro });
  } catch (err) {
    res.status(500).json(err);
  }
});

// EDITAR PERFIL
router.put("/editar/:id", async (req, res) => {
  const { id } = req.params;
  const { nome, email, senha } = req.body;

  try {
    const dadosAtualizados = {
      nome_usuario: nome,
      email_usuario: email,
    };

    if (senha && senha.trim() !== "") {
      dadosAtualizados.senha_usuario = await bcrypt.hash(senha, 10);
    }

    const { error } = await supabase
      .from("tb_usuarios")
      .update(dadosAtualizados)
      .eq("id_usuario", id);

    if (error) return res.status(500).json(error);
    res.json({ message: "Perfil atualizado!" });
  } catch (error) {
    res.status(500).json(error);
  }
});

module.exports = router;