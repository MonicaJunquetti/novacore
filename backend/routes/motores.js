const express = require("express");
const router = express.Router();
const supabase = require("../db");

// 1. CONTAGEM DE STATUS DOS MOTORES (Normal, Alerta, Crítico)
router.get("/status-contagem", async (req, res) => {
  try {
    const dashboardId = req.query.dashboard_id;

    let query = supabase.from("tb_motores").select("id_motor, fk_dashboard");
    if (dashboardId) {
      query = query.eq("fk_dashboard", Number(dashboardId));
    }

    const { data: motores, error } = await query;
    if (error) throw error;

    if (!motores || motores.length === 0) {
      return res.json({ normal: 0, alerta: 0, critico: 0 });
    }

    const idsMotores = motores.map((m) => m.id_motor);

    // Corrigido: a coluna real no banco é "estado"
    const { data: statusVib } = await supabase
      .from("tb_status_motor")
      .select("fk_motor, estado")
      .in("fk_motor", idsMotores);

    const { data: statusTemp } = await supabase
      .from("tb_status_temp")
      .select("fk_motor, estado")
      .in("fk_motor", idsMotores);

    const mapVib = new Map((statusVib || []).map((s) => [s.fk_motor, s.estado]));
    const mapTemp = new Map((statusTemp || []).map((s) => [s.fk_motor, s.estado]));

    let normal = 0;
    let alerta = 0;
    let critico = 0;

    motores.forEach((m) => {
      const vib = (mapVib.get(m.id_motor) || "ok").toLowerCase();
      const temp = (mapTemp.get(m.id_motor) || "ok").toLowerCase();

      if (vib.includes("crit") || vib === "erro" || temp.includes("crit") || temp === "erro") {
        critico++;
      } else if (vib.includes("alert") || temp.includes("alert")) {
        alerta++;
      } else {
        normal++;
      }
    });

    res.json({ normal, alerta, critico });
  } catch (err) {
    console.error("Erro em /motores/status-contagem:", err);
    res.status(500).json({ erro: "Erro ao contar status dos motores" });
  }
});

// Função auxiliar para montar lista completa de motores com seus status e últimas leituras
async function listarMotoresComStatus(dashboardId = null) {
  let query = supabase.from("tb_motores").select("*").order("id_motor", { ascending: true });

  if (dashboardId) {
    query = query.eq("fk_dashboard", Number(dashboardId));
  }

  const { data: motores, error } = await query;
  if (error) throw error;
  if (!motores || motores.length === 0) return [];

  const ids = motores.map((m) => m.id_motor);

  const [{ data: statusVib }, { data: statusTemp }] = await Promise.all([
    supabase.from("tb_status_motor").select("*").in("fk_motor", ids),
    supabase.from("tb_status_temp").select("*").in("fk_motor", ids),
  ]);

  const mapVib = new Map((statusVib || []).map((s) => [s.fk_motor, s]));
  const mapTemp = new Map((statusTemp || []).map((s) => [s.fk_motor, s]));

  return motores.map((m) => {
    const vib = mapVib.get(m.id_motor);
    const temp = mapTemp.get(m.id_motor);

    // Corrigido: lê a coluna real "estado" e mantém o padrão "ok"
    return {
      ...m,
      status_vibracao: vib?.estado || "ok",
      valor_vibracao: vib?.valor_vibracao ?? 0,
      status_temperatura: temp?.estado || "ok",
      valor_temp: temp?.valor_temp ?? 0,
    };
  });
}

// Função auxiliar para montar lista completa de motores com seus status e últimas leituras
async function listarMotoresComStatus(dashboardId = null) {
  let query = supabase.from("tb_motores").select("*").order("id_motor", { ascending: true });

  if (dashboardId) {
    query = query.eq("fk_dashboard", Number(dashboardId));
  }

  const { data: motores, error } = await query;
  if (error) throw error;
  if (!motores || motores.length === 0) return [];

  const ids = motores.map((m) => m.id_motor);

  const [{ data: statusVib }, { data: statusTemp }] = await Promise.all([
    supabase.from("tb_status_motor").select("*").in("fk_motor", ids),
    supabase.from("tb_status_temp").select("*").in("fk_motor", ids),
  ]);

  const mapVib = new Map((statusVib || []).map((s) => [s.fk_motor, s]));
  const mapTemp = new Map((statusTemp || []).map((s) => [s.fk_motor, s]));

  return motores.map((m) => {
    const vib = mapVib.get(m.id_motor);
    const temp = mapTemp.get(m.id_motor);

    return {
      ...m,
      status_vibracao: vib?.status_vibracao || "Normal",
      valor_vibracao: vib?.valor_vibracao ?? 0,
      status_temperatura: temp?.status_temperatura || "Normal",
      valor_temp: temp?.valor_temp ?? 0,
    };
  });
}

// 2. ROTA EXATA QUE O APP CHAMA: GET /motores/dashboard/:idDashboard
router.get("/dashboard/:idDashboard", async (req, res) => {
  try {
    const lista = await listarMotoresComStatus(req.params.idDashboard);
    res.json(lista);
  } catch (err) {
    console.error("Erro ao buscar motores do dashboard:", err);
    res.status(500).json({ erro: "Erro ao buscar motores do dashboard" });
  }
});

