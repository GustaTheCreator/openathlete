# OpenAthlete | Entrar e ligar o teu ciclocomputador

Guia rápido da equipa · 9 de dezembro de 2026

Garmin · Wahoo · Magene · iGPSPORT · Bryton

**Faz o passo 1 e depois lê só a secção do teu equipamento.** A aplicação mostra os nomes em português do Brasil.

## 1. Entrar no OpenAthlete

1. Pede um **convite** ao treinador. Sem convite não é possível criar conta.
2. Abre o convite → cria a conta com email e palavra-passe (ou inicia sessão, se já a tens) → aceita.
3. Entra sempre em [treinos.tourmalet.pt](https://treinos.tourmalet.pt). Para o instalar no telemóvel, vê o [guia do atleta](https://github.com/GustaTheCreator/openathlete/blob/tourmalet/docs/guias/guia-atleta.md).

Depois, para ligar o equipamento: **Configurações → Conectores**.

| Equipamento             | As tuas voltas chegam ao OpenAthlete | Os treinos planeados chegam ao equipamento |
| ----------------------- | ------------------------------------ | ------------------------------------------ |
| [Garmin](#2-garmin)     | Sim, automaticamente                 | Sim                                        |
| [Wahoo](#3-wahoo)       | Sim, automaticamente                 | Sim                                        |
| [Magene](#4-magene)     | Sim, via Intervals.icu               | Sim, com um passo manual                   |
| [iGPSPORT](#5-igpsport) | Sim, via Intervals.icu               | Não contes com isso                        |
| [Bryton](#6-bryton)     | Só por ficheiro                      | Não                                        |

Vale para todos:

- **Só os treinos de bicicleta vão para o equipamento**, de hoje até 6 dias à frente.
- **Usa um só caminho por equipamento**, para não veres a mesma volta duas vezes.
- Inicias sempre sessão tu, no próprio serviço. Nunca partilhes palavras-passe.

## 2. Garmin

Precisas da tua conta Garmin Connect.

### Ligar (uma vez)

1. **Configurações → Conectores → Garmin → Conectar**.
2. Inicia sessão no Garmin e aceita todas as permissões.
3. Em **Opções de sincronização**, confirma que **Exportar treinos** está ligado.

### Depois de cada volta

**Guarda a volta → sincroniza com o Garmin Connect.** O resto é automático.

### Antes de um treino planeado

**Sincroniza o equipamento → abre o treino no equipamento → confirma os passos.**

### Voltas antigas

Podes pedir o histórico nas opções da ligação. O Garmin só envia os últimos 31 dias; para voltas mais antigas, [importa os ficheiros](#importar-um-ficheiro).

## 3. Wahoo

Precisas da tua conta Wahoo e da app Wahoo no telemóvel.

### Ligar (uma vez)

1. **Configurações → Conectores → Wahoo → Conectar**.
2. Inicia sessão na Wahoo e aceita as permissões.
3. Em **Opções de sincronização**, confirma que **Exportar treinos** está ligado.

Se aparecer o aviso de limite de pedidos da Wahoo, espera os minutos indicados e tenta de novo.

### Depois de cada volta

**Guarda a volta → sincroniza com a app Wahoo.** São procuradas as voltas dos últimos 7 dias; para as anteriores, pede o histórico nas opções da ligação.

### Antes de um treino planeado

**Sincroniza o ciclocomputador → abre o treino → confirma os passos.**

Todos os blocos precisam de um objetivo (potência, frequência cardíaca, cadência ou velocidade). Se o treino não chegar, avisa o treinador.

## 4. Magene

Precisas da app **OnelapFit** e de uma conta gratuita no [Intervals.icu](https://intervals.icu), um serviço de outra empresa que fica no meio:

**Ciclocomputador → OnelapFit → Intervals.icu → OpenAthlete**

### Ligar (uma vez)

1. Cria a conta em [intervals.icu/signup](https://intervals.icu/signup).
2. Nas definições de ciclismo do Intervals.icu, preenche o **FTP** e a **frequência cardíaca máxima** (os mesmos valores do OpenAthlete).
3. Na **OnelapFit**: o teu perfil → aplicações autorizadas (_Authorized Apps_) → **Intervals.icu** → autoriza.
4. No OpenAthlete: **Configurações → Conectores → Intervals.icu → Conectar → Magene → Continuar**.
5. No Intervals.icu, **deixa as duas permissões marcadas** (atividades e calendário) e autoriza.

### Depois de cada volta

**Guarda a volta → sincroniza com a OnelapFit.** O OpenAthlete procura voltas novas de hora a hora.

### Antes de um treino planeado

1. O treino aparece sozinho no calendário do Intervals.icu.
2. Na **OnelapFit**, **importa o treino** do Intervals.icu. Este passo é manual.
3. Envia-o para o ciclocomputador.
4. Abre o treino no ciclocomputador e confirma os passos.

## 5. iGPSPORT

Precisas da app **iGPSPORT Ride** e de uma conta gratuita no [Intervals.icu](https://intervals.icu), um serviço de outra empresa que fica no meio:

**Ciclocomputador → iGPSPORT Ride → Intervals.icu → OpenAthlete**

### Ligar (uma vez)

1. Cria a conta em [intervals.icu/signup](https://intervals.icu/signup).
2. Nas definições de ciclismo do Intervals.icu, preenche o **FTP** e a **frequência cardíaca máxima** (os mesmos valores do OpenAthlete).
3. Na **iGPSPORT Ride**: o teu perfil → aplicações ligadas / autorizações → **Intervals.icu** → autoriza.
4. No OpenAthlete: **Configurações → Conectores → Intervals.icu → Conectar → iGPSPORT → Continuar**.
5. No Intervals.icu, **deixa as duas permissões marcadas** (atividades e calendário) e autoriza.

### Depois de cada volta

**Guarda a volta → sincroniza com a iGPSPORT Ride.** O OpenAthlete procura voltas novas de hora a hora.

Há relatos de voltas que chegam ao Intervals.icu sem o ficheiro original. Essas não entram no OpenAthlete: [importa o ficheiro](#importar-um-ficheiro).

### Treinos planeados

Chegam ao calendário do Intervals.icu, mas há vários relatos de que **não passam para a iGPSPORT**. Confirma na app antes de sair e leva o treino anotado.

## 6. Bryton

O Bryton não tem ligação automática ao OpenAthlete. Não há nada para ligar.

### Depois de cada volta

Na app **Bryton Active**, exporta o ficheiro FIT da volta e [importa-o](#importar-um-ficheiro).

### Treinos planeados

Não são enviados para o Bryton. Consulta o treino no OpenAthlete antes de sair.

## Importar um ficheiro

**Configurações → Conectores → Importar atividades (FIT, GPX ou TCX)**

Escolhe o ficheiro da volta realizada (até 20 MB), indica a modalidade se for pedida e importa. Um percurso planeado não é uma atividade gravada.

## Magene e iGPSPORT: limites do Intervals.icu

| Tema                       | O que acontece                                                                                                                                                     |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| O que partilhas            | O OpenAthlete lê as voltas de bicicleta (a partir dos 7 dias anteriores) e escreve os treinos planeados no calendário do Intervals.icu, até desligares.            |
| Origem das voltas          | Só as que têm ficheiro FIT e foram enviadas pela app da marca ou carregadas por ti (também por Dropbox). As que vêm do Strava, Garmin ou Wahoo não são importadas. |
| Passos por distância/botão | Esses treinos não são enviados. Os passos têm de ser por tempo.                                                                                                    |
| Objetivos                  | Potência (watts ou % do FTP) ou frequência cardíaca (% da máxima). Não misturar tipos de potência. Cadência só junto com potência ou frequência cardíaca.          |
| Treino alterado ou apagado | É atualizado no Intervals.icu. A cópia já importada na app ou no ciclocomputador pode ter de ser apagada à mão.                                                    |

Política de privacidade da equipa: [treinos.tourmalet.pt/privacidade](https://treinos.tourmalet.pt/privacidade).

Este caminho ainda não foi testado pela equipa em ciclocomputadores Magene ou iGPSPORT reais. Diz ao treinador o que funcionou e o que falhou.

## Se algo falhar

| Problema                                         | O que fazer                                                                                                                            |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| A volta não aparece                              | Confirma que está na app da marca (e no Intervals.icu, se o usas). Com Intervals.icu, espera até uma hora. Se não, importa o ficheiro. |
| O treino não chega                               | Confirma **Exportar treinos**, que é um treino de bicicleta e que é para os próximos 6 dias. Sincroniza de novo.                       |
| Está no Intervals.icu mas não no ciclocomputador | Magene: importa-o na OnelapFit. iGPSPORT: limitação conhecida.                                                                         |
| Há duas atividades iguais                        | Mantém um só caminho ligado e avisa o treinador antes de apagar.                                                                       |
| Quero desligar                                   | **Configurações → Conectores → Desconectar**. Na Wahoo ou na app da marca, remove também a autorização.                                |

## Outras marcas

**COROS** também está ativo: **Conectores → COROS → Conectar** e escolhe a região da tua conta. Um treino apagado ou mudado fica no calendário COROS marcado como cancelado até o apagares na app. Strava, Suunto e Polar não estão ativos neste site.
