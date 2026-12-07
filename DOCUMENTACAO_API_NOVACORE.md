# Documentação da API — NovaCore

**Versão da documentação:** 07/12/2026  
**Backend:** Node.js + Express  
**Banco de dados:** Supabase (PostgreSQL)  
**Hospedagem:** AWS EC2, com backend e n8n em Docker (Docker Compose)  
**Integração de chatbot:** n8n, executado no mesmo ambiente AWS/Docker

## 1. Visão geral

A API do **NovaCore – Sistema de Monitoramento de Vibração e Temperatura de Motores Elétricos** realiza a comunicação entre os dispositivos ESP32, a aplicação mobile e os serviços de armazenamento e automação. O backend foi desenvolvido em Node.js com Express e disponibiliza endpoints HTTP para cadastro e autenticação de usuários, gerenciamento de dashboards e motores, recebimento e consulta de dados dos sensores, acompanhamento de status, consulta de alertas, geração de relatórios em PDF e comunicação com o chatbot.

O banco de dados utilizado atualmente é o **Supabase**, serviço baseado em PostgreSQL. O backend está hospedado em uma instância **AWS EC2** e é executado em contêiner Docker, junto com o n8n, por meio do `docker-compose.yml` da raiz do repositório. O chatbot recebe as perguntas pelo endpoint `/chat`, consulta os dados necessários no Supabase e encaminha a mensagem e o contexto ao webhook do **n8n**, que integra o fluxo de resposta com o modelo de IA configurado (Gemini).

### Tecnologias identificadas no código

- Node.js e Express 5;
- Supabase JavaScript Client (`@supabase/supabase-js`);
- PostgreSQL, disponibilizado pelo Supabase;
- Docker e Docker Compose para empacotamento e execução do backend e do n8n;
- AWS EC2 para hospedagem;
- n8n (imagem `n8nio/n8n:2.9.2`) para orquestração do chatbot;
- bcrypt para geração e verificação de hash de senhas;
- CORS para permitir requisições de diferentes origens;
- Puppeteer Core para geração de relatórios em PDF;
- React Native com Expo na aplicação mobile;
- ESP32 com sensores MPU6050 e NTC para aquisição dos dados.

> **Observação sobre a versão analisada:** esta documentação descreve as rotas e o comportamento encontrados no código-fonte e no `docker-compose.yml` do repositório, não uma validação de disponibilidade em tempo real na AWS.

## 2. Endereço e execução da API

O servidor Express escuta a porta `3000`. Em desenvolvimento, pode ser iniciado por:

```bash
cd backend
npm start
```

Em ambiente local, a URL base pode ser:

```text
http://localhost:3000
```

### Execução com Docker Compose

Na implantação, o backend e o n8n sobem juntos a partir da raiz do repositório:

```bash
docker compose up -d --build
```

| Serviço | Contêiner | Porta | Observações |
|---|---|---|---|
| `backend` | `novacore-backend` | `3000` | Build a partir de `./backend/Dockerfile`; variáveis lidas de `./backend/.env`; depende do `n8n`; `restart: unless-stopped`. |
| `n8n` | `novacore-n8n` | `5678` | Imagem `n8nio/n8n:2.9.2`; fuso `America/Sao_Paulo`; dados persistidos no volume `n8n_data`; `restart: unless-stopped`. |

O Compose define para o backend a variável `N8N_WEBHOOK_URL=http://n8n:5678/webhook/novacore-chat`. Esse valor usa o nome do serviço (`n8n`) na rede interna do Docker e, por isso, **sobrescreve** qualquer `N8N_WEBHOOK_URL` definida em `backend/.env`.

O volume do n8n está declarado como **externo** (`name: n8n-waha-local_n8n_data`). Em um ambiente novo, ele precisa existir antes da subida (`docker volume create n8n-waha-local_n8n_data`) ou a opção `external` deve ser removida.

### URL de produção

