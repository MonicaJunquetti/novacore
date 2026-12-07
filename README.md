# NovaCore

<div>

*Sistema de Monitoramento de Vibração e Temperatura de Motores Elétricos*

</div>

O **NovaCore** é um sistema desenvolvido para realizar o monitoramento de motores elétricos por meio da coleta e análise de dados de **temperatura** e **vibração**.

O projeto utiliza sensores conectados a placas **ESP32**, responsáveis pela aquisição dos dados, que são enviados para uma API desenvolvida em Node.js. As informações são processadas pelo backend e armazenadas em um banco de dados hospedado no **Supabase**.

A aplicação mobile permite organizar os motores em dashboards, acompanhar as condições de funcionamento, visualizar as medições em gráficos, consultar alertas e gerar relatórios em PDF. O sistema também conta com um chatbot integrado ao **n8n e ao Gemini**, possibilitando a consulta de informações do monitoramento por meio de interação conversacional.

O NovaCore tem como objetivo auxiliar na identificação de condições anormais de funcionamento dos motores elétricos, contribuindo para o acompanhamento de seu desempenho e para a prevenção de possíveis falhas.

---

## Sobre o projeto

O NovaCore foi desenvolvido como um projeto acadêmico com foco em **Internet das Coisas (IoT)**, automação e desenvolvimento de sistemas.

A solução integra:

- Monitoramento de temperatura;
- Monitoramento de vibração;
- Comunicação entre hardware e servidor;
- Armazenamento e gerenciamento de dados;
- Processamento das informações coletadas (filtro de Kalman, RMS e limites por classe de isolamento);
- Identificação dos estados de funcionamento dos motores;
- Registro e acompanhamento de alertas;
- Gerenciamento de usuários, dashboards e motores;
- Visualização dos dados em aplicativo mobile;
- Geração de relatórios em PDF;
- Chatbot para consulta de informações do sistema;
- Hospedagem do backend e do n8n em ambiente de nuvem, com Docker.

---

## Funcionalidades

### Monitoramento de temperatura

O sistema realiza a leitura da temperatura da carcaça dos motores utilizando o sensor **NTC 103**. Os valores coletados são enviados ao backend, filtrados (filtro de Kalman) e analisados de acordo com os limites definidos pela **classe de isolamento** do motor (B, F ou H).

Os estados são classificados em:

- 🟢 **OK** — funcionamento dentro dos limites definidos;
- 🟡 **Alerta** — temperatura que exige atenção;
- 🔴 **Crítico** — condição crítica identificada.

A temperatura do enrolamento também pode ser estimada pelo backend a partir da temperatura da carcaça e dos parâmetros elétricos e geométricos cadastrados para o motor.

### Monitoramento de vibração

O projeto utiliza o sensor **MPU6050** para realizar a medição da vibração dos motores.

O backend realiza a calibração inicial, remove offsets, converte as leituras para m/s², aplica filtros e calcula o RMS por eixo e a aceleração total, classificando o estado em `ok`, `alerta` ou `erro`.

> **Limitação atual:** a rota de vibração ainda grava as leituras no motor de ID `1`. O suporte completo a vários motores simultâneos é uma das melhorias previstas.

### Sistema de alertas

Quando uma condição de alerta ou crítica é identificada (mudança de estado), o sistema registra a ocorrência para que possa ser acompanhada pelo usuário por meio da aplicação mobile.

### Dashboards e motores

Os motores são organizados em **dashboards**. Cada dashboard possui um gestor e pode ser compartilhado com outros usuários por meio de permissões. Cada motor armazena seus dados nominais (potência, RPM, classe de isolamento, entre outros), utilizados nos cálculos de análise.

### Visualização dos dados

A aplicação mobile permite acompanhar as informações coletadas pelos sensores, consultar as condições dos motores e visualizar os dados de temperatura e vibração em gráficos.

### Relatórios em PDF

O backend gera relatórios em PDF por dashboard, com motores, status e alertas, podendo receber um período (`inicio` e `fim`) e o nome do usuário responsável.

### Chatbot integrado

O NovaCore possui um chatbot integrado ao **n8n**, utilizando o modelo de inteligência artificial **Gemini** para interpretar perguntas e responder com base nas informações do monitoramento.

Ao receber uma pergunta em `POST /chat`, o backend consulta no Supabase os motores, os alertas mais recentes e os status atuais do dashboard selecionado, e envia a mensagem junto com esse contexto ao webhook do n8n.

### Hospedagem em nuvem

O backend e o n8n são executados em uma instância **Amazon EC2 (AWS)**, em contêineres **Docker** orquestrados por **Docker Compose**.

O banco de dados é hospedado no Supabase, permitindo o acesso remoto às informações armazenadas.

---

## Arquitetura

O NovaCore possui uma arquitetura integrada, composta por hardware, backend, banco de dados, chatbot e aplicação mobile.

<img src="novacore2/assets/images/arquitetura.png" alt="Arquitetura" width="100%">

---

## Tecnologias utilizadas

