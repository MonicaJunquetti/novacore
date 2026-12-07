import { View, Text, StyleSheet, TouchableOpacity, SafeAreaView, Pressable, Alert, Keyboard, } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Background from "../../components/Background2"; // use o mesmo background do login
import Input from "../../components/Input";
import Button from "../../components/Button2";
import { useRouter } from "expo-router";
import React, { useState, useEffect, useRef, useCallback } from "react";

const API_URL = process.env.EXPO_PUBLIC_API_URL;

export default function Cadastro() {
  const router = useRouter();
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");

  // CONTROLE DO TECLADO SOMENTE PARA SENHA
  const senhaRef = useRef<View>(null);
  const [deslocamentoSenha, setDeslocamentoSenha] = useState(0);
  const topoTecladoRef = useRef(0);

  const senhaAtivaRef = useRef(false);

  const ajustarCampo = useCallback((topoTeclado: number) => {
    senhaRef.current?.measureInWindow((x, y, width, height) => {
      const margemExtra = 22;

      const deslocamento = Math.min(
        0,
        topoTeclado - margemExtra - (y + height)
      );

      setDeslocamentoSenha(deslocamento);
    });
  }, []);

  const selecionarCampo = () => {
    senhaAtivaRef.current = true;

    if (topoTecladoRef.current > 0) {
      ajustarCampo(topoTecladoRef.current);
    }
  };

  useEffect(() => {
    const mostrar = Keyboard.addListener("keyboardDidShow", (event) => {
      const topo = event.endCoordinates.screenY;
      topoTecladoRef.current = topo;

      // Só desloca a senha se ela estiver selecionada
      if (senhaAtivaRef.current) {
        ajustarCampo(topo);
      }
    });

    const esconder = Keyboard.addListener("keyboardDidHide", () => {
      topoTecladoRef.current = 0;
      senhaAtivaRef.current = false;
      setDeslocamentoSenha(0);
    });

    return () => {
      mostrar.remove();
      esconder.remove();
    };
  }, [ajustarCampo]);

  const handleCadastro = async () => {
    try {
      console.log("API_URL:", API_URL);

      const response = await fetch(`${API_URL}/usuarios/cadastro`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ nome, email, senha }),
      });

      const texto = await response.text();

      console.log("Status da resposta:", response.status);
      console.log("Resposta do servidor:", texto);

      const data = texto ? JSON.parse(texto) : {};

      if (response.ok) {
        Alert.alert("Sucesso", data.message);
        router.push("/login");
      } else {
        Alert.alert("Erro", data.message || "Erro ao cadastrar");
      }
    } catch (error) {
      console.log("Erro detalhado:", error);

      Alert.alert(
        "Erro",
        error instanceof Error ? error.message : "Erro desconhecido"
      );
    }
  };


  return (
    <Background>
      <SafeAreaView style={styles.safeArea}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
        >
          <Ionicons name="arrow-back" size={28} color="#fff" />
        </TouchableOpacity>
      </SafeAreaView>

      <View style={styles.container}>
        <Text style={styles.title}>Crie sua conta</Text>

        <Input placeholder="Nome" value={nome} onChangeText={setNome} />
        <Input placeholder="Email" value={email} onChangeText={setEmail} />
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
            onFocus={selecionarCampo}
            onBlur={() => {
              senhaAtivaRef.current = false;
              setDeslocamentoSenha(0);
            }}
          />
        </View>

        <Button title="Criar conta" onPress={handleCadastro} />

        <Pressable onPress={() => router.push("/login")}>
          {({ hovered }) => (
            <Text style={styles.link}>
              Já tem uma conta?{" "}
              <Text style={[styles.linkHighlight, hovered && styles.linkHover]}>
                Faça login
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
    top: 50,
    left: 20,
    zIndex: 1,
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