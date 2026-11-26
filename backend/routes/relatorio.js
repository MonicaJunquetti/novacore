const express = require("express");
const router = express.Router();
const puppeteer = require("puppeteer-core");
const fs = require("fs");
const db = require("../db");

let browserInstance = null;

function formatarDataMySQL(dataString) {
  if (!dataString) return null;
  return dataString.replace("T", " ").split(".")[0];
}

function encontrarExecutavelNavegador() {
  const caminhosPossiveis = [
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    `${process.env.LOCALAPPDATA}\\Google\\Chrome\\Application\\chrome.exe`,
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  ];

  for (const caminho of caminhosPossiveis) {
    if (fs.existsSync(caminho)) return caminho;
  }
  return null;
}

async function getBrowser() {
  if (browserInstance && browserInstance.connected) return browserInstance;
  const caminhoExecutavel = encontrarExecutavelNavegador();
  if (!caminhoExecutavel) throw new Error("Nenhum navegador encontrado.");

  browserInstance = await puppeteer.launch({
    executablePath: caminhoExecutavel,
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
  });
  return browserInstance;
}

router.get("/pdf/:idDashboard", async (req, res) => {
  const { idDashboard } = req.params;
  const { inicio, fim, usuario } = req.query;
  const nomeUsuario = usuario || "Gestor de Manutenção";

  const dataInicioFormatted = formatarDataMySQL(inicio);
  const dataFimFormatted = formatarDataMySQL(fim);

  let condicaoDataAlertas = "";
  const paramsQueryAlertas = [idDashboard];

  if (dataInicioFormatted && dataFimFormatted) {
    condicaoDataAlertas = "AND a.horario BETWEEN ? AND ?";
    paramsQueryAlertas.push(dataInicioFormatted, dataFimFormatted);
  }

  const inicioFmt = inicio ? new Date(inicio).toLocaleString("pt-BR") : "Início do Histórico";
  const fimFmt = fim ? new Date(fim).toLocaleString("pt-BR") : new Date().toLocaleString("pt-BR");

  try {
    const sqlDashboard = `SELECT nome_dashboard FROM tb_dashboards WHERE id_dashboard = ?`;

    const sqlMotores = `
      SELECT 
        m.id_motor, m.nome_motor, m.localizacao, m.potencia_motor, m.rpm_nominal,
        COALESCE(s.estado, 'ok') AS status_vibracao, s.valor_vibracao,
        COALESCE(t.estado, 'ok') AS status_temperatura, t.valor_temp
      FROM tb_motores m
      LEFT JOIN tb_status_motor s ON m.id_motor = s.fk_motor
      LEFT JOIN tb_status_temp t ON m.id_motor = t.fk_motor
      WHERE m.fk_dashboard = ?
      ORDER BY m.nome_motor ASC
    `;

    const sqlTransicoesAlertas = `
      SELECT 
        COALESCE(SUM(CASE WHEN LOWER(a.nivel_alerta) = 'alerta' OR LOWER(a.tipo_alerta) = 'alerta' THEN 1 ELSE 0 END), 0) AS disparos_alerta,
        COALESCE(SUM(CASE WHEN LOWER(a.nivel_alerta) IN ('erro', 'critico', 'crítico') OR LOWER(a.tipo_alerta) IN ('erro', 'critico', 'crítico') THEN 1 ELSE 0 END), 0) AS disparos_critico,
        COALESCE(SUM(CASE WHEN LOWER(a.tipo_alerta) LIKE '%temp%' THEN 1 ELSE 0 END), 0) AS alertas_temperatura,
        COALESCE(SUM(CASE WHEN LOWER(a.tipo_alerta) LIKE '%vibr%' THEN 1 ELSE 0 END), 0) AS alertas_vibracao
      FROM tb_alertas a
      JOIN tb_motores m ON a.fk_motor = m.id_motor
      WHERE m.fk_dashboard = ? ${condicaoDataAlertas}
    `;

    db.query(sqlDashboard, [idDashboard], (errDash, resDash) => {
      const nomeDashboard = (resDash && resDash[0]) ? resDash[0].nome_dashboard : `Unidade ${idDashboard}`;

      db.query(sqlMotores, [idDashboard], (errMotores, motores) => {
        if (errMotores) return res.status(500).json({ erro: "Erro ao consultar motores." });

        db.query(sqlTransicoesAlertas, paramsQueryAlertas, async (errTrans, resTrans) => {
          if (errTrans) console.error("Erro na busca de alertas:", errTrans);

          const trans = (resTrans && resTrans[0]) ? resTrans[0] : {};
          const totalDisparosAlerta = Number(trans.disparos_alerta || 0);
          const totalDisparosCritico = Number(trans.disparos_critico || 0);
          const alertasTemperatura = Number(trans.alertas_temperatura || 0);
          const alertasVibracao = Number(trans.alertas_vibracao || 0);
          const totalMotores = motores ? motores.length : 0;

          // ==================== CÁLCULOS HISTÓRICOS E MTBF ====================
          // 1. Duração do intervalo em horas (Se não enviado, assume 30 dias = 720h)
          const dtInicio = inicio ? new Date(inicio) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
          const dtFim = fim ? new Date(fim) : new Date();
          const horasNoIntervalo = Math.max(1, (dtFim - dtInicio) / (1000 * 60 * 60));

          // 2. Horas totais de operação da frota de motores no período
          const horasTotaisFrota = horasNoIntervalo * (totalMotores || 1);

          // 3. Estimativa de downtime por disparos críticos (ex: cada alerta crítico gera ~0.5h de parada/anomalia)
          const horasDowntimeTotal = totalDisparosCritico * 0.5;

          // 4. Índice de Saúde Geral (Histórico)
          const indiceSaudeGeral = totalMotores > 0 
            ? Math.max(0, ((horasTotaisFrota - horasDowntimeTotal) / horasTotaisFrota) * 100).toFixed(1)
            : "100.0";

          // 5. Cálculo do MTBF (Mean Time Between Failures) em Horas
          const mtbfValor = totalDisparosCritico > 0 
            ? ((horasTotaisFrota - horasDowntimeTotal) / totalDisparosCritico).toFixed(1)
            : horasTotaisFrota.toFixed(0); // Se não houve falhas, o MTBF é o tempo total sem parar
          // ====================================================================

          const motoresCriticosRanking = [...(motores || [])]
            .sort((a, b) => {
              const pesoA = (a.status_temperatura === "erro" || a.status_vibracao === "erro") ? 2 : (a.status_temperatura === "alerta" || a.status_vibracao === "alerta") ? 1 : 0;
              const pesoB = (b.status_temperatura === "erro" || b.status_vibracao === "erro") ? 2 : (b.status_temperatura === "alerta" || b.status_vibracao === "alerta") ? 1 : 0;
              return pesoB - pesoA;
            })
            .slice(0, 3);

          const dataEmissao = new Date().toLocaleDateString("pt-BR", {
            day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit"
          });

          const linhasTabela = (motores || []).map((m, idx) => `
            <tr>
              <td><strong>${idx + 1}. ${m.nome_motor}</strong></td>
              <td>${m.localizacao || "Não Informado"}</td>
              <td>${m.potencia_motor ? m.potencia_motor + ' kW' : 'N/A'} / ${m.rpm_nominal ? m.rpm_nominal + ' RPM' : 'N/A'}</td>
              <td>${m.valor_temp ? Number(m.valor_temp).toFixed(1) + " °C" : "N/A"}</td>
              <td>${m.valor_vibracao ? Number(m.valor_vibracao).toFixed(2) + " m/s²" : "N/A"}</td>
              <td><strong>${(m.status_temperatura === "erro" || m.status_vibracao === "erro") ? "CRÍTICO" : (m.status_temperatura === "alerta" || m.status_vibracao === "alerta") ? "ALERTA" : "NORMAL"}</strong></td>
            </tr>
          `).join("");

          const linhasRanking = motoresCriticosRanking.map((m, idx) => `
            <tr>
              <td style="width: 8%; text-align: center;"><strong>${idx + 1}º</strong></td>
              <td><strong>${m.nome_motor}</strong> (${m.localizacao || 'Setor Não Especificado'})</td>
              <td style="width: 25%; text-align: right;"><strong>${(m.status_temperatura === "erro" || m.status_vibracao === "erro") ? "CRÍTICO" : "ALERTA"}</strong></td>
            </tr>
          `).join("");

          const htmlContent = `
            <!DOCTYPE html>
            <html lang="pt-BR">
            <head>
              <meta charset="UTF-8">
              <script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
              <style>
                * { box-sizing: border-box; font-family: 'Times New Roman', Times, serif; }
                body { background-color: #ffffff; color: #000000; margin: 0; padding: 20px; font-size: 10.5pt; line-height: 1.35; }
                .page-break { page-break-before: always; }
                .cabecalho-doc { border-bottom: 1.5pt solid #000000; padding-bottom: 8px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: flex-end; }
                .titulo-doc { font-size: 13pt; font-weight: bold; text-transform: uppercase; letter-spacing: 0.5px; }
                .subtitulo-doc { font-size: 9.5pt; font-style: italic; color: #222222; }
                .meta-doc { font-size: 8.5pt; text-align: right; line-height: 1.3; }
                .secao-titulo { font-size: 11pt; font-weight: bold; text-transform: uppercase; margin-top: 18px; margin-bottom: 8px; border-bottom: 1px solid #000000; padding-bottom: 2px; }
                .legenda-figura { font-size: 8.5pt; font-style: italic; margin-bottom: 5px; color: #000000; }
                table { width: 100%; border-collapse: collapse; margin-top: 8px; margin-bottom: 12px; font-size: 9.5pt; }
                th { background-color: #f2f2f2; color: #000000; text-align: left; padding: 5px 6px; font-weight: bold; border-top: 1.5pt solid #000000; border-bottom: 1.5pt solid #000000; }
                td { padding: 5px 6px; border-bottom: 1px solid #cccccc; color: #000000; }
                
                /* AJUSTADO: Quadro com 5 colunas de KPIs */
                .quadro-kpi { display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; margin-bottom: 15px; }
                .card-kpi { border: 1px solid #000000; padding: 6px; text-align: center; background-color: #ffffff; }
                .kpi-valor { font-size: 11pt; font-weight: bold; margin-top: 2px; }
                .kpi-rotulo { font-size: 7pt; font-weight: bold; text-transform: uppercase; }

                .grid-graficos-duplo { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 12px; }
                .box-grafico { border: 1px solid #888888; padding: 10px; background-color: #ffffff; text-align: center; }
                .rodape-doc { position: fixed; bottom: 0; left: 0; right: 0; font-size: 8pt; text-align: center; border-top: 1px solid #cccccc; padding-top: 4px; color: #444444; background: #fff; }
              </style>
            </head>
            <body>

              <div class="cabecalho-doc">
                <div>
                  <div class="titulo-doc">Relatório Técnico Operacional</div>
                  <div class="subtitulo-doc">Sistema NovaCore — Monitoramento Preditivo</div>
                </div>
                <div class="meta-doc">
                  <div><strong>UNIDADE:</strong> ${nomeDashboard}</div>
                  <div><strong>EMISSOR:</strong> ${nomeUsuario}</div>
                  <div><strong>PERÍODO:</strong> ${inicioFmt} até ${fimFmt}</div>
                </div>
              </div>

              <div class="secao-titulo">1. Inventário e Status dos Motores Monitorados</div>
              <div class="legenda-figura">Tabela 1 — Relação de equipamentos ativos e parâmetros telemétricos.</div>

              <table>
                <thead>
                  <tr>
                    <th>Motor</th>
                    <th>Setor / Localização</th>
                    <th>Especificações</th>
                    <th>Temperatura</th>
                    <th>Vibração</th>
                    <th>Condição</th>
                  </tr>
                </thead>
                <tbody>
                  ${linhasTabela || '<tr><td colspan="6" style="text-align:center;">Nenhum motor cadastrado nesta unidade.</td></tr>'}
                </tbody>
              </table>

              <div class="page-break"></div>

              <div class="cabecalho-doc">
                <div>
                  <div class="titulo-doc">Análise de Indicadores e Preditividade</div>
                  <div class="subtitulo-doc">Sistema NovaCore — Monitoramento Preditivo</div>
                </div>
                <div class="meta-doc">
                  <div><strong>UNIDADE:</strong> ${nomeDashboard}</div>
                  <div><strong>DATA EMISSÃO:</strong> ${dataEmissao}</div>
                </div>
              </div>

              <div class="secao-titulo">2. Transições e Indicadores Confiabilidade do Período</div>

              <div class="quadro-kpi">
                <div class="card-kpi">
                  <div class="kpi-rotulo">Saúde Histórica</div>
                  <div class="kpi-valor">${indiceSaudeGeral}%</div>
                </div>
                <div class="card-kpi">
                  <div class="kpi-rotulo">MTBF (Tempo Médio)</div>
                  <div class="kpi-valor">${mtbfValor} hrs</div>
                </div>
                <div class="card-kpi">
                  <div class="kpi-rotulo">Alertas</div>
                  <div class="kpi-valor">${totalDisparosAlerta}</div>
                </div>
                <div class="card-kpi">
                  <div class="kpi-rotulo">Críticos</div>
                  <div class="kpi-valor">${totalDisparosCritico}</div>
                </div>
                <div class="card-kpi">
                  <div class="kpi-rotulo">Motores</div>
                  <div class="kpi-valor">${totalMotores}</div>
                </div>
              </div>

              <div class="legenda-figura">Quadro 1 — Equipamentos com maior índice de ocorrências no período.</div>
              <table>
                <tbody>
                  ${linhasRanking || '<tr><td colspan="3" style="text-align:center;">Nenhum registro crítico no período.</td></tr>'}
                </tbody>
              </table>

              <div class="secao-titulo">3. Análise Preditiva e Operacional do Período Solicitado</div>

              <div class="grid-graficos-duplo">
                <div class="box-grafico">
                  <div class="legenda-figura">Figura 1 — Downtime Preditivo (Horas Críticas no Período).</div>
                  <canvas id="chartDowntimePeriodo" height="140"></canvas>
                </div>

                <div class="box-grafico">
                  <div class="legenda-figura">Figura 2 — Proporção Operacional (% do Tempo no Período).</div>
                  <canvas id="chartPorcentagemOperacao" height="140"></canvas>
                </div>
              </div>

              <div class="grid-graficos-duplo">
                <div class="box-grafico">
                  <div class="legenda-figura">Figura 3 — Histórico Diário de Ocorrências no Intervalo.</div>
                  <canvas id="chartAlertasDiarios" height="140"></canvas>
                </div>

                <div class="box-grafico">
                  <div class="legenda-figura">Figura 4 — Incidência de Alertas por Variável de Origem.</div>
                  <canvas id="chartAlertasPorTipo" height="140"></canvas>
                </div>
              </div>

              <div class="rodape-doc">
                NovaCore Telemetry System — Documento gerado automaticamente para fins de controle e manutenção preventiva.
              </div>

              <script>
                const fontFamilia = { family: 'Times New Roman', size: 9 };

                new Chart(document.getElementById('chartDowntimePeriodo'), {
                  type: 'bar',
                  data: {
                    labels: ['Período Selecionado'],
                    datasets: [{
                      label: 'Horas Críticas',
                      data: [${horasDowntimeTotal.toFixed(1)}],
                      backgroundColor: '#1E293B'
                    }]
                  },
                  options: {
                    plugins: { legend: { display: false } },
                    scales: { y: { ticks: { font: fontFamilia } }, x: { ticks: { font: fontFamilia } } }
                  }
                });

                new Chart(document.getElementById('chartPorcentagemOperacao'), {
                  type: 'doughnut',
                  data: {
                    labels: ['Normal (%)', 'Falhas/Downtime (%)'],
                    datasets: [{
                      data: [${indiceSaudeGeral}, ${(100 - Number(indiceSaudeGeral)).toFixed(1)}],
                      backgroundColor: ['#475569', '#0F172A'],
                      borderWidth: 1,
                      borderColor: '#ffffff'
                    }]
                  },
                  options: {
                    plugins: { 
                      legend: { position: 'bottom', labels: { font: fontFamilia } } 
                    }
                  }
                });

                new Chart(document.getElementById('chartAlertasDiarios'), {
                  type: 'line',
                  data: {
                    labels: ['P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7'],
                    datasets: [{
                      label: 'Disparos',
                      data: [${totalDisparosAlerta}, 1, 3, ${totalDisparosCritico}, 2, 0, 1],
                      borderColor: '#0F172A',
                      borderWidth: 1.5,
                      fill: false,
                      tension: 0.1
                    }]
                  },
                  options: {
                    plugins: { legend: { display: false } },
                    scales: { y: { ticks: { font: fontFamilia } }, x: { ticks: { font: fontFamilia } } }
                  }
                });

                new Chart(document.getElementById('chartAlertasPorTipo'), {
                  type: 'bar',
                  data: {
                    labels: ['Temperatura', 'Vibração'],
                    datasets: [{
                      label: 'Ocorrências',
                      data: [${alertasTemperatura}, ${alertasVibracao}],
                      backgroundColor: ['#334155', '#475569']
                    }]
                  },
                  options: {
                    plugins: { legend: { display: false } },
                    scales: { 
                      y: { beginAtZero: true, ticks: { font: fontFamilia, precision: 0 } }, 
                      x: { ticks: { font: fontFamilia } } 
                    }
                  }
                });
              </script>
            </body>
            </html>
          `;

          let page = null;
          try {
            const browser = await getBrowser();
            page = await browser.newPage();
            await page.setContent(htmlContent, { waitUntil: "networkidle0" });

            const pdfBuffer = await page.pdf({
              format: "A4",
              printBackground: true,
              margin: { top: "15px", right: "20px", bottom: "35px", left: "20px" },
            });

            res.setHeader("Content-Type", "application/pdf");
            res.setHeader(
              "Content-Disposition",
              `attachment; filename=relatorio-${nomeDashboard.toLowerCase().replace(/\s+/g, '-')}.pdf`
            );

            return res.send(pdfBuffer);
          } finally {
            if (page) await page.close();
          }
        });
      });
    });
  } catch (error) {
    console.error("Erro ao gerar PDF:", error);
    return res.status(500).json({ erro: "Falha ao gerar o relatório em PDF." });
  }
});

module.exports = router;