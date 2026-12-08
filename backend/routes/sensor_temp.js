const express = require("express");
const router = express.Router();
const supabase = require("../db");

// ==========================================
// CLASSE DO FILTRO DE KALMAN
// ==========================================
class KalmanFilter {
  constructor(Q = 0.01, R = 3) {
    this.Q = Q;
    this.R = R;
    this.x_est = 0.0;
    this.P = 1.0;
    this.primeiraLeitura = true;
  }

  filtrar(valorNaoFiltrado) {
    if (isNaN(valorNaoFiltrado)) return this.x_est;
    if (this.primeiraLeitura) {
      this.x_est = valorNaoFiltrado;
      this.primeiraLeitura = false;
      return this.x_est;
    }
    let z = valorNaoFiltrado;
    let x_pred = this.x_est;
    let P_pred = this.P + this.Q;
    let K = P_pred / (P_pred + this.R);
    this.x_est = x_pred + K * (z - x_pred);
    this.P = (1 - K) * P_pred;
    return this.x_est;
  }
}

const kalmanEnrolamento = new KalmanFilter(0.01, 3);
const raizDeTres = Math.sqrt(3);

// Estado individual por motor para temperatura
const estadosTempMotores = new Map();

function obterEstadoTempMotor(idMotor) {
  if (!estadosTempMotores.has(idMotor)) {
    estadosTempMotores.set(idMotor, {
      kalmanCarcaca: new KalmanFilter(0.01, 3),
      ultimoSalvamento: 0,
      ultimoEstadoSalvo: "ok",
    });
  }
  return estadosTempMotores.get(idMotor);
}

function getLimitesPorClasse(classeIsolamento, tipoTemperatura = "carcaca") {
  let limites = { alerta: 0, critico: 0 };

  switch (classeIsolamento) {
    case "B":
      limites.alerta = 96;
      limites.critico = 104;
      break;
    case "H":
      limites.alerta = 124;
      limites.critico = 144;
      break;
    case "F":
    default:
      limites.alerta = 108;
      limites.critico = 124;
      break;
  }

  if (tipoTemperatura === "enrolamento") {
    limites.alerta = Math.round(limites.alerta * 1.1);
    limites.critico = Math.round(limites.critico * 1.1);
  }

  return limites;
}

async function getClasseIsolamentoMotor(idMotor) {
  const { data } = await supabase
    .from("tb_motores")
    .select("classe_isolamento")
    .eq("id_motor", idMotor)
    .single();

  if (data && data.classe_isolamento) {
    return data.classe_isolamento;
  }
  return "F";
}

async function atualizarStatusTemp(idMotor, estado, temperatura) {
  const estadoBanco = estado === "critico" ? "erro" : estado;
  const agoraISO = new Date().toISOString();

  const { data: existe } = await supabase
    .from("tb_status_temp")
    .select("id_status")
    .eq("fk_motor", idMotor);

  if (existe && existe.length > 0) {
    await supabase
      .from("tb_status_temp")
      .update({
        estado: estadoBanco,
        valor_temp: temperatura,
        ultima_atualizacao: agoraISO,
      })
      .eq("fk_motor", idMotor);
  } else {
    await supabase.from("tb_status_temp").insert([
      {
        fk_motor: idMotor,
        estado: estadoBanco,
        valor_temp: temperatura,
        ultima_atualizacao: agoraISO,
      },
    ]);
  }
}

async function verificarEmitirAlerta(idMotor, temperatura, classeIsolamento, tipoTemperatura, st) {
  const limites = getLimitesPorClasse(classeIsolamento, tipoTemperatura);

  let estadoAtual = "ok";
  if (temperatura >= limites.alerta && temperatura < limites.critico) {
    estadoAtual = "alerta";
  } else if (temperatura >= limites.critico) {
    estadoAtual = "critico";
  }

  await atualizarStatusTemp(idMotor, estadoAtual, temperatura);

  if (estadoAtual !== st.ultimoEstadoSalvo) {
    if (estadoAtual !== "ok") {
      await supabase.from("tb_alertas").insert([
        {
          fk_motor: idMotor,
          tipo_alerta: "TEMPERATURA",
          valor_detectado: temperatura,
          horario: new Date().toISOString(),
          nivel_alerta: estadoAtual.toUpperCase(),
        },
      ]);
    }
    st.ultimoEstadoSalvo = estadoAtual;
  }

  return { estado: estadoAtual, limites };
}

function estimarTempEnrolamento(tempCarcaca, voltagem, corrente, fatorPotencia, rendimento, l, A, k, rIntCarcaca, rExtEstator, L_motor) {
  const kArConstante = 0.3265;
  const q = voltagem * corrente * raizDeTres * fatorPotencia;
  const qPerdasEstator = q * (1 - rendimento) * 0.65;
  const Rth_carcaca = l / (k * A);
  const numeradorAr = Math.log(rIntCarcaca / rExtEstator);
  const denominadorAr = 2 * Math.PI * kArConstante * L_motor;
  const Rth_ar = numeradorAr / denominadorAr;

  return tempCarcaca + qPerdasEstator * (Rth_carcaca + Rth_ar);
}