**URL base de produção:** `http://<ENDERECO_PUBLICO_AWS>:3000`  
Substituir o marcador pelo endereço efetivamente configurado no ambiente de produção. Caso seja utilizado domínio, proxy reverso ou HTTPS, registrar aqui a URL pública final. O endereço não é fixado nesta documentação, pois depende da configuração atual da instância e do IP elástico/domínio adotado.

Os contêineres precisam estar em execução, e o grupo de segurança da instância deve permitir o tráfego na porta `3000`. O n8n também precisa estar ativo, com o workflow do webhook `novacore-chat` publicado, para que o chatbot consiga processar perguntas. A porta `5678` não precisa ser pública para o funcionamento do chatbot, pois o backend acessa o n8n pela rede interna do Docker.

## 3. Formato das requisições

As rotas que recebem corpo de requisição utilizam JSON:

```http
Content-Type: application/json
```

As rotas de sensores recebem leituras por parâmetros de consulta (`query parameters`) na URL. Exemplos:

```http
GET /sensores/dados?ax=0.10&ay=0.05&az=1.02
GET /sensor_temp/dados?motor=1&Tc=35.8&unidade=C
```

Os parâmetros numéricos devem ser enviados em formato reconhecível pelo JavaScript, utilizando ponto como separador decimal.

## 4. Endpoints

Os caminhos abaixo são relativos à URL base da API.

### 4.1 Usuários — `/usuarios`

#### POST `/usuarios/cadastro`

Cadastra um usuário. A senha recebida é transformada em hash com `bcrypt` antes de ser armazenada na tabela `tb_usuarios` do Supabase.

Corpo:

```json
{
  "nome": "Nome do usuário",
  "email": "usuario@email.com",
  "senha": "senha informada"
}
```

Resposta de sucesso (`200 OK`):

```json
{ "message": "Usuário criado!" }
```

Em caso de erro de banco ou falha interna, o código retorna `500`. O código analisado não implementa validação completa dos campos obrigatórios nem tratamento específico de e-mail duplicado; o erro depende do retorno do Supabase.

#### POST `/usuarios/login`

Verifica o e-mail e compara a senha informada com o hash armazenado.

Corpo:

```json
{
  "email": "usuario@email.com",
  "senha": "senha informada"
}
```

Resposta de sucesso (`200 OK`):

```json
{
  "message": "Login OK",
  "usuario": {
    "id_usuario": 1,
    "nome_usuario": "Nome do usuário",
    "email_usuario": "usuario@email.com"
  }
}
```

O objeto retornado omite o campo `senha_usuario`.

Respostas de autenticação (`401 Unauthorized`):

```json
{ "message": "Usuário não encontrado" }
```

ou

```json
{ "message": "Senha inválida" }
```

O endpoint realiza a verificação de credenciais, mas o código analisado não gera token JWT nem implementa middleware de autenticação para proteger as demais rotas.

#### PUT `/usuarios/editar/:id`

Atualiza os dados do usuário identificado pelo parâmetro `id`.

Corpo:

```json
{
  "nome": "Nome atualizado",
  "email": "novoemail@email.com",
  "senha": "nova senha opcional"
}
```

Se `senha` for omitida ou enviada vazia, a senha existente não é alterada. Se for enviada, é armazenada como hash bcrypt.

Resposta (`200 OK`):

```json
{ "message": "Perfil atualizado!" }
```

### 4.2 Dashboards — `/dashboards`

#### GET `/dashboards`

Retorna todos os registros da tabela `tb_dashboards`.

Resposta: array JSON com os registros encontrados. Em caso de erro de consulta, retorna `500` com:

```json
{ "erro": "Erro ao buscar dashboards" }
```

#### GET `/dashboards/usuario/:idUsuario`

Retorna os dashboards associados ao usuário informado, tanto aqueles em que ele consta como gestor (`fk_gestor`) quanto aqueles compartilhados por meio da tabela `tb_dashboard_permissoes`. Os registros incluem os campos adicionais `nivel_acesso` e `pode_editar`.

Parâmetro de rota: `idUsuario` — identificador do usuário.

