const express = require("express");
const router = express.Router();
const supabase = require("../db");
const bcrypt = require("bcrypt");

// CADASTRO
// CADASTRO
router.post("/cadastro", async (req, res) => {
  try {
    const { nome, email, senha } = req.body;

    // Validação dos campos obrigatórios
    if (!nome?.trim() || !email?.trim() || !senha?.trim()) {
      return res
        .status(400)
        .json({ message: "Nome, email e senha são obrigatórios." });
    }

    const emailLimpo = email.trim().toLowerCase();

    // Formato básico de email
    const emailValido = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailLimpo);
    if (!emailValido) {
      return res.status(400).json({ message: "Email inválido." });
    }

    // Evita cadastrar email duplicado
    const { data: existente, error: erroBusca } = await supabase
      .from("tb_usuarios")
      .select("id_usuario")
      .eq("email_usuario", emailLimpo);

    if (erroBusca) return res.status(500).json(erroBusca);
    if (existente && existente.length > 0) {
      return res.status(409).json({ message: "Este email já está cadastrado." });
    }

    const senhaHash = await bcrypt.hash(senha, 10);

    const { error } = await supabase
      .from("tb_usuarios")
      .insert([
        {
          nome_usuario: nome.trim(),
          email_usuario: emailLimpo,
          senha_usuario: senhaHash,
        },
      ]);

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

    // Evita erro se vier vazio
    if (!email?.trim() || !senha) {
      return res.status(400).json({ message: "Email e senha são obrigatórios." });
    }

    const emailLimpo = email.trim().toLowerCase();

    const { data: results, error } = await supabase
      .from("tb_usuarios")
      .select("*")
      .eq("email_usuario", emailLimpo);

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
// EDITAR PERFIL
router.put("/editar/:id", async (req, res) => {
  const { id } = req.params;
  const { nome, email, senha } = req.body;

  try {
    // Nome e email são obrigatórios (senha é opcional)
    if (!nome?.trim() || !email?.trim()) {
      return res
        .status(400)
        .json({ message: "Nome e email são obrigatórios." });
    }

    const emailLimpo = email.trim().toLowerCase();

    // Formato básico de email
    const emailValido = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailLimpo);
    if (!emailValido) {
      return res.status(400).json({ message: "Email inválido." });
    }

    // Evita usar o email de OUTRO usuário
    const { data: existente, error: erroBusca } = await supabase
      .from("tb_usuarios")
      .select("id_usuario")
      .eq("email_usuario", emailLimpo)
      .neq("id_usuario", id);

    if (erroBusca) return res.status(500).json(erroBusca);
    if (existente && existente.length > 0) {
      return res.status(409).json({ message: "Este email já está em uso." });
    }

    const dadosAtualizados = {
      nome_usuario: nome.trim(),
      email_usuario: emailLimpo,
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