// ROTA 1: RECEBER DADOS DO SENSOR
router.get("/dados", async (req, res) => {
  try {
    const temperaturaRaw = parseFloat(req.query.Tc);
    const idMotor = parseInt(req.query.motor) || 1;
    const unidade = req.query.unidade || "C";

    if (isNaN(temperaturaRaw)) {
      return res.status(400).json({ erro: "Temperatura inválida" });
    }

    const st = obterEstadoTempMotor(idMotor);
    const temperaturaCarcacaFiltrada = st.kalmanCarcaca.filtrar(temperaturaRaw);
    const agora = Date.now();

    const classeIsolamento = await getClasseIsolamentoMotor(idMotor);
    const resultadoAlerta = await verificarEmitirAlerta(
      idMotor,
      temperaturaCarcacaFiltrada,
      classeIsolamento,
      "carcaca",
      st
    );

    if (agora - st.ultimoSalvamento > 5000) {
      st.ultimoSalvamento = agora;
      await supabase.from("tb_dados").insert([
        {
          fk_motor: idMotor,
          tipo_sensor: "temperatura",
          valor: temperaturaCarcacaFiltrada,
          unidade: unidade,
          horario: new Date().toISOString(),
        },
      ]);
    }

    res.json({
      status: "sucesso",
      motor: idMotor,
      valor_salvo: temperaturaCarcacaFiltrada,
      estado_motor: resultadoAlerta.estado,
      limite_alerta: resultadoAlerta.limites.alerta,
      limite_critico: resultadoAlerta.limites.critico,
    });
  } catch (erro) {
    console.error(erro);
    res.status(500).json({ erro: "Erro interno" });
  }
});

// ROTA 2: ENVIAR HISTÓRICO DE TEMPERATURA POR DASHBOARD (TODOS OS MOTORES)
router.get("/ultimos_temp", async (req, res) => {
  try {
    const { dashboard_id, filtro } = req.query;
    const tipo = req.query.tipo || "carcaca";

    let queryMotores = supabase.from("tb_motores").select("*");
    if (dashboard_id) {
      queryMotores = queryMotores.eq("fk_dashboard", Number(dashboard_id));
    } else if (req.query.motor) {
      queryMotores = queryMotores.eq("id_motor", Number(req.query.motor));
    }

    const { data: motores, error: errMotores } = await queryMotores;
    if (errMotores) throw errMotores;
    if (!motores || motores.length === 0) return res.json([]);

    const idsMotores = motores.map((m) => m.id_motor);
    const mapaMotores = new Map(motores.map((m) => [m.id_motor, m]));

    const { data: rows, error } = await supabase
      .from("tb_dados")
      .select("fk_motor, horario, valor")
      .in("fk_motor", idsMotores)
      .eq("tipo_sensor", "temperatura")
      .order("horario", { ascending: false })
      .limit(60);

    if (error) throw error;

    const dados = (rows || []).reverse().map((item) => {
      const motorInfo = mapaMotores.get(item.fk_motor) || {};
      const dt = new Date(item.horario);
      const pontoEscala =
        filtro === "Dia" || filtro === "Semana"
          ? `${String(dt.getDate()).padStart(2, "0")}/${String(dt.getMonth() + 1).padStart(2, "0")}`
          : `${String(dt.getHours()).padStart(2, "0")}:${String(dt.getMinutes()).padStart(2, "0")}`;

      let valorFinal = Number(item.valor);

      if (tipo === "enrolamento") {
        const tensao = parseFloat(motorInfo.voltagem_nominal) || 380;
        const corrente = parseFloat(motorInfo.corrente_nominal) || 4.5;
        const fp = parseFloat(motorInfo.fator_potencia) || 0.88;
        const rend = parseFloat(motorInfo.rendimento) || 0.865;
        const espessura = parseFloat(motorInfo.espessura_carcaca) || 0.006;
        const area = parseFloat(motorInfo.area_conducao) || 1.70816;
        const cond_metal = parseFloat(motorInfo.condutividade_metal) || 44;
        const r_int = parseFloat(motorInfo.raio_interno_carcaca) || 0.07;
        const r_ext = parseFloat(motorInfo.raio_externo_estator) || 0.0698;
        const comp_estator = parseFloat(motorInfo.comprimento_estator) || 0.14;

        const tempEstimada = estimarTempEnrolamento(
          valorFinal,
          tensao,
          corrente,
          fp,
          rend,
          espessura,
          area,
          cond_metal,
          r_int,
          r_ext,
          comp_estator
        );
        const tempFiltrada = kalmanEnrolamento.filtrar(tempEstimada);
        valorFinal = isNaN(tempFiltrada) ? valorFinal + 5 : tempFiltrada;
      }

      return {
        id_motor: item.fk_motor,
        nome_motor: motorInfo.nome_motor || `Motor ${item.fk_motor}`,
        cor_grafico: motorInfo.cor_grafico || "#6C5DD1",
        ponto_escala: pontoEscala,
        valor: valorFinal,
      };
    });

    res.json(dados);
  } catch (erro) {
    console.error("Erro em /sensor_temp/ultimos_temp:", erro);
    res.status(500).json({ erro: "Erro interno" });
  }
});

// ROTA 3: BUSCAR STATUS ATUAL DO MOTOR
router.get("/status_motor", async (req, res) => {
  try {
    const idMotor = parseInt(req.query.motor) || 1;

    const { data: status } = await supabase
      .from("tb_status_temp")
      .select("estado, valor_temp, ultima_atualizacao")
      .eq("fk_motor", idMotor);

    if (status && status.length > 0) {
      res.json({
        motor: idMotor,
        estado: status[0].estado,
        temperatura: status[0].valor_temp,
        ultima_atualizacao: status[0].ultima_atualizacao,
      });
    } else {
      res.json({
        motor: idMotor,
        estado: "ok",
        temperatura: null,
        ultima_atualizacao: null,
      });
    }
  } catch (erro) {
    console.error("Erro ao buscar status:", erro);
    res.status(500).json({ erro: "Erro interno" });
  }
});

module.exports = router;