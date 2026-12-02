const express = require("express");
const router = express.Router();
const supabase = require("../db");

router.post("/", async (req, res) => {
  try {
    const mensagem = String(req.body.mensagem || "").trim();
    const dashboardId = Number(req.body.dashboard_id);

    if (!mensagem) {
      return res.status(400).json({
        resposta: "Digite uma pergunta para continuar.",
      });
    }

    // Impede consultas sem uma planta selecionada.
    if (!Number.isInteger(dashboardId) || dashboardId <= 0) {
      return res.status(400).json({
        resposta: "Selecione uma planta para utilizar o chatbot.",
      });
    }

    // Verifica se o webhook está configurado.
    const webhookUrl = process.env.N8N_WEBHOOK_URL;
    if (!webhookUrl) {
      throw new Error("N8N_WEBHOOK_URL não configurada.");
    }

    // 1. Consulta os motores da planta (já serve para contar e mapear ID -> nome)
    const { data: motores, error: errMotores } = await supabase
      .from("tb_motores")
      .select("id_motor, nome_motor")
      .eq("fk_dashboard", dashboardId)
      .order("id_motor", { ascending: true });

    if (errMotores) throw errMotores;

    const listaMotores = motores || [];
    const quantidadeMotores = listaMotores.length;
    const idsMotores = listaMotores.map((m) => m.id_motor);
    const mapaNomesMotores = new Map(
      listaMotores.map((m) => [m.id_motor, m.nome_motor])
    );

    let alertas = [];
    let statusMotores = [];

    // Só busca alertas e status se houver motores cadastrados nessa planta
    if (idsMotores.length > 0) {
      // 2. Consulta os últimos cinco alertas da planta
      const { data: dadosAlertas, error: errAlertas } = await supabase
        .from("tb_alertas")
        .select("fk_motor, tipo_alerta, valor_detectado, horario, nivel_alerta")
        .in("fk_motor", idsMotores)
        .order("horario", { ascending: false })
        .limit(5);

      if (errAlertas) throw errAlertas;

      alertas = (dadosAlertas || []).map((a) => ({
        tipo_alerta: a.tipo_alerta,
        valor_detectado: a.valor_detectado,
        horario: a.horario,
        nivel_alerta: a.nivel_alerta,
        nome_motor: mapaNomesMotores.get(a.fk_motor) || `Motor ${a.fk_motor}`,
      }));

      // 3. Consulta o estado atual de vibração e temperatura dos motores
      const [{ data: statusVib, error: errVib }, { data: statusTemp, error: errTemp }] =
        await Promise.all([
          supabase
            .from("tb_status_motor")
            .select("fk_motor, estado, valor_vibracao, ultima_atualizacao")
            .in("fk_motor", idsMotores),
          supabase
            .from("tb_status_temp")
            .select("fk_motor, estado, valor_temp, ultima_atualizacao")
            .in("fk_motor", idsMotores),
        ]);

      if (errVib) throw errVib;
      if (errTemp) throw errTemp;

      const mapaVib = new Map((statusVib || []).map((v) => [v.fk_motor, v]));
      const mapaTemp = new Map((statusTemp || []).map((t) => [t.fk_motor, t]));

      // Monta o mesmo formato do LEFT JOIN que o n8n espera
      statusMotores = listaMotores.map((m) => {
        const vib = mapaVib.get(m.id_motor) || {};
        const temp = mapaTemp.get(m.id_motor) || {};

        return {
          id_motor: m.id_motor,
          nome_motor: m.nome_motor,
          estado_vibracao: vib.estado ?? null,
          valor_vibracao: vib.valor_vibracao ?? null,
          atualizacao_vibracao: vib.ultima_atualizacao ?? null,
          estado_temperatura: temp.estado ?? null,
          valor_temp: temp.valor_temp ?? null,
          atualizacao_temperatura: temp.ultima_atualizacao ?? null,
        };
      });
    }

    // 4. Organiza as informações que serão enviadas ao Gemini via n8n
    const contexto = {
      dashboard_id: dashboardId,
      quantidade_motores: quantidadeMotores,
      ultimos_alertas: alertas,
      status_atual_motores: statusMotores,
    };

    // 5. Encaminha a pergunta e o contexto ao n8n
    const respostaN8n = await fetch(webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        mensagem,
        dashboard_id: dashboardId,
        contexto,
      }),
    });

    const textoResposta = await respostaN8n.text();

    console.log("Status recebido do n8n:", respostaN8n.status);
    console.log("Resposta recebida do n8n:", textoResposta);

    const mensagemFallback =
      "Não consegui consultar essas informações no momento. Você poderia enviar uma pergunta mais específica ou detalhada? Assim, posso tentar localizar os dados necessários para ajudar.";

    if (!respostaN8n.ok) {
      console.error("Erro retornado pelo n8n:", textoResposta);
      return res.json({ resposta: mensagemFallback });
    }

    if (!textoResposta.trim()) {
      console.warn("O n8n retornou uma resposta vazia.");
      return res.json({ resposta: mensagemFallback });
    }

    let dadosN8n;
    try {
      dadosN8n = JSON.parse(textoResposta);
    } catch (erro) {
      console.error("Resposta JSON inválida do n8n:", textoResposta);
      return res.json({ resposta: mensagemFallback });
    }

    const resposta = dadosN8n?.resposta || dadosN8n?.output;

    if (typeof resposta !== "string" || !resposta.trim()) {
      console.warn("O n8n não retornou o campo resposta/output corretamente.");
      return res.json({ resposta: mensagemFallback });
    }

    return res.json({ resposta });
  } catch (erro) {
    console.error("Erro no chatbot:", erro);

    return res.status(500).json({
      resposta: "Ocorreu um erro ao consultar o chatbot. Tente novamente.",
    });
  }
});

module.exports = router;