
const express = require("express");
const router = express.Router();
const db = require("../db");

// Executa consultas MySQL utilizando Promises.
function consultarBanco(sql, parametros = []) {
  return new Promise((resolve, reject) => {
    db.query(sql, parametros, (erro, resultado) => {
      if (erro) {
        reject(erro);
      } else {
        resolve(resultado);
      }
    });
  });
}

router.post("/", async (req, res) => {
  try {
    const mensagem = String(req.body.mensagem || "").trim();
    const dashboardId = Number(req.body.dashboard_id);

    if (!mensagem) {
      return res.status(400).json({
        resposta: "Digite uma pergunta para continuar."
      });
    }

    // Impede consultas sem uma planta selecionada.
    if (!Number.isInteger(dashboardId) || dashboardId <= 0) {
      return res.status(400).json({
        resposta: "Selecione uma planta para utilizar o chatbot."
      });
    }

    // Verifica se o webhook está configurado.
    const webhookUrl = process.env.N8N_WEBHOOK_URL;

    if (!webhookUrl) {
      throw new Error("N8N_WEBHOOK_URL não configurada.");
    }

    // Consulta a quantidade de motores da planta.
    const sqlMotores = `
      SELECT COUNT(*) AS total
      FROM tb_motores
      WHERE fk_dashboard = ?
    `;

    const resultadoMotores = await consultarBanco(
      sqlMotores,
      [dashboardId]
    );

    const quantidadeMotores = resultadoMotores[0].total;

    // Consulta os últimos cinco alertas da planta.
    const sqlAlertas = `
      SELECT
        a.tipo_alerta,
        a.valor_detectado,
        a.horario,
        a.nivel_alerta,
        m.nome_motor
      FROM tb_alertas a
      INNER JOIN tb_motores m
        ON m.id_motor = a.fk_motor
      WHERE m.fk_dashboard = ?
      ORDER BY a.horario DESC
      LIMIT 5
    `;

    const alertas = await consultarBanco(
      sqlAlertas,
      [dashboardId]
    );


    // Consulta o estado atual de vibração e temperatura dos motores.
    const sqlStatusMotores = `
      SELECT
        m.id_motor,
        m.nome_motor,

        sm.estado AS estado_vibracao,
        sm.valor_vibracao,
        sm.ultima_atualizacao AS atualizacao_vibracao,

        st.estado AS estado_temperatura,
        st.valor_temp,
        st.ultima_atualizacao AS atualizacao_temperatura

      FROM tb_motores m

      LEFT JOIN tb_status_motor sm
        ON sm.fk_motor = m.id_motor

      LEFT JOIN tb_status_temp st
        ON st.fk_motor = m.id_motor

      WHERE m.fk_dashboard = ?

      ORDER BY m.id_motor
    `;

    const statusMotores = await consultarBanco(
      sqlStatusMotores,
      [dashboardId]
    );


    // Organiza as informações que serão enviadas ao Gemini.
    const contexto = {
      dashboard_id: dashboardId,
      quantidade_motores: quantidadeMotores,
      ultimos_alertas: alertas,
      status_atual_motores: statusMotores
    };

    // Encaminha a pergunta e o contexto ao n8n.
    const respostaN8n = await fetch(webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        mensagem,
        dashboard_id: dashboardId,
        contexto
      })
    });

    
const textoResposta = await respostaN8n.text();

  console.log("Status recebido do n8n:", respostaN8n.status);
  console.log("Resposta recebida do n8n:", textoResposta);

  const mensagemFallback =
      "Não consegui consultar essas informações no momento. Você poderia enviar uma pergunta mais específica ou detalhada? Assim, posso tentar localizar os dados necessários para ajudar.";

  // Se o n8n retornar erro HTTP
  if (!respostaN8n.ok) {
      console.error("Erro retornado pelo n8n:", textoResposta);

      return res.json({
          resposta: mensagemFallback
      });
  }

  // Se o n8n retornar uma resposta vazia
  if (!textoResposta.trim()) {
      console.warn("O n8n retornou uma resposta vazia.");

      return res.json({
          resposta: mensagemFallback
      });
  }

  let dadosN8n;

  try {
      dadosN8n = JSON.parse(textoResposta);
  } catch (erro) {
      console.error("Resposta JSON inválida do n8n:", textoResposta);

      return res.json({
          resposta: mensagemFallback
      });
  }

  // Se o JSON não possuir uma resposta válida
  if (
      !dadosN8n ||
      typeof dadosN8n.resposta !== "string" ||
      !dadosN8n.resposta.trim()
  ) {
      console.warn("O n8n não retornou o campo resposta corretamente.");

      return res.json({
          resposta: mensagemFallback
      });
  }


    if (!respostaN8n.ok) {
      console.error("Erro retornado pelo n8n:", dadosN8n);

      return res.status(502).json({
        resposta: "Não consegui processar sua pergunta agora."
      });
    }

    // Devolve a resposta do Gemini ao aplicativo.
    const resposta =
      dadosN8n.resposta || dadosN8n.output;

    if (!resposta) {
      throw new Error("O n8n retornou uma resposta vazia.");
    }

    return res.json({
      resposta
    });

  } catch (erro) {
    console.error("Erro no chatbot:", erro);

    return res.status(500).json({
      resposta: "Ocorreu um erro ao consultar o chatbot. Tente novamente."
    });
  }
});

module.exports = router;
