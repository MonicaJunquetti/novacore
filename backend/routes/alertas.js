const express = require("express");
const router = express.Router();
const supabase = require("../db");

router.get("/", async (req, res) => {
  const { data: alertas, error } = await supabase
    .from("tb_alertas")
    .select(`
      *,
      tb_motores (
        nome_motor
      )
    `)
    .order("horario", { ascending: false })
    .limit(20);

  if (error) {
    console.log(error);
    return res.status(500).json({ erro: "Erro ao buscar alertas" });
  }

  const resultadoFormatado = alertas.map((a) => {
    const { tb_motores, ...dadosAlerta } = a;
    return {
      ...dadosAlerta,
      nome_motor: tb_motores?.nome_motor || null,
    };
  });

  res.json(resultadoFormatado);
});

module.exports = router;