| Componente | Tecnologia |
|---|---|
| Aplicação Mobile | React Native + Expo |
| Linguagem do Frontend | JavaScript |
| Backend | Node.js + Express 5 |
| Banco de dados | Supabase (PostgreSQL) |
| Cliente do banco | `@supabase/supabase-js` |
| Hash de senhas | bcrypt |
| Relatórios em PDF | Puppeteer Core (Chrome/Chromium) |
| Hospedagem | Amazon AWS (EC2) |
| Containerização | Docker + Docker Compose |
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
│   │   ├── usuarios.js
│   │   ├── dashboards.js
│   │   ├── motores.js
│   │   ├── sensores.js
│   │   ├── sensor_temp.js
│   │   ├── alertas.js
│   │   ├── chat.js
│   │   ├── relatorios.js
│   │   └── motores_status.js   (legada)
│   ├── db.js
│   ├── Dockerfile
│   └── ...
│
├── novacore2/
│   ├── app/
│   ├── components/
│   ├── assets/
│   └── ...
│
├── docker-compose.yml
├── DOCUMENTACAO_API_NOVACORE.md
├── README.md
└── .gitignore
```

- `backend`: API responsável pelo processamento das requisições, comunicação com o banco de dados e integração com os serviços externos.
- `novacore2`: aplicação mobile desenvolvida com React Native e Expo.
- `docker-compose.yml`: sobe o backend e o n8n juntos.
- `DOCUMENTACAO_API_NOVACORE.md`: rotas, parâmetros e comportamento da API.

> Os nomes dos arquivos em `routes/` seguem os prefixos das rotas descritas na documentação da API; confira a pasta para a lista exata.

---

## Hardware

A solução utiliza placas ESP32 para realizar a aquisição e o envio dos dados coletados pelos sensores.

### MPU6050

O MPU6050 é utilizado para realizar o monitoramento da vibração dos motores.

A comunicação com o ESP32 é realizada por meio do protocolo **I²C**, utilizando os pinos de comunicação correspondentes. A API utiliza as acelerações dos eixos X, Y e Z (`ax`, `ay`, `az`).

### NTC 103

O sensor NTC 103 é utilizado para realizar a medição da temperatura dos motores.

O sensor apresenta variação de resistência de acordo com a temperatura, permitindo que o ESP32 obtenha a temperatura da carcaça do motor para posterior processamento e análise pelo sistema.

---

## Funcionamento do sistema

1. Os sensores realizam a coleta dos dados de temperatura e vibração;
2. O ESP32 realiza a leitura e prepara as informações;
3. Os dados são enviados por requisições HTTP (`GET /sensores/dados` e `GET /sensor_temp/dados`) para a API;
4. O backend, hospedado na AWS, recebe, filtra e processa as informações;
5. Os dados são armazenados no banco de dados PostgreSQL, hospedado no Supabase;
6. O sistema classifica o estado de funcionamento dos motores;
7. Alertas são registrados quando há mudança para um estado não normal;
8. A aplicação mobile consulta a API e apresenta as informações ao usuário;
9. O chatbot (`POST /chat`) consulta o contexto no Supabase e o encaminha ao n8n, que gera a resposta com o Gemini.

---

## Como executar

### Pré-requisitos

- Docker e Docker Compose;
- Projeto no Supabase com as tabelas do NovaCore;
- Workflow do chatbot importado e ativo no n8n (webhook `novacore-chat`);
- Node.js e Expo, para executar a aplicação mobile.

### Backend e n8n (Docker Compose)

1. Crie o arquivo `backend/.env` com as credenciais do Supabase e demais variáveis do backend (não versione este arquivo);
2. Na raiz do projeto, execute:

```bash
docker compose up -d --build
```

Serviços disponibilizados:

| Serviço | Contêiner | Porta |
|---|---|---|
| Backend (API) | `novacore-backend` | `3000` |
| n8n | `novacore-n8n` | `5678` |

O backend recebe `N8N_WEBHOOK_URL=http://n8n:5678/webhook/novacore-chat`, que aponta para o n8n pela rede interna do Compose.

> **Atenção:** o `docker-compose.yml` declara o volume do n8n como externo (`n8n-waha-local_n8n_data`). Em uma máquina nova, crie-o antes com `docker volume create n8n-waha-local_n8n_data` ou remova a opção `external` para que o Compose o crie automaticamente.

### Backend sem Docker (desenvolvimento)

```bash
cd backend
npm install
npm start
```

A API ficará disponível em `http://localhost:3000`.

### Aplicação mobile

```bash
cd novacore2
npm install
npx expo start
```

Configure no aplicativo a URL base da API (`http://<ENDERECO_PUBLICO_AWS>:3000` em produção).

---

## Infraestrutura e implantação

### Amazon AWS

O backend e o n8n estão hospedados em uma instância **Amazon EC2**. O grupo de segurança deve liberar a porta `3000` (API). A porta `5678` do n8n só deve ser exposta se for realmente necessário.

### Docker e Docker Compose

O Docker é utilizado para containerizar o backend e o n8n, e o `docker-compose.yml` define os dois serviços, as portas, as variáveis de ambiente e a política `restart: unless-stopped`. A imagem do n8n está fixada na versão `2.9.2`.

### Supabase

O Supabase é utilizado como plataforma de hospedagem e gerenciamento do banco de dados relacional PostgreSQL. O backend realiza a comunicação com o banco de dados para armazenar, consultar e atualizar as informações utilizadas pelo sistema.

### n8n

O n8n é utilizado para automatizar o fluxo de comunicação do chatbot, conectando o backend ao modelo Gemini para interpretação das perguntas e elaboração das respostas.

---

## Documentação da API

As rotas, parâmetros, respostas e limitações conhecidas estão em [`DOCUMENTACAO_API_NOVACORE.md`](DOCUMENTACAO_API_NOVACORE.md).

---

## Autores

**Mônica Nunes Junquetti**,  
**Marina Laís Rosa**,  
**Ana Luiza Ribeiro de Oliveira** e  
**Maria Clara de Toledo**.

Projeto desenvolvido para fins acadêmicos.

---

## Repositório

<img src="novacore2/assets/images/logo.png" alt="Logo NovaCore" width="90">

[GitHub — NovaCore](https://github.com/MonicaJunquetti/novacore)
