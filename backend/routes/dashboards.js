const express = require("express");
const router = express.Router();
const supabase = require("../db");

// 1. LISTAR TODOS OS DASHBOARDS
router.get("/", async (req, res) => {
  try {
    const { data, error } = await supabase
      .from("tb_dashboards")
      .select("*");

    if (error) throw error;
    res.json(data || []);
  } catch (err) {
    console.error("Erro ao listar dashboards:", err);
    res.status(500).json({ erro: "Erro ao buscar dashboards" });
  }
});

// Função compartilhada que retorna os dashboards com nivel_acesso e pode_editar
async function buscarDashboardsDoUsuario(idUsuario, res) {
  try {
    const idUser = Number(idUsuario);

    // 1. Dashboards em que o usuário é o gestor criador
    const { data: comoGestor, error: errGestor } = await supabase
      .from("tb_dashboards")
      .select("*")
      .eq("fk_gestor", idUser);

    if (errGestor) throw errGestor;

    // 2. Dashboards em que o usuário tem permissão compartilhada
    const { data: permissoes, error: errPerm } = await supabase
      .from("tb_dashboard_permissoes")
      .select("nivel_acesso, tb_dashboards(*)")
      .eq("fk_usuario", idUser);

    if (errPerm) throw errPerm;

    const mapa = new Map();

    // Adiciona os que ele é gestor
    (comoGestor || []).forEach((d) => {
      mapa.set(d.id_dashboard, {
        ...d,
        nivel_acesso: "gestor",
        pode_editar: true,
      });
    });

    // Adiciona os compartilhados (sem sobrescrever se ele já for gestor)
    (permissoes || []).forEach((p) => {
      if (p.tb_dashboards && !mapa.has(p.tb_dashboards.id_dashboard)) {
        const nivel = p.nivel_acesso || "usuario";
        mapa.set(p.tb_dashboards.id_dashboard, {
          ...p.tb_dashboards,
          nivel_acesso: nivel,
          pode_editar: nivel === "gestor" || nivel === "usuario",
        });
      }
    });

    res.json(Array.from(mapa.values()));
  } catch (err) {
    console.error("Erro ao buscar dashboards do usuário:", err);
    res.status(500).json({ erro: "Erro ao buscar dashboards do usuário" });
  }
}

// 2A. ROTA USADA POR dashboard.tsx e selecionar_dashboard.tsx
router.get("/usuario/:idUsuario", async (req, res) => {
  await buscarDashboardsDoUsuario(req.params.idUsuario, res);
});

// 2B. ROTA USADA POR dashboard_admin.tsx
router.get("/:idUsuario", async (req, res) => {
  await buscarDashboardsDoUsuario(req.params.idUsuario, res);
});

// 3. CRIAR NOVO DASHBOARD
router.post("/", async (req, res) => {
  try {
    const { nome_dashboard, descricao, fk_gestor } = req.body;

    if (!nome_dashboard || !fk_gestor) {
      return res.status(400).json({ erro: "Nome do dashboard e gestor são obrigatórios" });
    }

    const { data: novoDash, error: errDash } = await supabase
      .from("tb_dashboards")
      .insert([
        {
          nome_dashboard,
          descricao: descricao || null,
          fk_gestor: Number(fk_gestor),
        },
      ])
      .select()
      .single();

    if (errDash) throw errDash;

    // Cria automaticamente a permissão de 'gestor' na tb_dashboard_permissoes
    await supabase.from("tb_dashboard_permissoes").insert([
      {
        fk_dashboard: novoDash.id_dashboard,
        fk_usuario: Number(fk_gestor),
        nivel_acesso: "gestor",
      },
    ]);

    res.status(201).json({
      mensagem: "Dashboard criado com sucesso",
      dashboard: {
        ...novoDash,
        nivel_acesso: "gestor",
        pode_editar: true,
      },
    });
  } catch (err) {
    console.error("Erro ao criar dashboard:", err);
    res.status(500).json({ erro: "Erro ao criar dashboard" });
  }
});

// 4. EXCLUIR DASHBOARD
router.delete("/:id", async (req, res) => {
  try {
    const { id } = req.params;

    const { error } = await supabase
      .from("tb_dashboards")
      .delete()
      .eq("id_dashboard", id);

    if (error) throw error;
    res.json({ mensagem: "Dashboard excluído com sucesso" });
  } catch (err) {
    console.error("Erro ao excluir dashboard:", err);
    res.status(500).json({ erro: "Erro ao excluir dashboard" });
  }
});

module.exports = router;