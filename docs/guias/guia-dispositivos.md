# OpenAthlete | Ligar o teu equipamento

Guia rápido da equipa · 3 de dezembro de 2026

**Abre:** [treinos.tourmalet.pt](https://treinos.tourmalet.pt) → **Configurações → Conectores**

A aplicação mostra os nomes em português do Brasil. Se um serviço não aparecer em **Conectores**, ainda não está ativo no site: usa a [importação de ficheiro](#importar-um-ficheiro).

## 1. Qual é o teu equipamento?

> **Ativo hoje em treinos.tourmalet.pt (3 de dezembro de 2026):** Garmin, Wahoo e COROS.
> Strava, Suunto, Polar e Intervals.icu **ainda não**. Até lá, com Magene, iGPSPORT ou Bryton, [importa o ficheiro](#importar-um-ficheiro).

| Equipamento                               | Atividades chegam ao OpenAthlete           | Treinos planeados chegam ao equipamento | Como ligar              |
| ----------------------------------------- | ------------------------------------------ | --------------------------------------- | ----------------------- |
| Garmin                                    | Sim                                        | Sim, só ciclismo                        | Conectar **Garmin**     |
| Wahoo                                     | Sim                                        | Sim, só ciclismo                        | Conectar **Wahoo**      |
| COROS                                     | Sim                                        | Sim, só ciclismo                        | Conectar **COROS**      |
| Suunto                                    | Sim                                        | Sim, só ciclismo                        | Conectar **Suunto**     |
| Polar                                     | Sim                                        | Não                                     | Conectar **Polar**      |
| Strava (qualquer marca que envie para lá) | Sim                                        | Não                                     | Conectar **Strava**     |
| Magene                                    | Sim, só ciclismo                           | Com um passo manual                     | [Secção 3](#3-magene)   |
| iGPSPORT                                  | Sim, só ciclismo                           | Não contes com isso                     | [Secção 4](#4-igpsport) |
| Bryton                                    | Por ficheiro (Strava quando estiver ativo) | Não                                     | [Secção 5](#5-bryton)   |

**Só os treinos de bicicleta vão para os equipamentos.** Corrida, natação, ginásio e os restantes ficam no OpenAthlete.

Para Garmin, Wahoo, COROS, Suunto, Polar e Strava: toca em **Conectar**, inicia sessão no serviço e aceita as permissões. Para os treinos seguirem para o equipamento, confirma em **Opções de sincronização** que **Exportar treinos** está ligado.

**Regra principal: usa um só caminho por equipamento.** Se a mesma volta chegar por dois lados (por exemplo, Strava e Intervals.icu), podes vê-la duas vezes.

## 2. O que é o Intervals.icu

O OpenAthlete ainda não tem ligação direta à Magene nem à iGPSPORT. O [Intervals.icu](https://intervals.icu) é um serviço gratuito, de outra empresa, que fica no meio:

**Ciclocomputador → app da marca → Intervals.icu → OpenAthlete**

Só configuras isto uma vez.

**O que partilhas:** o OpenAthlete lê as tuas voltas de bicicleta (a partir dos 7 dias anteriores) e escreve os teus treinos de ciclismo planeados no calendário do Intervals.icu. Podes desligar quando quiseres. Política de privacidade da equipa: [treinos.tourmalet.pt/privacidade](https://treinos.tourmalet.pt/privacidade).

## 3. Magene

Precisas do telemóvel com a app **OnelapFit** e a tua conta Magene.

### Ligar (uma vez)

1. Cria uma conta gratuita em [intervals.icu/signup](https://intervals.icu/signup). Guarda o email e a palavra-passe.
2. Abre a **OnelapFit** → o teu perfil → **aplicações autorizadas** (_Authorized Apps_) → **Intervals.icu** → inicia sessão e autoriza. Os nomes dos menus podem variar com a versão da app.
3. No OpenAthlete: **Configurações → Conectores → Intervals.icu → Conectar → Magene → Continuar**.
4. No ecrã do Intervals.icu, **deixa as duas permissões marcadas** (atividades e calendário) e autoriza.

### Depois de cada volta

**Termina e guarda a volta → sincroniza o ciclocomputador com a OnelapFit.**

O resto é automático. O OpenAthlete procura voltas novas de hora a hora.

### Antes de um treino planeado

1. O treino do teu treinador aparece sozinho no calendário do Intervals.icu (de hoje até 6 dias à frente).
2. Abre a **OnelapFit** e **importa o treino** do Intervals.icu. Este passo é manual.
3. Envia o treino para o ciclocomputador.
4. **Antes de sair, abre o treino no ciclocomputador** e confirma que os passos estão lá.

## 4. iGPSPORT

Precisas do telemóvel com a app **iGPSPORT Ride** e a tua conta iGPSPORT.

### Ligar (uma vez)

1. Cria uma conta gratuita em [intervals.icu/signup](https://intervals.icu/signup).
2. Abre a **iGPSPORT Ride** → o teu perfil → aplicações ligadas / autorizações → **Intervals.icu** → inicia sessão e autoriza. Os nomes dos menus podem variar com a versão da app.
3. No OpenAthlete: **Configurações → Conectores → Intervals.icu → Conectar → iGPSPORT → Continuar**.
4. No ecrã do Intervals.icu, deixa as duas permissões marcadas e autoriza.

### Depois de cada volta

**Guarda a volta → sincroniza com a iGPSPORT Ride.** O OpenAthlete procura voltas novas de hora a hora.

Há relatos de voltas que chegam ao Intervals.icu com dados em falta, ou sem o ficheiro original. Sem o ficheiro original, a volta não entra no OpenAthlete: [importa o ficheiro](#importar-um-ficheiro).

### Treinos planeados

Chegam ao calendário do Intervals.icu, mas há vários relatos de que **não passam para a iGPSPORT**. Confirma na app antes de treinar e leva o treino anotado como alternativa.

## 5. Bryton

O Bryton não se liga pelo Intervals.icu. Escolhe **uma** destas opções:

**A. Pelo Strava (automático, quando o Strava estiver ativo no site)**

1. Na app **Bryton Active**, liga a tua conta Strava.
2. No OpenAthlete: **Configurações → Conectores → Strava → Conectar**.

**B. Por ficheiro (manual)**

Exporta o ficheiro FIT da volta na Bryton Active e [importa-o](#importar-um-ficheiro).

Os treinos planeados **não** são enviados para o Bryton. Consulta o treino no OpenAthlete antes de sair.

## Importar um ficheiro

**Configurações → Conectores → Importar atividades (FIT, GPX ou TCX)**

Escolhe o ficheiro da atividade realizada (até 20 MB), indica a modalidade se for pedida e importa. Um percurso planeado não é uma atividade gravada.

## 6. Limites do caminho pelo Intervals.icu

| Tema                                                   | O que acontece                                                                                                                                                                                |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Modalidades                                            | Só ciclismo.                                                                                                                                                                                  |
| Origem das voltas                                      | Só as que as apps enviam para o Intervals.icu, ou que carregas lá (também por Dropbox), com ficheiro FIT. As que vêm do Strava, Garmin ou Wahoo não são importadas por este caminho.          |
| Voltas antigas                                         | São procuradas as dos últimos 7 dias.                                                                                                                                                         |
| Treinos com passos por distância ou por botão de volta | Não são enviados. Os passos têm de ser por tempo.                                                                                                                                             |
| Alvos                                                  | Potência em watts ou % do FTP, ou frequência cardíaca em % da máxima. Não misturar tipos de potência no mesmo treino. Cadência só junto com potência ou frequência cardíaca.                  |
| Percentagens                                           | Usam o FTP e a frequência cardíaca máxima definidos **no Intervals.icu**. Preenche-os lá, nas definições de ciclismo.                                                                         |
| Zonas                                                  | As de potência vão em watts (ou em % do FTP, se o treino já usar percentagens). As de frequência cardíaca vão em % da máxima, calculada no OpenAthlete: **usa o mesmo valor nos dois sites**. |
| Treino alterado ou apagado                             | É atualizado no Intervals.icu. A cópia já importada na app da marca ou no ciclocomputador pode ter de ser apagada à mão.                                                                      |

Este caminho ainda não foi testado pela equipa em ciclocomputadores Magene ou iGPSPORT reais. Diz ao treinador o que funcionou e o que falhou.

## 7. Se algo falhar

| Problema                                                  | O que fazer                                                                                                                                                             |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| O Intervals.icu não aparece                               | Ainda não está ativo no site. Importa o ficheiro.                                                                                                                       |
| A volta não aparece                                       | Vê se está no Intervals.icu. Se não estiver, o problema está entre a app da marca e o Intervals.icu. Se estiver, espera até uma hora.                                   |
| Os treinos não aparecem no Intervals.icu                  | Em **Opções de sincronização**, liga **Exportar treinos** e aceita a permissão de calendário. Confirma que o treino é de ciclismo, por tempo e para os próximos 6 dias. |
| O treino está no Intervals.icu mas não no ciclocomputador | Magene: importa-o na OnelapFit. iGPSPORT: limitação conhecida.                                                                                                          |
| Há duas atividades iguais                                 | Mantém só um caminho ligado e avisa o treinador antes de apagar.                                                                                                        |
| Quero desligar                                            | No OpenAthlete, **Desconectar**. Na app da marca, remove também o Intervals.icu.                                                                                        |

Nunca partilhes palavras-passe com o treinador ou com colegas: inicias sempre sessão tu, no próprio serviço.
