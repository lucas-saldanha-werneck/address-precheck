# address-precheck

Independent demo, not affiliated with MJV Innovation.

Uma ferramenta pequena (Node, sem dependências) que lê um CSV de endereços brasileiros e mostra o que vai dar problema antes de enviar tudo para uma API de geocodificação, como a do Google Maps. Ela não chama API nenhuma. Só confere a lista e diz quantas chamadas você realmente precisa.

Fiz porque a vaga fala em integração com serviços de terceiros, e esse tipo de API cobra por chamada. Um CEP com 7 dígitos, um estado que não existe ou o mesmo endereço escrito de duas formas custam dinheiro e geram resposta ruim.

## O que ela verifica

| Regra | Nível | O que significa |
|---|---|---|
| `missing_field` | erro | `address`, `city` ou `uf` vazio |
| `invalid_uf` | erro | Sigla que não é de um estado brasileiro |
| `invalid_cep` | erro | CEP que não tem 8 dígitos (aceita `20040-008` e `20040008`) |
| `cep_uf_mismatch` | erro | O CEP pertence a outro estado que o da linha |
| `no_number` | aviso | Endereço sem número: a API devolve a rua, não o prédio |
| `duplicate` | aviso | Mesmo lugar escrito de outra forma (`Av.` e `Avenida`, com ou sem acento): uma chamada basta |

## Como rodar

Precisa de Node 20 ou mais novo.

```
node src/cli.mjs examples/addresses.csv
node src/cli.mjs --json examples/addresses.csv
npm test
```

Colunas do CSV: `id,address,city,uf,cep` (`cep` pode ficar vazio). Código de saída: 0 sem erros, 1 com erros, 2 para uso errado. Avisos não mudam o código de saída.

## Exemplo de saída

```
# examples/addresses.csv
10 rows, 4 with errors, 7 finding(s)
Geocoding calls needed: 4 of 10 (6 avoided)
- line 3 [warning:duplicate] same place as line 2: one API call is enough
...
```

Os 6 evitados são 4 linhas com erro e 2 duplicadas. Esses dados são um exemplo inventado por mim.

## What was tested

- 9 testes automáticos com `node --test`, todos offline, rodando também no GitHub Actions (`.github/workflows/test.yml`).
- Cada regra tem um caso nos testes, com o número da linha conferido no arquivo de exemplo.
- Leitura de CSV com vírgula entre aspas, aspas duplas escapadas, fim de linha CRLF e linhas em branco. Um teste achou um erro meu: depois de uma linha em branco o número da linha saía errado. Já está corrigido.
- Linhas com erro não entram na conta de chamadas nem aparecem como duplicadas.
- Códigos de saída do comando.

## What was not tested

- Nenhum endereço real e nenhuma API real. Todos os endereços do exemplo foram inventados para este demo.
- As faixas de CEP por estado vêm da minha memória das faixas públicas dos Correios. Não conferi contra a tabela oficial, e CEPs de fronteira podem ser marcados errado. Por isso `cep_uf_mismatch` é uma pista, não uma prova.
- A comparação de duplicados troca só algumas abreviações (`R.`, `Av.`, `Pç.`, `Trav.`, `Al.`, `Est.`) e tira acento e pontuação. Não pega erro de digitação.
- Não testei arquivos grandes. Ele lê o arquivo inteiro na memória.
- Células com quebra de linha dentro das aspas não têm teste próprio.

## Licença

MIT.
