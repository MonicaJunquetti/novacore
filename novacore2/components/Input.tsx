
import { useState } from "react";
import {
  TextInput,
  StyleSheet,
  View,
  TouchableOpacity,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";

type InputProps = {
  placeholder: string;
  secure?: boolean;
  value: string;
  onChangeText: (text: string) => void;
  onFocus?: () => void;
  onBlur?: () => void;
};

export default function Input({
  placeholder,
  secure,
  value,
  onChangeText,
  onFocus,
  onBlur,
}: InputProps) {
  const [mostrarSenha, setMostrarSenha] = useState(false);

  return (
    <View style={styles.inputContainer}>
      <TextInput
        placeholder={placeholder}
        placeholderTextColor="#aaa"
        value={value}
        onChangeText={onChangeText}
        secureTextEntry={secure ? !mostrarSenha : false}
        onFocus={onFocus}
        onBlur={onBlur}
        style={styles.input}
      />

      {secure && (
        <TouchableOpacity
          style={styles.eyeButton}
          onPress={() => setMostrarSenha(!mostrarSenha)}
          activeOpacity={0.7}
        >
          <Ionicons
            name={mostrarSenha ? "eye-off-outline" : "eye-outline"}
            size={22}
            color="#aaa"
          />
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  inputContainer: {
    width: "90%",
    height: 50,
    backgroundColor: "#1A1D26",
    borderWidth: 1,
    borderColor: "#505050",
    borderRadius: 10,
    marginBottom: 22,
    flexDirection: "row",
    alignItems: "center",
  },

  input: {
    flex: 1,
    height: "100%",
    paddingHorizontal: 16,
    color: "#fff",
  },

  eyeButton: {
    height: "100%",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 14,
  },
});