Resposta: array de dashboards. Para dashboards em que o usuário é gestor, o código define `nivel_acesso: "gestor"` e `pode_editar: true`.

#### GET `/dashboards/:idUsuario`

Também consulta os dashboards relacionados ao usuário, utilizando a mesma lógica da rota anterior. É mantida no backend para compatibilidade com chamadas da aplicação.

#### POST `/dashboards`

Cria um dashboard e registra automaticamente o gestor na tabela de permissões.

Corpo:

```json
{
  "nome_dashboard": "Unidade industrial",
  "descricao": "Descrição opcional",
  "fk_gestor": 1
}
```

`nome_dashboard` e `fk_gestor` são obrigatórios. `descricao` é opcional.

Resposta de sucesso (`201 Created`):

```json
{
  "mensagem": "Dashboard criado com sucesso",
  "dashboard": {
    "id_dashboard": 1,
    "nome_dashboard": "Unidade industrial",
    "nivel_acesso": "gestor",
    "pode_editar": true
  }
}
```

O objeto completo retornado inclui os campos existentes no registro criado, além dos dois campos de acesso.

#### DELETE `/dashboards/:id`

Exclui o dashboard cujo identificador é informado em `id`.

Resposta (`200 OK`):

```json
{ "mensagem": "Dashboard excluído com sucesso" }
```

### 4.3 Motores — `/motores`

#### GET `/motores`

Lista os motores cadastrados e combina os dados de cada motor com os respectivos registros de status de vibração e temperatura.

Parâmetro opcional:

| Parâmetro | Tipo | Descrição |
|---|---|---|
| `dashboard_id` | inteiro | Restringe a consulta aos motores associados ao dashboard informado. |

A resposta é um array de motores, com os campos cadastrados em `tb_motores` e os campos complementares `status_vibracao`, `valor_vibracao`, `status_temperatura` e `valor_temp`. Quando não há registro de status, o código utiliza valores padrão (`Normal` e `0`).

Exemplo de chamada:

```http
GET /motores?dashboard_id=1
```

#### GET `/motores/dashboard/:idDashboard`

Retorna os motores vinculados ao dashboard informado, incluindo os dados de status de vibração e temperatura.

Parâmetro de rota: `idDashboard` — identificador do dashboard.

Exemplo:

```http
GET /motores/dashboard/1
```

#### GET `/motores/status-contagem`

Retorna a quantidade de motores classificados como normais, em alerta ou em condição crítica. Aceita o parâmetro opcional `dashboard_id` para restringir a contagem a um dashboard.

Exemplo:

```http
GET /motores/status-contagem?dashboard_id=1
```

Resposta esperada pelo código:

```json
{
  "normal": 2,
  "alerta": 1,
  "critico": 0
}
```

**Ponto de atenção identificado:** essa rota consulta `status_vibracao` e `status_temperatura`, enquanto as rotas de gravação de sensores atualizam principalmente o campo `estado` nas tabelas de status. É necessário conferir os nomes efetivos das colunas no Supabase e padronizar a leitura e a gravação para que a contagem represente os estados reais.

#### POST `/motores`

Cadastra um motor vinculado a um dashboard.

Corpo:

```json
{
  "nome_motor": "Motor 1",
  "localizacao": "Laboratório",
  "numero_polos": 4,
  "rpm_nominal": 1750,
  "potencia_motor": 1.5,
  "cor_grafico": "#6C5DD1",
  "classe_isolamento": "F",
  "voltagem_nominal": 380,
  "corrente_nominal": 4.5,
  "fator_potencia": 0.88,
  "rendimento": 0.865,
  "espessura_carcaca": 0.006,
  "area_conducao": 1.70816,
  "condutividade_metal": 44,
  "raio_interno_carcaca": 0.07,
  "raio_externo_estator": 0.0698,
  "comprimento_estator": 0.14,
  "fk_dashboard": 1
}
```

Campos obrigatórios validados no código: `nome_motor`, `localizacao`, `numero_polos`, `rpm_nominal`, `potencia_motor` e `fk_dashboard`. Os demais parâmetros técnicos são opcionais; o código aplica valores padrão para `cor_grafico` e `classe_isolamento` e armazena os demais como nulos quando não informados.

