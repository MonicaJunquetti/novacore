import { View, Text, StyleSheet, TouchableOpacity } from "react-native";
import StatusIcon from "./StatusIcon";

type Props = {
  id: number | string;
  nome: string;
  localizacao: string;
  polos: number;
  rpm: number;
  kw: number;
  status: "ok" | "alerta" | "erro";
  onEditar: () => void;
  onVisualizarCondicoes: () => void;
};

export default function MotorCard({
  id, 
  nome,
  localizacao,
  polos,
  rpm,
  kw,
  status,
  onEditar,
  onVisualizarCondicoes, 
}: Props) {
  const borderColor =
    status === "ok"
      ? "#505050"
      : status === "alerta"
      ? "#eab308"
      : "#ef4444";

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
  marginLeft: 16, // 👈 espaço entre ícone e texto
  flex: 1,
},
  botoes:{
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10
  },
  card:{
    backgroundColor:"#020617",
  borderWidth:1.5,
  borderRadius:12,
  padding:20,
  marginBottom:14,
  flexDirection:"column", // 👈 muda isso
    
  },

  header: {
    flexDirection: "row",
    justifyContent: "space-between", // nome à esquerda, ID à direita
    alignItems: "center",
  },
  id: {
    color: "#94a3b8",
    fontSize: 12,
    fontWeight: "bold",
  },

  left:{
    flexDirection:"row",
    alignItems:"center",
    
  },

  nome:{
    color:"#fff",
    fontWeight:"bold"
  },

  local:{
    color:"#94a3b8",
    fontSize:12
  },

info: {
  width: "100%",
  justifyContent: "space-evenly",
  flexDirection: "row", // 👈 lado a lado
  
  marginTop: 8,
  paddingRight: 20
},
infoItem: {
  alignItems: "center",
  
},
infoText: {
  color: "#aaa",
  fontSize: 13,
},

  label:{
    color:"#ffffff",
    fontSize:11,
  },

  valor:{
    color:"#fff",
    textAlign:"center",
    fontWeight:"bold",
  },

  botao:{
    width: "50%",
    marginTop: 16,
    alignSelf: "center",
    borderWidth:1,
    borderColor:"#505050",
    paddingVertical:6,
    paddingHorizontal:16,
    borderRadius:8,
    alignItems: "center",
  },

  botaoText:{
    color:"#fff",
    fontWeight: "bold",
  },
  

});