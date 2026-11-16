import { View, Text, StyleSheet, TouchableOpacity, SafeAreaView, Pressable, Alert, Keyboard } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Background from "../../components/Background2";
import Input from "../../components/Input";
import Button from "../../components/Button2";
import { useRouter } from "expo-router";
import { useState, useEffect, useRef, useCallback } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

const API_URL = process.env.EXPO_PUBLIC_API_URL;

export default function Login() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");

  // CONTROLE DO TECLADO
  const [campoAtivo, setCampoAtivo] = useState<"email" | "senha" | null>(null);
  const [alturaTeclado, setAlturaTeclado] = useState(0);

  // Referências individuais dos campos
  const emailRef = useRef<View>(null);
  const senhaRef = useRef<View>(null);

  // Deslocamento individual
  const [deslocamentoEmail, setDeslocamentoEmail] = useState(0);
  const [deslocamentoSenha, setDeslocamentoSenha] = useState(0);

  const campoAtivoRef = useRef<"email" | "senha" | null>(null);
  const topoTecladoRef = useRef(0);

  // Mede e ajusta somente o campo selecionado
  const ajustarCampo = useCallback(
    (campo: "email" | "senha", topoTeclado: number) => {
      const referencia =
        campo === "email" ? emailRef : senhaRef;

      referencia.current?.measureInWindow((x, y, width, height) => {
        const margemExtra = campo === "senha" ? 36 : 16;

        const deslocamento = Math.min(
          0,
          topoTeclado - margemExtra - (y + height)
        );

        if (campo === "email") {
          setDeslocamentoEmail(deslocamento);
        } else {
          setDeslocamentoSenha(deslocamento);
        }
      });
    },
    []
  );

  // Seleciona o campo que recebeu o foco
  const selecionarCampo = (campo: "email" | "senha") => {
    campoAtivoRef.current = campo;
    setCampoAtivo(campo);

    if (topoTecladoRef.current > 0) {
      ajustarCampo(campo, topoTecladoRef.current);
    }
  };

  useEffect(() => {
    const mostrar = Keyboard.addListener(
      "keyboardDidShow",
      (event) => {
        const topo = event.endCoordinates.screenY;

        topoTecladoRef.current = topo;
        setAlturaTeclado(event.endCoordinates.height);

        const campo = campoAtivoRef.current;

        if (campo) {
          ajustarCampo(campo, topo);
        }
      }
    );

    const esconder = Keyboard.addListener(
      "keyboardDidHide",
      () => {
        topoTecladoRef.current = 0;
        campoAtivoRef.current = null;

        setAlturaTeclado(0);
        setCampoAtivo(null);
        setDeslocamentoEmail(0);
        setDeslocamentoSenha(0);
      }
    );

    return () => {
      mostrar.remove();
      esconder.remove();
    };
  }, [ajustarCampo]);
  const handleLogin = async () => {
    console.log("Tentando login");
    try {
      const response = await fetch(
        `${API_URL}/usuarios/login`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            email,
            senha
          }),
        }
      );
      console.log("Status:", response.status);
      const data = await response.json();
      console.log("Resposta do servidor:", data);

      if (response.ok) {
        console.log("Login OK");
        // SALVA usuário logado
        await AsyncStorage.setItem(
          "usuario",
          JSON.stringify(data.usuario)
        );
        router.push("/dashboard");

      } else {
        console.log("Erro no login");
        Alert.alert("Erro", data.message);
      }

    } catch (error) {
      console.log("Erro de conexão:", error);
    }

  };

  return (
    <Background>
      <SafeAreaView style={styles.safeArea}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()} // volta para a página anterior
        >
          <Ionicons name="arrow-back" size={28} color="#fff" />
        </TouchableOpacity>
      </SafeAreaView>
      <View style={styles.container}>
        <Text style={styles.title}>Faça login na {"\n"}sua conta</Text>

        {/* Campos de texto */}
        <View
          ref={emailRef}
          style={{
            width: "100%",
            alignItems: "center",
            transform: [{ translateY: deslocamentoEmail }],
          }}
        >
          <Input
            placeholder="Email"
            value={email}
            onChangeText={setEmail}
            onFocus={() => selecionarCampo("email")}
          />
        </View>

        {/* Campo de Senha */}
        <View
          ref={senhaRef}
          style={{
            width: "100%",
            alignItems: "center",
            transform: [{ translateY: deslocamentoSenha }],
          }}
        >
          <Input
            placeholder="Senha"
            secure
            value={senha}
            onChangeText={setSenha}
            onFocus={() => selecionarCampo("senha")}
          />
        </View>

        <Button title="Login" onPress={handleLogin} />

        <Pressable onPress={() => router.push("/cadastro")}>
          {({ hovered }) => (
            <Text style={styles.link}>
              Não tem uma conta?{" "}
              <Text style={[styles.linkHighlight, hovered && styles.linkHover]}>
                Cadastre-se
              </Text>
            </Text>
          )}
        </Pressable>
      </View>
    </Background>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 1,
  },
  backButton: {
    position: "absolute",
    top: 50, // ajuste conforme necessário
    left: 20,
    zIndex: 1, // garante que fique acima do conteúdo
  },
  container: {
    alignItems: "center",

  paddingHorizontal: 24,
  },
  title: {
    color: "#fff",
    fontSize: 36,
    marginBottom: 100,
    
    fontWeight: "bold",
    marginLeft: -40,
  },
  link: {
    color: "#aaa",
    marginTop: 10,
  },
  linkHover: {
  color: "#fff",
  textDecorationLine: "underline",
  },
  linkHighlight: {
  color: "#fff",
  fontWeight: "bold",
},
});