Resposta de sucesso (`201 Created`):

```json
{
  "mensagem": "Motor cadastrado com sucesso",
  "motor": { "id_motor": 1, "nome_motor": "Motor 1" }
}
```

O retorno real inclui os campos completos do motor criado, tanto dentro de `motor` quanto também expostos no nível superior do objeto.

#### PUT `/motores/:id`

Atualiza o registro do motor identificado por `id`. O corpo contém os campos que serão enviados para atualização na tabela `tb_motores`.

Resposta (`200 OK`):

```json
{
  "mensagem": "Motor atualizado",
  "motor": { "id_motor": 1, "nome_motor": "Motor 1" }
}
```

#### DELETE `/motores/:id`

Exclui o motor identificado por `id`.

Resposta (`200 OK`):

```json
{ "mensagem": "Motor excluído com sucesso" }
```

### 4.4 Dados de vibração — `/sensores`

#### GET `/sensores/dados`

Recebe os valores de aceleração dos eixos X, Y e Z enviados pelo ESP32. Embora o hardware utilizado inclua o MPU6050, a implementação atual desta rota utiliza `ax`, `ay` e `az`; os parâmetros de giroscópio `gx`, `gy` e `gz` não são lidos pelo código desta versão.

Parâmetros:

| Parâmetro | Tipo | Obrigatório no código | Descrição |
|---|---|---|---|
| `ax` | decimal | Sim | Aceleração no eixo X. |
| `ay` | decimal | Sim | Aceleração no eixo Y. |
| `az` | decimal | Sim | Aceleração no eixo Z. |
| `motor` | inteiro | Não utilizado na gravação atual | A rota atual grava as leituras associadas ao motor de ID `1`. |

Exemplo:

```http
GET /sensores/dados?ax=0.10&ay=0.05&az=1.02
```

Durante as primeiras 100 amostras, a API realiza a calibração dos offsets e retorna:

```json
{
  "status": "calibrando",
  "progresso": 0.5
}
```

Após a calibração, os dados passam por remoção de offset, conversão para `m/s²`, filtro de Kalman, filtragem complementar, limitação dos valores, cálculo do RMS por eixo e cálculo da aceleração total. O status é classificado como `ok`, `alerta` ou `erro`.

Resposta após o processamento:

```json
{
  "aceleracaoX": 0.25,
  "aceleracaoY": 0.31,
  "aceleracaoZ": 0.18,
  "aceleracaoTotal": 0.44,
  "unidade": "m/s²",
  "estado": "ok"
}
```

Se `ax`, `ay` ou `az` não forem numéricos, retorna `400 Bad Request`:

```json
{ "erro": "Dados inválidos" }
```

A implementação atual limita o buffer de processamento a 80 amostras, grava uma leitura de vibração a cada intervalo superior a cinco segundos e registra alerta quando ocorre mudança para um estado diferente de normal. **Atenção:** o código mantém variáveis de calibração, filtro e estado em memória e fixa `fk_motor: 1` nas gravações; portanto, não há isolamento independente de processamento para vários motores nesta rota na versão analisada. Como o estado fica em memória, reiniciar o contêiner do backend reinicia a calibração.

#### GET `/sensores/ultimos`

Retorna os 20 registros mais recentes de vibração da tabela `tb_dados`, ordenados pelo horário em ordem decrescente.

Exemplo:

```http
GET /sensores/ultimos
```

Resposta: array JSON com os registros armazenados, incluindo os campos selecionados por `*` da tabela.

#### GET `/sensores/ultimos-grafico`

Retorna as leituras de vibração para os gráficos, associadas aos motores encontrados no dashboard solicitado.

Parâmetros opcionais:

| Parâmetro | Tipo | Descrição |
|---|---|---|
| `dashboard_id` | inteiro | Filtra os motores pelo dashboard. Se omitido, considera todos os motores retornados pela consulta. |
| `filtro` | texto | Altera o formato do rótulo temporal. `Dia` ou `Semana` utiliza dia/mês; nos demais casos utiliza hora/minuto. |