// 3. LISTAR TODOS OS MOTORES (ou filtrados por ?dashboard_id=)
router.get("/", async (req, res) => {
  try {
    const lista = await listarMotoresComStatus(req.query.dashboard_id || null);
    res.json(lista);
  } catch (err) {
    console.error("Erro ao listar motores:", err);
    res.status(500).json({ erro: "Erro ao listar motores" });
  }
});

// 4. CRIAR NOVO MOTOR: POST /motores
// 4. CRIAR NOVO MOTOR: POST /motores
router.post("/", async (req, res) => {
  try {
    const {
      nome_motor,
      localizacao,
      numero_polos,
      rpm_nominal,
      potencia_motor,
      cor_grafico,
      classe_isolamento,
      voltagem_nominal,
      corrente_nominal,
      fator_potencia,
      rendimento,
      espessura_carcaca,
      area_conducao,
      condutividade_metal,
      raio_interno_carcaca,
      raio_externo_estator,
      comprimento_estator,
      fk_dashboard,
    } = req.body;

    // Validação dos campos obrigatórios com mensagem clara para o app exibir
    if (!nome_motor || !String(nome_motor).trim()) {
      return res.status(400).json({ erro: "O nome do motor é obrigatório.", message: "O nome do motor é obrigatório." });
    }
    if (!localizacao || !String(localizacao).trim()) {
      return res.status(400).json({ erro: "A localização/setor é obrigatória.", message: "A localização/setor é obrigatória." });
    }
    if (numero_polos === undefined || numero_polos === null || numero_polos === "") {
      return res.status(400).json({ erro: "O número de polos é obrigatório.", message: "O número de polos é obrigatório." });
    }
    if (rpm_nominal === undefined || rpm_nominal === null || rpm_nominal === "") {
      return res.status(400).json({ erro: "O RPM nominal é obrigatório.", message: "O RPM nominal é obrigatório." });
    }
    if (potencia_motor === undefined || potencia_motor === null || potencia_motor === "") {
      return res.status(400).json({ erro: "A potência do motor é obrigatória.", message: "A potência do motor é obrigatória." });
    }
    if (!fk_dashboard) {
      return res.status(400).json({ erro: "Dashboard não selecionado.", message: "Dashboard não selecionado." });
    }

    const novoRegistro = {
      nome_motor: String(nome_motor).trim(),
      localizacao: String(localizacao).trim(),
      numero_polos: Number(numero_polos),
      rpm_nominal: Number(rpm_nominal),
      potencia_motor: Number(potencia_motor),
      cor_grafico: cor_grafico || "#6C5DD1",
      classe_isolamento: classe_isolamento && classe_isolamento.trim() !== "" ? classe_isolamento.trim() : "F",
      voltagem_nominal: voltagem_nominal !== null && voltagem_nominal !== "" ? Number(voltagem_nominal) : null,
      corrente_nominal: corrente_nominal !== null && corrente_nominal !== "" ? Number(corrente_nominal) : null,
      fator_potencia: fator_potencia !== null && fator_potencia !== "" ? Number(fator_potencia) : null,
      rendimento: rendimento !== null && rendimento !== "" ? Number(rendimento) : null,
      espessura_carcaca: espessura_carcaca !== null && espessura_carcaca !== "" ? Number(espessura_carcaca) : null,
      area_conducao: area_conducao !== null && area_conducao !== "" ? Number(area_conducao) : null,
      condutividade_metal: condutividade_metal !== null && condutividade_metal !== "" ? Number(condutividade_metal) : null,
      raio_interno_carcaca: raio_interno_carcaca !== null && raio_interno_carcaca !== "" ? Number(raio_interno_carcaca) : null,
      raio_externo_estator: raio_externo_estator !== null && raio_externo_estator !== "" ? Number(raio_externo_estator) : null,
      comprimento_estator: comprimento_estator !== null && comprimento_estator !== "" ? Number(comprimento_estator) : null,
      fk_dashboard: Number(fk_dashboard),
    };

    const { data: motorCriado, error } = await supabase
      .from("tb_motores")
      .insert([novoRegistro])
      .select()
      .single();

    if (error) {
      console.error("Erro Supabase ao cadastrar motor:", error);
      return res.status(400).json({
        erro: `Erro no banco: ${error.message}`,
        message: `Erro no banco: ${error.message}`,
      });
    }

    res.status(201).json({
      mensagem: "Motor cadastrado com sucesso",
      motor: motorCriado,
      ...motorCriado,
    });
  } catch (err) {
    console.error("Erro ao cadastrar motor:", err);
    res.status(500).json({ erro: "Erro interno ao cadastrar motor", message: "Erro interno ao cadastrar motor" });
  }
});

// 5. ATUALIZAR MOTOR
router.put("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { error, data } = await supabase
      .from("tb_motores")
      .update(req.body)
      .eq("id_motor", Number(id))
      .select()
      .single();

    if (error) throw error;
    res.json({ mensagem: "Motor atualizado", motor: data });
  } catch (err) {
    console.error("Erro ao atualizar motor:", err);
    res.status(500).json({ erro: "Erro ao atualizar motor" });
  }
});

// 6. EXCLUIR MOTOR
router.delete("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { error } = await supabase
      .from("tb_motores")
      .delete()
      .eq("id_motor", Number(id));

    if (error) throw error;
    res.json({ mensagem: "Motor excluído com sucesso" });
  } catch (err) {
    console.error("Erro ao excluir motor:", err);
    res.status(500).json({ erro: "Erro ao excluir motor" });
  }
});

module.exports = router;