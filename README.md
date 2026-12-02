# NovaCore

<div align="center">

<img src="novacore2/assets/images/logo.png" alt="Logo NovaCore" width="120">

# NovaCore

*Sistema de Monitoramento de Vibração e Temperatura de Motores Elétricos*

</div>

O **NovaCore** é um sistema desenvolvido para realizar o monitoramento de motores elétricos por meio da coleta e análise de dados de **temperatura** e **vibração**.

O projeto utiliza sensores conectados a placas **ESP32**, responsáveis pela aquisição dos dados, que são enviados para uma API desenvolvida em Node.js. As informações são processadas pelo backend e armazenadas em um banco de dados hospedado no **Supabase**.

A aplicação mobile permite acompanhar as condições de funcionamento dos motores, visualizar as medições realizadas e consultar alertas. O sistema também conta com um chatbot integrado ao **n8n e ao Gemini**, possibilitando a consulta de informações do monitoramento por meio de interação conversacional.

O NovaCore tem como objetivo auxiliar na identificação de condições anormais de funcionamento dos motores elétricos, contribuindo para o acompanhamento de seu desempenho e para a prevenção de possíveis falhas.

---

## Sobre o projeto

O NovaCore foi desenvolvido como um projeto acadêmico com foco em **Internet das Coisas (IoT)**, automação e desenvolvimento de sistemas.

A solução integra:

- Monitoramento de temperatura;
- Monitoramento de vibração;
- Comunicação entre hardware e servidor;
- Armazenamento e gerenciamento de dados;
- Processamento das informações coletadas;
- Identificação dos estados de funcionamento dos motores;
- Registro e acompanhamento de alertas;
- Visualização dos dados em aplicativo mobile;
- Chatbot para consulta de informações do sistema;
- Hospedagem do backend em ambiente de nuvem.

---

## Funcionalidades

### Monitoramento de temperatura

O sistema realiza a leitura da temperatura dos motores utilizando o sensor **NTC 103**. Os valores coletados são enviados ao backend e analisados de acordo com os limites de temperatura definidos para identificar diferentes condições de funcionamento.

Os estados são classificados em:

- 🟢 **OK** — funcionamento dentro dos limites definidos;
- 🟡 **Alerta** — temperatura que exige atenção;
- 🔴 **Erro** — condição crítica identificada.

### Monitoramento de vibração

O projeto utiliza o sensor **MPU6050** para realizar a medição da vibração dos motores.

Os dados são processados pelo sistema para identificar possíveis condições anormais de funcionamento.

### Sistema de alertas

Quando uma condição de alerta ou erro é identificada, o sistema registra a ocorrência para que possa ser acompanhada pelo usuário por meio da aplicação mobile.

### Visualização dos dados

A aplicação mobile permite acompanhar as informações coletadas pelos sensores, consultar as condições dos motores e visualizar os dados de temperatura e vibração.

### Chatbot integrado

O NovaCore possui um chatbot integrado ao **n8n**, utilizando o modelo de inteligência artificial **Gemini** para interpretar perguntas e consultar informações disponibilizadas pelo backend.

O chatbot permite realizar consultas sobre os motores monitorados, suas condições de funcionamento e os alertas registrados, utilizando os dados disponíveis no sistema como contexto para as respostas.

### Hospedagem em nuvem

O backend do projeto está implantado em uma instância **Amazon EC2 (AWS)**, utilizando **Docker** para a execução da aplicação em um ambiente containerizado.

O banco de dados é hospedado no Supabase, permitindo o acesso remoto às informações armazenadas.

---

## Arquitetura

O NovaCore possui uma arquitetura integrada, composta por hardware, backend, banco de dados e aplicação mobile.

```text
┌────────────────────────────┐
│          Sensores          │
│    Temperatura / Vibração  │
│       NTC 103 / MPU6050    │
└──────────────┬─────────────┘
               │
               ▼
┌────────────────────────────┐
│           ESP32            │
│     Coleta dos dados       │
│     Envio das medições     │
└──────────────┬─────────────┘
               │ HTTP
               ▼
┌────────────────────────────┐
│        AWS - EC2           │
│                            │
│  ┌──────────────────────┐  │
│  │       Docker         │  │
│  │                      │  │
│  │  Backend Node.js     │  │
│  │  + Express           │  │
│  └──────────────────────┘  │
└──────────────┬─────────────┘
               │
               ▼
┌────────────────────────────┐
│          Supabase          │
│        PostgreSQL          │
│     Armazenamento dos      │
│          dados             │
└──────────────┬─────────────┘
               │
               ▼
┌────────────────────────────┐
│       Aplicação Mobile     │
│      React Native + Expo   │
└────────────────────────────┘

               │
               ▼
┌────────────────────────────┐
│          Chatbot           │
│       n8n + Gemini         │
│   Consultas automatizadas │
└────────────────────────────┘
```