Exemplo:

```http
GET /sensores/ultimos-grafico?dashboard_id=1&filtro=Dia
```

A resposta é um array com `id_motor`, `nome_motor`, `cor_grafico`, `ponto_escala` e `valor`. A implementação consulta até 60 leituras mais recentes no conjunto de motores selecionado. Não utiliza o parâmetro `motor` nem realiza agrupamento por hora/dia/semana; o parâmetro `filtro` altera somente a apresentação de `ponto_escala`.

### 4.5 Dados de temperatura — `/sensor_temp`

#### GET `/sensor_temp/dados`

Recebe a temperatura da carcaça enviada pelo ESP32, aplica o filtro de Kalman, consulta a classe de isolamento do motor e atualiza o status e os alertas correspondentes.

Parâmetros:

| Parâmetro | Tipo | Obrigatório | Descrição |
|---|---|---|---|
| `Tc` | decimal | Sim | Temperatura medida na carcaça. |
| `motor` | inteiro | Não | ID do motor. Padrão: `1`. |
| `unidade` | texto | Não | Unidade registrada junto à leitura. Padrão: `C`. |

Exemplo:

```http
GET /sensor_temp/dados?motor=1&Tc=35.8&unidade=C
```

Limites implementados para temperatura da carcaça:

| Classe de isolamento | Alerta | Crítico |
|---|---:|---:|
| B | 96 °C | 104 °C |
| F (padrão) | 108 °C | 124 °C |
| H | 124 °C | 144 °C |

A classificação utilizada é `ok`, `alerta` ou `critico`. Para a temperatura estimada do enrolamento, a função de cálculo dos limites aplica acréscimo de 10%; essa classificação é calculada na função de limites, enquanto a rota de recebimento `/dados` trata a leitura da carcaça.

Resposta de sucesso (`200 OK`):

```json
{
  "status": "sucesso",
  "valor_salvo": 35.7,
  "estado_motor": "ok",
  "limite_alerta": 108,
  "limite_critico": 124
}
```

Se `Tc` não for numérico, retorna `400 Bad Request`:

```json
{ "erro": "Temperatura inválida" }
```

A API atualiza `tb_status_temp` e registra um alerta quando há mudança de estado para alerta ou crítico. O histórico é inserido em `tb_dados` em intervalos superiores a cinco segundos.

#### GET `/sensor_temp/ultimos_temp`

Retorna leituras de temperatura dos motores, com dados preparados para exibição em gráficos.

Parâmetros opcionais:

| Parâmetro | Tipo | Descrição |
|---|---|---|
| `dashboard_id` | inteiro | Filtra os motores por dashboard. |
| `motor` | inteiro | Filtra por um motor específico, quando `dashboard_id` não é informado. |
| `filtro` | texto | `Hora`, `Dia` ou `Semana` altera o formato do rótulo temporal. |
| `tipo` | texto | `carcaca` (padrão) ou `enrolamento`. |

Exemplos:

```http
GET /sensor_temp/ultimos_temp?dashboard_id=1&filtro=Hora
GET /sensor_temp/ultimos_temp?motor=1&tipo=enrolamento
```

A resposta contém `id_motor`, `nome_motor`, `cor_grafico`, `ponto_escala` e `valor`. A consulta busca até 60 leituras mais recentes entre os motores selecionados. Para `tipo=enrolamento`, o backend estima a temperatura do enrolamento a partir da temperatura registrada e dos parâmetros elétricos e geométricos do motor. O filtro temporal altera a apresentação do rótulo, mas o código não implementa agrupamento temporal por período.

#### GET `/sensor_temp/status_motor`

Consulta o status atual da temperatura de um motor.

Parâmetro opcional:

| Parâmetro | Tipo | Descrição |
|---|---|---|
| `motor` | inteiro | ID do motor. Padrão: `1`. |

Exemplo:

```http
GET /sensor_temp/status_motor?motor=1
```

