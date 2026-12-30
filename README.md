# Central de chamados

Uma equipe de suporte precisa saber o que entrou, quem está atendendo e quais solicitações ainda dependem de resposta. Este projeto organiza os chamados em quatro etapas de um quadro Kanban.

A versão inicial foi desenvolvida com assistência de IA para estudo. As contribuições da estudante podem ser registradas nos commits e no histórico de mudanças. Todos os exemplos são fictícios.

![Quadro com quatro colunas, filas e prioridades](quadro.png)

[Ver a interface no celular](celular.png)

## Como executar

Com o Node.js 24 instalado, abra um terminal na pasta do projeto e execute:

```sh
node server.js
```

Abra [a central local](http://127.0.0.1:4331/). Não há dependências para instalar. O servidor escuta somente no próprio computador. O banco SQLite fica em `.dados/chamados.sqlite` e recebe seis exemplos na primeira execução.

No GitHub Pages, publique a raiz do repositório. A página usa os mesmos exemplos e regras, mas salva as alterações no armazenamento local do navegador. O cabeçalho identifica o modo ativo. Para experimentar essa versão localmente, sirva a pasta em outra porta com um servidor estático que suporte módulos JavaScript.

A aplicação é uma demonstração de estudo, sem autenticação. Use apenas dados fictícios.

## Roteiro de demonstração

1. Clique em **Novo chamado**. Informe um assunto e a descrição, selecione a fila de Sistemas, defina a prioridade e escolha um responsável.
2. Filtre por responsável, prioridade ou fila. A busca aceita o número, o assunto e trechos da descrição.
3. Clique em **Atender** ou arraste o cartão para **Em atendimento**. No celular, use os botões ou abra o cartão para escolher outra etapa.
4. Selecione **Aguardar** e depois **Resolver**. Abra o cartão e consulte o histórico. O botão **Reabrir** devolve o chamado à coluna **Novo**.
5. Atualize a página e verifique se o chamado permanece com o mesmo histórico.

## API local

As rotas respondem em JSON. Envie `Content-Type: application/json` ao criar ou atualizar.

| Método | Rota | Ação |
| --- | --- | --- |
| GET | `/api/chamados` | Listar os chamados do mais recente ao mais antigo |
| GET | `/api/chamados/106` | Consultar um chamado e seu histórico |
| POST | `/api/chamados` | Criar um chamado na etapa Novo |
| PATCH | `/api/chamados/106` | Atualizar campos, mover, encerrar ou reabrir |

Exemplo de criação:

```json
{
  "title": "Erro no relatório",
  "description": "O relatório de exemplo saiu em branco.",
  "queue": "Sistemas",
  "priority": "Alta",
  "agent": "Ana"
}
```

O assunto e a descrição são obrigatórios. Os valores padrão são Acessos, Média e Sem responsável. As demais opções estão em `model.js`.

Para encerrar o chamado, use o identificador retornado pelo POST e envie o PATCH com a etapa Resolvido. A versão corresponde à quantidade de eventos no histórico recebido. Um chamado recém-criado tem versão 1.

```json
{ "version": 1, "stage": "Resolvido" }
```

Se outra alteração ocorrer antes da sua, a API devolve 409. Consulte o registro novamente para revisar os dados. A validação devolve 400 para campos inválidos e 404 para um chamado inexistente.

## Código e testes

- `model.js` contém os dados de exemplo, as validações e as regras de histórico compartilhadas pelos dois modos.
- `server.js` implementa a API com HTTP e SQLite do Node.js. Cada linha do banco contém um identificador e um documento JSON. A transação grava a mudança junto com o histórico.
- `app.js` liga os filtros, o formulário e o quadro à API ou ao navegador.
- `index.html` e `style.css` definem a estrutura e o layout adaptável.

Execute `node --test` para testar abertura, movimentação, atualização, validação e conflito de versões com um banco em memória.

**Desafio para a estudante** — adicionar um filtro de chamados sem responsável e prioridade alta. Use o chamado #106 como exemplo. Verifique se a lista muda ao atribuir uma pessoa ao chamado e se o histórico continua íntegro.

**Para uma entrevista** — demonstre uma mudança no quadro, mostre a requisição que a salvou e explique o que acontece quando duas pessoas tentam editar a mesma versão. Registre quais partes você estudou, alterou e testou.
