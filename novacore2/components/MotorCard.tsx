import { View, Text, StyleSheet, TouchableOpacity } from "react-native";
import StatusIcon from "./StatusIcon";

type StatusMotor = "ok" | "alerta" | "erro";

type Props = {
  id: number | string;
  nome: string;
  localizacao: string;
  polos: number;
  rpm: number;
  kw: number;
  // Novo: o card recebe os dois status e decide o pior
  statusVibracao?: string;
  statusTemperatura?: string;
  // Opcional: se você ainda passar um status único, ele continua funcionando
  status?: StatusMotor;
  onEditar: () => void;
  onVisualizarCondicoes: () => void;
};

// Pega o pior estado entre vibração e temperatura
function piorStatus(vib?: string, temp?: string): StatusMotor {
  if (vib === "erro" || temp === "erro") return "erro";
  if (vib === "alerta" || temp === "alerta") return "alerta";
  return "ok";
}

export default function MotorCard({
  id,
  nome,
  localizacao,
  polos,
  rpm,
  kw,
  statusVibracao,
  statusTemperatura,
  status: statusProp,
  onEditar,
  onVisualizarCondicoes,
}: Props) {
  // Se vierem os dois status, combina. Senão, usa o status único (ou "ok").
  const status: StatusMotor =
    statusVibracao !== undefined || statusTemperatura !== undefined
      ? piorStatus(statusVibracao, statusTemperatura)
      : statusProp ?? "ok";

  // Só "erro" fica vermelho: valor inesperado não gera falso alarme
  const borderColor =
    status === "erro" ? "#ef4444" : status === "alerta" ? "#eab308" : "#505050";

  return (
    <View style={[styles.card, { borderColor }]}>

      {/* LINHA DE CIMA: ícone + nome/ID/localização */}
      <View style={styles.left}>
        <View style={{ marginTop: -60 }}>
          <StatusIcon status={status} />
        </View>

        <View style={styles.content}>
          <View style={styles.header}>
            <Text style={styles.nome}>{nome}</Text>
            <Text style={styles.id}>ID: {id}</Text>
          </View>
          <Text style={styles.local}>{localizacao}</Text>
        </View>
      </View>

      {/* POLOS, RPM, kW: agora na largura total do card */}
      <View style={styles.info}>
        <View style={styles.infoItem}>
          <Text style={styles.label}>POLOS</Text>
          <Text style={styles.valor}>{polos}</Text>
        </View>

        <View style={styles.infoItem}>
          <Text style={styles.label}>RPM</Text>
          <Text style={styles.valor}>{rpm}</Text>
        </View>

        <View style={styles.infoItem}>
          <Text style={styles.label}>kW</Text>
          <Text style={styles.valor}>{kw}</Text>
        </View>
      </View>

      <View style={styles.botoes}>
        <TouchableOpacity onPress={onEditar} style={styles.botao}>
          <Text style={styles.botaoText}>Editar</Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={onVisualizarCondicoes} style={styles.botao}>
          <Text style={styles.botaoText}>Visualizar condição</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    marginLeft: 16,
    flex: 1,
  },
  botoes: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 10,
  },
  card: {
    backgroundColor: "#020617",
    borderWidth: 1.5,
    borderRadius: 12,
    padding: 20,
    marginBottom: 14,
    flexDirection: "column",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  id: {
    color: "#94a3b8",
    fontSize: 12,
    fontWeight: "bold",
  },
  left: {
    flexDirection: "row",
    alignItems: "center",
  },
  nome: {
    color: "#fff",
    fontWeight: "bold",
  },
  local: {
    color: "#94a3b8",
    fontSize: 12,
  },
  info: {
    width: "100%",
    justifyContent: "space-evenly",
    flexDirection: "row",
    marginTop: 8,
    paddingRight: 20,
  },
  infoItem: {
    alignItems: "center",
  },
  infoText: {
    color: "#aaa",
    fontSize: 13,
  },
  label: {
    color: "#ffffff",
    fontSize: 11,
  },
  valor: {
    color: "#fff",
    textAlign: "center",
    fontWeight: "bold",
  },
  botao: {
    width: "50%",
    marginTop: 16,
    alignSelf: "center",
    borderWidth: 1,
    borderColor: "#505050",
    paddingVertical: 6,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: "center",
  },
  botaoText: {
    color: "#fff",
    fontWeight: "bold",
  },
});