Resposta quando existe registro:

```json
{
  "motor": 1,
  "estado": "ok",
  "temperatura": 35.8,
  "ultima_atualizacao": "2026-10-29T18:30:00.000Z"
}
```

Quando não existe registro, a rota retorna o estado padrão `ok`, temperatura `null` e `ultima_atualizacao: null`.

### 4.6 Alertas — `/alertas`

#### GET `/alertas`

Retorna os 20 alertas mais recentes, em ordem decrescente de horário. A consulta também busca o nome do motor relacionado e o apresenta no campo `nome_motor`.

Exemplo:

```http
GET /alertas
```

Formato ilustrativo da resposta:

```json
[
  {
    "id_alerta": 1,
    "fk_motor": 1,
    "tipo_alerta": "TEMPERATURA",
    "valor_detectado": 110.5,
    "horario": "2026-10-29T18:30:00.000Z",
    "nivel_alerta": "ALERTA",
    "nome_motor": "Motor 1"
  }
]
```

Os tipos registrados pelo código incluem `TEMPERATURA` e `VIBRACAO`. Em caso de falha na consulta, retorna `500` com `{ "erro": "Erro ao buscar alertas" }`.

### 4.7 Chatbot — `/chat`

#### POST `/chat`

Recebe a pergunta enviada pela aplicação, consulta no Supabase os motores, os cinco alertas mais recentes e os status atuais de vibração e temperatura relacionados ao dashboard selecionado. Em seguida, envia a pergunta e o contexto para o webhook do n8n, que processa o fluxo do chatbot.

Corpo:

```json
{
  "mensagem": "Quais motores estão em alerta?",
  "dashboard_id": 1
}
```

Os campos `mensagem` e `dashboard_id` são obrigatórios. `dashboard_id` deve ser um número inteiro positivo.

Estrutura encaminhada ao n8n (resumo):

```json
{
  "mensagem": "Quais motores estão em alerta?",
  "dashboard_id": 1,
  "contexto": {
    "dashboard_id": 1,
    "quantidade_motores": 2,
    "ultimos_alertas": [],
    "status_atual_motores": []
  }
}
```

Resposta de sucesso: objeto JSON com o campo `resposta`, contendo o texto retornado pelo n8n. O backend também aceita o campo `output` como alternativa.

Erros de validação (`400 Bad Request`):

```json
{ "resposta": "Digite uma pergunta para continuar." }
```

ou

```json
{ "resposta": "Selecione uma planta para utilizar o chatbot." }
```

Se o webhook retornar erro, resposta vazia ou conteúdo que não possa ser interpretado como JSON, o backend retorna uma mensagem alternativa informando que não conseguiu consultar as informações. Em falhas internas de processamento, retorna `500` com uma mensagem de erro do chatbot.

A URL do webhook é configurada pela variável de ambiente `N8N_WEBHOOK_URL`. Na implantação com Docker Compose, o valor é `http://n8n:5678/webhook/novacore-chat` (rede interna do Compose). O fluxo do n8n deve estar ativo e acessível pelo contêiner do backend.

### 4.8 Relatórios — `/relatorios`

#### GET `/relatorios/pdf/:idDashboard`

Gera um relatório em PDF para o dashboard informado. O backend consulta o Supabase para obter os dados dos motores, status e alertas e utiliza Puppeteer Core para renderizar o documento.

Parâmetros de rota:

| Parâmetro | Tipo | Descrição |
|---|---|---|
| `idDashboard` | inteiro | Identificador do dashboard. |

Parâmetros opcionais de consulta:

| Parâmetro | Tipo | Descrição |
|---|---|---|
| `inicio` | data/hora | Início do período do relatório. |
| `fim` | data/hora | Fim do período do relatório. |
| `usuario` | texto | Nome exibido no relatório. Padrão: `Gestor de Manutenção`. |

Exemplo:

```http
GET /relatorios/pdf/1?inicio=2026-11-01T00:00:00&fim=2026-11-30T23:59:59&usuario=Gestor
```

