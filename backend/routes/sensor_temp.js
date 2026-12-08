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

module.exports = router;