---

## Tecnologias utilizadas

| Componente | Tecnologia |
|---|---|
| Aplicação Mobile | React Native + Expo |
| Linguagem do Frontend | JavaScript |
| Backend | Node.js + Express |
| Banco de dados | Supabase (PostgreSQL) |
| Hospedagem do Backend | Amazon AWS (EC2) |
| Containerização | Docker |
| Automação do Chatbot | n8n |
| Inteligência Artificial | Google Gemini |
| Sensor de temperatura | NTC 103 |
| Sensor de vibração | MPU6050 |
| Microcontrolador | ESP32 |
| Desenvolvimento | VS Code + Arduino IDE |
| Versionamento | Git + GitHub |

---

## Estrutura do projeto

O repositório está organizado principalmente em dois módulos:

```text
novacore/
│
├── backend/
│   ├── routes/
│   ├── ...
│   ├── Dockerfile
│   └── ...
│
├── novacore2/
│   ├── app/
│   ├── components/
│   ├── assets/
│   └── ...
│
├── DOCUMENTACAO_API_NOVACORE.md
├── README.md
└── .gitignore
```

O diretório `backend` contém a API responsável pelo processamento das requisições, comunicação com o banco de dados e integração com os serviços externos.

O diretório `novacore2` contém a aplicação mobile desenvolvida com React Native e Expo.

O arquivo `DOCUMENTACAO_API_NOVACORE.md` apresenta informações sobre as rotas e funcionalidades disponibilizadas pela API.

---

## Hardware

A solução utiliza placas ESP32 para realizar a aquisição e o envio dos dados coletados pelos sensores.

### MPU6050

O MPU6050 é utilizado para realizar o monitoramento da vibração dos motores.

A comunicação com o ESP32 é realizada por meio do protocolo **I²C**, utilizando os pinos de comunicação correspondentes.

### NTC 103

O sensor NTC 103 é utilizado para realizar a medição da temperatura dos motores.

O sensor apresenta variação de resistência de acordo com a temperatura, permitindo que o ESP32 obtenha a temperatura da carcaça do motor para posterior processamento e análise pelo sistema.

---

## Funcionamento do sistema

O funcionamento do NovaCore ocorre da seguinte forma:

1. Os sensores realizam a coleta dos dados de temperatura e vibração;
2. O ESP32 realiza a leitura e prepara as informações;
3. Os dados são enviados por requisições HTTP para a API;
4. O backend, hospedado na AWS, recebe e processa as informações;
5. Os dados são armazenados no banco de dados PostgreSQL, hospedado no Supabase;
6. O sistema analisa as condições de funcionamento dos motores;
7. Alertas são registrados quando necessário;
8. A aplicação mobile consulta a API e apresenta as informações ao usuário;
9. O chatbot integrado ao n8n permite realizar consultas sobre os dados disponíveis no sistema.

---

## Infraestrutura e implantação

A infraestrutura do NovaCore utiliza serviços de nuvem para disponibilizar os componentes da aplicação.

### Amazon AWS

O backend está hospedado em uma instância **Amazon EC2**, responsável por executar a API e disponibilizar seus endpoints para comunicação com os demais componentes do sistema.

### Docker

O Docker é utilizado para containerizar o backend, facilitando sua execução e organização no ambiente de hospedagem.

### Supabase

O Supabase é utilizado como plataforma de hospedagem e gerenciamento do banco de dados relacional PostgreSQL.

O backend realiza a comunicação com o banco de dados para armazenar, consultar e atualizar as informações utilizadas pelo sistema.

### n8n

O n8n é utilizado para automatizar o fluxo de comunicação do chatbot, conectando o backend ao modelo Gemini para interpretação das perguntas e elaboração das respostas.

---

## Possíveis melhorias

Entre as possibilidades de evolução do projeto estão:

- Aprimoramento do monitoramento simultâneo de múltiplos motores;
- Ampliação do histórico de medições;
- Desenvolvimento de um dashboard web;
- Implementação de relatórios e análises mais detalhadas;
- Aprimoramento das funcionalidades do chatbot;
- Utilização de Inteligência Artificial para auxiliar na manutenção preditiva;
- Expansão das funcionalidades de análise e identificação de falhas.

---

## Autores

**Mônica Nunes Junquetti**,  
**Marina Laís Rosa**,  
**Ana Luiza Ribeiro de Oliveira** e  
**Maria Clara de Toledo**.

Projeto desenvolvido para fins acadêmicos.

---

## Repositório

[GitHub — NovaCore](https://github.com/MonicaJunquetti/novacore)