Resposta de sucesso: arquivo PDF (`Content-Type: application/pdf`), enviado como anexo. Em caso de falha na consulta ou na geração do documento, retorna `500` com:

```json
{ "erro": "Falha ao gerar o relatório em PDF." }
```

A geração depende de um navegador compatível (Chrome/Chromium) disponível no ambiente do contêiner. A presença do pacote Puppeteer, por si só, não garante que o executável do navegador esteja instalado na imagem Docker.

### 4.9 Rota adicional de status — `/motores_status`

O arquivo `routes/motores_status.js` também declara `GET /status-contagem`, disponibilizado pelo servidor como:

```http
GET /motores_status/status-contagem
```

**Atenção: rota legada/incompatível com a arquitetura atual.** O código dessa rota cria uma conexão MySQL local com `localhost`, usuário `root` e banco `db_novacore`, em vez de utilizar o cliente Supabase. Como a implantação atual utiliza Supabase na AWS, essa rota não está alinhada à configuração vigente e pode falhar no ambiente implantado. Recomenda-se migrá-la para Supabase ou removê-la, após confirmar se a aplicação ainda a utiliza. Para a contagem integrada ao código Supabase, existe também `GET /motores/status-contagem`, descrita na seção 4.3.

## 5. Códigos HTTP utilizados

| Código | Significado | Utilização identificada |
|---|---|---|
| `200` | OK | Consulta ou operação concluída. |
| `201` | Created | Criação de motor ou dashboard. |
| `400` | Bad Request | Parâmetros ou dados inválidos, ou campos obrigatórios ausentes em rotas que fazem validação. |
| `401` | Unauthorized | Credenciais inválidas no login. |
| `500` | Internal Server Error | Falha interna, consulta ao Supabase, integração com serviço externo ou geração de relatório. |

Nem todas as rotas possuem validação uniforme ou tratamento específico para todos os cenários de erro. Os códigos acima representam os retornos encontrados no código analisado.

## 6. Fluxo de comunicação

O fluxo geral de comunicação do NovaCore é:

```text
ESP32 (MPU6050 e NTC)
        |
        | Requisições HTTP
        v
Backend Node.js + Express  (contêiner novacore-backend, porta 3000)
        |
        | Consultas e gravações
        v
Supabase (PostgreSQL)
        ^
        | Consulta de dados para a aplicação
        |
Aplicação mobile (React Native + Expo)

Aplicação mobile
        |
        | POST /chat
        v
Backend Express
        |
        | POST http://n8n:5678/webhook/novacore-chat
        v
n8n  (contêiner novacore-n8n, porta 5678)
        |
        | Modelo de IA (Gemini)
        v
Backend Express -> Aplicação mobile
```

O backend e o n8n são executados no ambiente AWS com Docker Compose, enquanto o Supabase é utilizado como serviço de banco de dados. Os dispositivos ESP32 enviam as leituras aos endpoints de sensores; o backend processa os valores e registra dados, status e alertas no Supabase. A aplicação mobile consulta a API para exibir as informações e enviar perguntas ao chatbot.

## 7. Processamento dos dados

### Vibração

A rota `/sensores/dados` recebe os valores de aceleração dos três eixos. O processamento implementado contempla calibração inicial com 100 amostras, remoção de offsets, conversão para `m/s²`, filtro de Kalman, filtragem complementar, limitação dos valores, armazenamento em buffer de até 80 amostras e cálculo do RMS por eixo e da aceleração total. O estado é classificado como `ok`, `alerta` ou `erro`. O código registra leituras em intervalos superiores a cinco segundos e gera alerta quando há transição para um estado não normal.

**Limitação encontrada no código:** a rota de vibração não utiliza os parâmetros `motor`, `gx`, `gy` ou `gz` e grava o dado com `fk_motor: 1`. As variáveis de calibração e filtragem são compartilhadas no processo do servidor. Para suportar corretamente vários motores, é necessário associar a leitura ao ID recebido e manter estado de processamento independente por motor.

### Temperatura

