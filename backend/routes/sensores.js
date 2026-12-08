const express = require("express");
const router = express.Router();
const supabase = require("../db");

const TAM_BUFFER = 80;
const ALPHA = 0.98;
const NUM_AMOSTRAS_CALIB = 100;
const Q = 0.05;
const R = 0.5;

// Armazena o estado isolado de cada motor (por idMotor)
const estadosMotores = new Map();

function obterEstadoMotor(idMotor) {
  if (!estadosMotores.has(idMotor)) {
    estadosMotores.set(idMotor, {
      bufferX: [],
      bufferY: [],
      bufferZ: [],
      offsetX: 0,
      offsetY: 0,
      offsetZ: 0,
      calibrado: false,
      amostrasCalibracao: [],
      ultimoFiltroX: 0,
      ultimoFiltroY: 0,
      ultimoFiltroZ: 0,
      ultimoRawX: 0,
      ultimoRawY: 0,
      ultimoRawZ: 0,
      estadoAtual: "ok",
      ultimoSalvamento: 0,
      ultimoEstadoSalvo: "ok",
      x_estX: 0,
      x_estY: 0,
      x_estZ: 0,
      PX: 1,
      PY: 1,
      PZ: 1,
    });
  }
  return estadosMotores.get(idMotor);
}

function filtroKalman(valor, eixo, st) {
  let x_est, P;

  if (eixo === "x") { x_est = st.x_estX; P = st.PX; }
  if (eixo === "y") { x_est = st.x_estY; P = st.PY; }
  if (eixo === "z") { x_est = st.x_estZ; P = st.PZ; }

  const x_pred = x_est;
  const P_pred = P + Q;
  const K = P_pred / (P_pred + R);

  x_est = x_pred + K * (valor - x_pred);
  P = (1 - K) * P_pred;

  if (eixo === "x") { st.x_estX = x_est; st.PX = P; }
  if (eixo === "y") { st.x_estY = x_est; st.PY = P; }
  if (eixo === "z") { st.x_estZ = x_est; st.PZ = P; }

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
    const idMotor = parseInt(req.query.motor) || 1;
    let ax = parseFloat(req.query.ax);
    let ay = parseFloat(req.query.ay);
    let az = parseFloat(req.query.az);

    if (isNaN(ax) || isNaN(ay) || isNaN(az)) {
      return res.status(400).json({ erro: "Dados inválidos" });
    }

    const st = obterEstadoMotor(idMotor);

    if (!st.calibrado) {
      st.amostrasCalibracao.push({ ax, ay, az });

      if (st.amostrasCalibracao.length >= NUM_AMOSTRAS_CALIB) {
        st.offsetX = st.amostrasCalibracao.reduce((s, v) => s + v.ax, 0) / NUM_AMOSTRAS_CALIB;
        st.offsetY = st.amostrasCalibracao.reduce((s, v) => s + v.ay, 0) / NUM_AMOSTRAS_CALIB;
        st.offsetZ = st.amostrasCalibracao.reduce((s, v) => s + v.az, 0) / NUM_AMOSTRAS_CALIB;
        st.calibrado = true;
        console.log(`Calibração Motor ${idMotor} concluída: X:${st.offsetX}, Y:${st.offsetY}, Z:${st.offsetZ}`);
      }
      return res.json({ status: "calibrando", progresso: st.amostrasCalibracao.length / NUM_AMOSTRAS_CALIB });
    }

    ax -= st.offsetX;
    ay -= st.offsetY;
    az -= st.offsetZ;

    ax *= 9.81;
    ay *= 9.81;
    az *= 9.81;

    ax = filtroKalman(ax, "x", st);
    ay = filtroKalman(ay, "y", st);
    az = filtroKalman(az, "z", st);

    let filtroX = ALPHA * (st.ultimoFiltroX + ax - st.ultimoRawX);
    let filtroY = ALPHA * (st.ultimoFiltroY + ay - st.ultimoRawY);
    let filtroZ = ALPHA * (st.ultimoFiltroZ + az - st.ultimoRawZ);

    st.ultimoFiltroX = filtroX;
    st.ultimoFiltroY = filtroY;
    st.ultimoFiltroZ = filtroZ;

    st.ultimoRawX = ax;
    st.ultimoRawY = ay;
    st.ultimoRawZ = az;

    filtroX = Math.max(Math.min(filtroX, 8), -8);
    filtroY = Math.max(Math.min(filtroY, 8), -8);
    filtroZ = Math.max(Math.min(filtroZ, 8), -8);

    st.bufferX.push(filtroX);
    st.bufferY.push(filtroY);
    st.bufferZ.push(filtroZ);

    if (st.bufferX.length > TAM_BUFFER) {
      st.bufferX.shift();
      st.bufferY.shift();
      st.bufferZ.shift();
    }

    const rmsX = calcularRMS(st.bufferX);
    const rmsY = calcularRMS(st.bufferY);
    const rmsZ = calcularRMS(st.bufferZ);

    const total = Math.sqrt(rmsX * rmsX + rmsY * rmsY + rmsZ * rmsZ);

    if (st.estadoAtual === "ok") {
      if (total >= 1.5 && total < 4) st.estadoAtual = "alerta";
      else if (total >= 4) st.estadoAtual = "erro";
    } else if (st.estadoAtual === "alerta") {
      if (total < 1.2) st.estadoAtual = "ok";
      else if (total >= 4) st.estadoAtual = "erro";
    } else if (st.estadoAtual === "erro") {
      if (total < 3.5) st.estadoAtual = "alerta";
    }

    if (st.estadoAtual === "ok") {
      st.ultimoEstadoSalvo = "ok";
    }

    const agora = Date.now();
    const agoraISO = new Date().toISOString();

    // SALVAR DADOS (a cada 5 segundos por motor)
    if (agora - st.ultimoSalvamento > 5000) {
      st.ultimoSalvamento = agora;

      await supabase.from("tb_dados").insert([
        {
          fk_motor: idMotor,
          tipo_sensor: "vibracao",
          valor: total,
          unidade: "m/s²",
          horario: agoraISO,
        },
      ]);
    }

    // ALERTAS
    if (st.estadoAtual !== "ok" && st.estadoAtual !== st.ultimoEstadoSalvo) {
      await supabase.from("tb_alertas").insert([
        {
          fk_motor: idMotor,
          tipo_alerta: "VIBRACAO",
          valor_detectado: total,
          horario: agoraISO,
          nivel_alerta: st.estadoAtual,
        },
      ]);
      st.ultimoEstadoSalvo = st.estadoAtual;
    }

    // ATUALIZA STATUS MOTOR
    const { data: statusExiste } = await supabase
      .from("tb_status_motor")
      .select("id_status")
      .eq("fk_motor", idMotor);

    if (statusExiste && statusExiste.length > 0) {
      await supabase
        .from("tb_status_motor")
        .update({
          estado: st.estadoAtual,
          valor_vibracao: total,
          ultima_atualizacao: agoraISO,
        })
        .eq("fk_motor", idMotor);
    } else {
      await supabase.from("tb_status_motor").insert([
        {
          fk_motor: idMotor,
          estado: st.estadoAtual,
          valor_vibracao: total,
          ultima_atualizacao: agoraISO,
        },
      ]);
    }

    res.json({
      motor: idMotor,
      aceleracaoX: rmsX,
      aceleracaoY: rmsY,
      aceleracaoZ: rmsZ,
      aceleracaoTotal: total,
      unidade: "m/s²",
      estado: st.estadoAtual,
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

    const { data: leituras, error: errDados } = await supabase
      .from("tb_dados")
      .select("fk_motor, horario, valor")
      .in("fk_motor", idsMotores)
      .eq("tipo_sensor", "vibracao")
      .order("horario", { ascending: false })
      .limit(60);

    if (errDados) throw errDados;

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