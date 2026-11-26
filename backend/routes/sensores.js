const express = require("express");
const router = express.Router();
const supabase = require("../db");

const TAM_BUFFER = 80;
const ALPHA = 0.98;

let bufferX = [];
let bufferY = [];
let bufferZ = [];

let offsetX = 0;
let offsetY = 0;
let offsetZ = 0;

let calibrado = false;
let amostrasCalibracao = [];
const NUM_AMOSTRAS_CALIB = 100;

let ultimoFiltroX = 0;
let ultimoFiltroY = 0;
let ultimoFiltroZ = 0;

let ultimoRawX = 0;
let ultimoRawY = 0;
let ultimoRawZ = 0;

let estadoAtual = "ok";
let ultimoSalvamento = 0;
let ultimoEstadoSalvo = "ok";

let Q = 0.05;
let R = 0.5;

let x_estX = 0, x_estY = 0, x_estZ = 0;
let PX = 1, PY = 1, PZ = 1;

function filtroKalman(valor, eixo) {
  let x_est, P;

  if (eixo === "x") { x_est = x_estX; P = PX; }
  if (eixo === "y") { x_est = x_estY; P = PY; }
  if (eixo === "z") { x_est = x_estZ; P = PZ; }

  let x_pred = x_est;
  let P_pred = P + Q;
  let K = P_pred / (P_pred + R);

  x_est = x_pred + K * (valor - x_pred);
  P = (1 - K) * P_pred;

  if (eixo === "x") { x_estX = x_est; PX = P; }
  if (eixo === "y") { x_estY = x_est; PY = P; }
  if (eixo === "z") { x_estZ = x_est; PZ = P; }

  return x_est;
}

function calcularRMS(buffer) {
  if (buffer.length === 0) return 0;
  const soma = buffer.reduce((acc, v) => acc + v * v, 0);
  return Math.sqrt(soma / buffer.length);
}

// RECEBER DADOS DO ESP32
router.get("/dados", async (req, res) => {
  try {
    let ax = parseFloat(req.query.ax);
    let ay = parseFloat(req.query.ay);
    let az = parseFloat(req.query.az);

    if (isNaN(ax) || isNaN(ay) || isNaN(az)) {
      return res.status(400).json({ erro: "Dados inválidos" });
    }

    if (!calibrado) {
      amostrasCalibracao.push({ ax, ay, az });

      if (amostrasCalibracao.length >= NUM_AMOSTRAS_CALIB) {
        offsetX = amostrasCalibracao.reduce((s, v) => s + v.ax, 0) / NUM_AMOSTRAS_CALIB;
        offsetY = amostrasCalibracao.reduce((s, v) => s + v.ay, 0) / NUM_AMOSTRAS_CALIB;
        offsetZ = amostrasCalibracao.reduce((s, v) => s + v.az, 0) / NUM_AMOSTRAS_CALIB;
        calibrado = true;
        console.log(`Calibração concluída: X:${offsetX}, Y:${offsetY}, Z:${offsetZ}`);
      }
      return res.json({ status: "calibrando", progresso: amostrasCalibracao.length / NUM_AMOSTRAS_CALIB });
    }

    ax -= offsetX;
    ay -= offsetY;
    az -= offsetZ;

    ax *= 9.81;
    ay *= 9.81;
    az *= 9.81;

    ax = filtroKalman(ax, "x");
    ay = filtroKalman(ay, "y");
    az = filtroKalman(az, "z");

    let filtroX = ALPHA * (ultimoFiltroX + ax - ultimoRawX);
    let filtroY = ALPHA * (ultimoFiltroY + ay - ultimoRawY);
    let filtroZ = ALPHA * (ultimoFiltroZ + az - ultimoRawZ);

    ultimoFiltroX = filtroX;
    ultimoFiltroY = filtroY;
    ultimoFiltroZ = filtroZ;

    ultimoRawX = ax;
    ultimoRawY = ay;
    ultimoRawZ = az;

    filtroX = Math.max(Math.min(filtroX, 8), -8);
    filtroY = Math.max(Math.min(filtroY, 8), -8);
    filtroZ = Math.max(Math.min(filtroZ, 8), -8);

    bufferX.push(filtroX);
    bufferY.push(filtroY);
    bufferZ.push(filtroZ);

    if (bufferX.length > TAM_BUFFER) {
      bufferX.shift();
      bufferY.shift();
      bufferZ.shift();
    }

    const rmsX = calcularRMS(bufferX);
    const rmsY = calcularRMS(bufferY);
    const rmsZ = calcularRMS(bufferZ);

    const total = Math.sqrt(rmsX * rmsX + rmsY * rmsY + rmsZ * rmsZ);

    if (estadoAtual === "ok") {
      if (total >= 1.5 && total < 4) estadoAtual = "alerta";
      else if (total >= 4) estadoAtual = "erro";
    } else if (estadoAtual === "alerta") {
      if (total < 1.2) estadoAtual = "ok";
      else if (total >= 4) estadoAtual = "erro";
    } else if (estadoAtual === "erro") {
      if (total < 3.5) estadoAtual = "alerta";
    }

    if (estadoAtual === "ok") {
      ultimoEstadoSalvo = "ok";
    }

    const agora = Date.now();
    const agoraISO = new Date().toISOString();

    // SALVAR DADOS (a cada 5 segundos)
    if (agora - ultimoSalvamento > 5000) {
      ultimoSalvamento = agora;

      await supabase.from("tb_dados").insert([
        {
          fk_motor: 1,
          tipo_sensor: "vibracao",
          valor: total,
          unidade: "m/s²",
          horario: agoraISO,
        },
      ]);
    }

    // ALERTAS
    if (estadoAtual !== "ok" && estadoAtual !== ultimoEstadoSalvo) {
      await supabase.from("tb_alertas").insert([
        {
          fk_motor: 1,
          tipo_alerta: "VIBRACAO",
          valor_detectado: total,
          horario: agoraISO,
          nivel_alerta: estadoAtual,
        },
      ]);
      ultimoEstadoSalvo = estadoAtual;
    }

    // ATUALIZA STATUS MOTOR (garante que insere caso ainda não exista linha para o motor 1)
    const { data: statusExiste } = await supabase
      .from("tb_status_motor")
      .select("id_status")
      .eq("fk_motor", 1);

    if (statusExiste && statusExiste.length > 0) {
      await supabase
        .from("tb_status_motor")
        .update({
          estado: estadoAtual,
          valor_vibracao: total,
          ultima_atualizacao: agoraISO,
        })
        .eq("fk_motor", 1);
    } else {
      await supabase.from("tb_status_motor").insert([
        {
          fk_motor: 1,
          estado: estadoAtual,
          valor_vibracao: total,
          ultima_atualizacao: agoraISO,
        },
      ]);
    }

    res.json({
      aceleracaoX: rmsX,
      aceleracaoY: rmsY,
      aceleracaoZ: rmsZ,
      aceleracaoTotal: total,
      unidade: "m/s²",
      estado: estadoAtual,
    });
  } catch (erro) {
    console.log(erro);
    res.status(500).json({ erro: "Erro no servidor" });
  }
});