A rota `/sensor_temp/dados` recebe a temperatura da carcaça, aplica filtro de Kalman e consulta a classe de isolamento do motor. Os limites de alerta e crítico são definidos conforme as classes B, F e H. O backend atualiza a tabela de status de temperatura, registra alertas em mudanças de estado e armazena leituras em intervalos superiores a cinco segundos. O histórico pode apresentar a temperatura estimada do enrolamento por meio de cálculo baseado nos parâmetros elétricos e geométricos cadastrados para o motor.

## 8. Configuração, segurança e observações técnicas

- O backend utiliza a porta `3000` e é executado em contêiner Docker na AWS EC2, definido no `docker-compose.yml` junto com o n8n.
- O cliente Supabase é criado no arquivo `db.js`. A URL do projeto e a chave utilizada devem ser configuradas de forma segura; não devem ser publicadas credenciais privadas no repositório.
- O webhook do chatbot é configurado pela variável de ambiente `N8N_WEBHOOK_URL`; no Compose, ela é definida diretamente no serviço `backend` como `http://n8n:5678/webhook/novacore-chat`.
- O arquivo `backend/.env` não deve ser versionado nem incluído em arquivos compartilhados. Deve-se manter um `.env.example` sem valores reais, contendo apenas os nomes das variáveis necessárias.
- O código analisado utiliza uma chave publicável do Supabase no backend. O acesso às tabelas deve estar protegido por políticas RLS adequadas. Uma chave `service_role` jamais deve ser exposta no aplicativo mobile ou no repositório.
- O servidor aplica CORS e o parser JSON, mas o código analisado não apresenta middleware de autenticação JWT para proteger as rotas. O login verifica credenciais, porém não cria sessão/token e as rotas de consulta e alteração não verificam a identidade do solicitante. Recomenda-se implementar autenticação e autorização antes de utilizar dados reais em ambiente público.
- O código atual habilita CORS sem restrição explícita de origem. Em produção, recomenda-se restringir as origens permitidas.
- A rota `/motores_status/status-contagem` ainda utiliza MySQL local e deve ser migrada ou removida para evitar divergência com o banco Supabase.
- As rotas de vibração e temperatura possuem comportamentos diferentes para identificação de motor. A rota de vibração está fixa no motor 1; a de temperatura aceita o parâmetro `motor`.
- As rotas de histórico usam até 60 registros e o parâmetro `filtro` altera o rótulo temporal, mas não realiza agrupamento temporal como descrito na documentação antiga.
- O relatório em PDF depende da instalação e configuração do Chrome/Chromium no contêiner Docker.
- A disponibilidade do chatbot depende do backend, do n8n, do webhook configurado e do serviço de IA utilizado no workflow.

### Observações sobre o `docker-compose.yml`

- **Volume externo:** o volume `n8n_data` aponta para `n8n-waha-local_n8n_data`, com `external: true`. Se o volume não existir no host, o `docker compose up` falha.
- **Exposição do n8n:** a porta `5678` é publicada no host. Como o backend acessa o n8n pela rede interna, recomenda-se não liberar essa porta no grupo de segurança da EC2 (ou restringi-la ao seu IP) para evitar acesso externo ao editor.
- **URLs do n8n:** `N8N_HOST`, `WEBHOOK_URL` e `N8N_EDITOR_BASE_URL` estão como `localhost`, e `N8N_SECURE_COOKIE` está como `"false"`. Isso funciona para uso local ou por túnel, mas, se o editor for acessado por IP ou domínio da AWS, esses valores devem ser ajustados.
- **Versão fixa:** a imagem `n8nio/n8n:2.9.2` está fixada; atualizações devem ser feitas de forma deliberada, com backup do volume.
- **Ordem de subida:** `depends_on` garante apenas que o contêiner do n8n foi iniciado, não que o workflow esteja pronto. Nos primeiros segundos após a subida, `POST /chat` pode retornar a mensagem alternativa de falha.

## 9. Repositório

Código-fonte do projeto:

https://github.com/MonicaJunquetti/novacore

---