// BUSCAR ÚLTIMOS DADOS
router.get("/ultimos", async (req, res) => {
  try {
    const { data: dados, error } = await supabase
      .from("tb_dados")
      .select("*")
      .eq("tipo_sensor", "vibracao")
      .order("horario", { ascending: false })
      .limit(20);

    if (error) throw error;
    res.json(dados);
  } catch (erro) {
    console.log(erro);
    res.status(500).json({ erro: "Erro ao buscar dados" });
  }
});

router.get("/ultimos-grafico", async (req, res) => {
  try {
    const { dashboard_id, filtro } = req.query;

    // 1. Busca todos os motores do dashboard ativo
    let queryMotores = supabase
      .from("tb_motores")
      .select("id_motor, nome_motor, cor_grafico");

    if (dashboard_id) {
      queryMotores = queryMotores.eq("fk_dashboard", Number(dashboard_id));
    }

    const { data: motores, error: errMotores } = await queryMotores;
    if (errMotores) throw errMotores;

    if (!motores || motores.length === 0) {
      return res.json([]);
    }

    const idsMotores = motores.map((m) => m.id_motor);
    const mapaMotores = new Map(motores.map((m) => [m.id_motor, m]));

    // 2. Busca apenas leituras de VIBRAÇÃO usando as colunas reais (horario, valor, tipo_sensor)
    const { data: leituras, error: errDados } = await supabase
      .from("tb_dados")
      .select("fk_motor, horario, valor")
      .in("fk_motor", idsMotores)
      .eq("tipo_sensor", "vibracao")
      .order("horario", { ascending: false })
      .limit(60);

    if (errDados) throw errDados;

    // 3. Formata no padrão que o agruparPorMotor do dashboard.tsx espera
    const resultado = (leituras || []).reverse().map((item) => {
      const motor = mapaMotores.get(item.fk_motor) || {};
      const dt = new Date(item.horario);
      const pontoEscala =
        filtro === "Dia" || filtro === "Semana"
          ? `${String(dt.getDate()).padStart(2, "0")}/${String(dt.getMonth() + 1).padStart(2, "0")}`
          : `${String(dt.getHours()).padStart(2, "0")}:${String(dt.getMinutes()).padStart(2, "0")}`;

      return {
        id_motor: item.fk_motor,
        nome_motor: motor.nome_motor || `Motor ${item.fk_motor}`,
        cor_grafico: motor.cor_grafico || "#6C5DD1",
        ponto_escala: pontoEscala,
        valor: Number(item.valor ?? 0),
      };
    });

    res.json(resultado);
  } catch (err) {
    console.error("Erro em /sensores/ultimos-grafico:", err);
    res.status(500).json({ erro: "Erro ao buscar dados de vibração" });
  }
});

module.exports = router;
