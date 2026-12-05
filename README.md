# ⚜ Em busca do WebDeveloper Perdido — Pré-cadastro Beta

Aplicação web (SPA) com tema de **RPG medieval sombrio**, detalhes dourados e neon, para o **pré-cadastro e a criação de personagens** da beta fechada de um jogo online.

Feita só com **HTML, CSS e JavaScript puro**: sem frameworks, sem dependências e sem etapa de build. Funciona direto no GitHub Pages.

## ✨ Funcionalidades

### Conta
- **Cadastro** com validação de campos vazios, formato de e-mail, senha mínima (4 caracteres) e bloqueio de e-mail duplicado.
- **Login** com mensagem de erro clara para credenciais incorretas.
- Sessão persistente (ao recarregar a página, o usuário continua logado) e botão **Sair**.
- Senhas armazenadas como hash SHA-256 (veja *Limitações*).

### Lobby: Meus Personagens
- Lista todos os heróis da conta em cards com **visual (ilustração)**, **nome**, **gênero · raça · classe** e selo de **Nível**.
- Botão **+ Criar Novo Personagem**, sem limite de heróis por conta.
- Clicar em um card abre a ficha completa do personagem.

### Criador de personagem (5 passos)
1. **Gênero:** Masculino ou Feminino
2. **Raça:** Anão, Humano ou Elfo
3. **Classe:** Arqueiro, Mago ou Guerreiro
4. **Visual:** 3 opções únicas para cada combinação (18 combinações × 3 = **54 visuais**), com ilustração SVG gerada por código, paleta própria, nome e descrição de armadura
5. **Nome do herói:** obrigatório, de 2 a 20 caracteres

O botão **Finalizar** só é habilitado quando os 5 passos estão preenchidos. A barra de progresso e os indicadores mostram o andamento.

### Sistema de níveis e personagens imutáveis
- Todo personagem nasce no **Nível 1**.
- Depois de finalizado, o personagem fica salvo de forma permanente e **sem edição**: a interface não oferece nenhuma forma de alterar nome, raça, classe, gênero ou visual.

### Confirmação e lançamento
- **Modal** informando que a Key da beta será enviada ao e-mail da conta.
- Tela final com a ficha do herói e, ao carregar, **pop-up de lançamento** com **contagem regressiva em tempo real** até o próximo dia 6.

## 🛠️ Tecnologias

| Camada | Uso |
|---|---|
| HTML5 | Estrutura semântica e acessível (`role`, `aria-*`) |
| CSS3 | Variáveis, Grid/Flexbox, animações, `prefers-reduced-motion`, layout responsivo |
| JavaScript (ES6+) | SPA, `localStorage`, Web Crypto API, geração de SVG |
| Google Fonts | Cinzel (títulos) e Inter (texto) |

## 📁 Estrutura

```
.
├── index.html   # Estrutura das telas e modais
├── style.css    # Tema, animações e responsividade
├── script.js    # Lógica: contas, lobby, criador, modais e contagem regressiva
└── README.md
```

## 🚀 Como rodar localmente

Não precisa instalar nada.

**Opção 1:** abra o `index.html` com um duplo clique no navegador.

**Opção 2 (recomendada):** sirva a pasta com um servidor local.

```bash
# Python
python -m http.server 8000

# ou Node.js
npx serve .
```

Depois acesse `http://localhost:8000`.

## 🌐 Publicação (GitHub Pages)

Em *Settings → Pages*, escolha *Deploy from a branch*, branch `main`, pasta `/ (root)`. O site fica em `https://SEU-USUARIO.github.io/NOME-DO-REPOSITORIO/`.

## 💾 Dados no `localStorage`

| Chave | Conteúdo |
|---|---|
| `valdrath_users` | `{ "email": { email, hash, characters: [ { id, name, g, r, c, v, level, visualName, desc, createdAt } ] } }` |
| `valdrath_session` | E-mail do usuário logado |

Para resetar tudo, limpe o armazenamento do site nas ferramentas do navegador.

## ⚙️ Personalização rápida

- **Data do lançamento:** função `nextLaunch()` em `script.js`. Hoje ela calcula o próximo dia 6 às 00h00, no horário do navegador.
- **Cores do tema:** variáveis em `:root` no `style.css`.
- **Nomes e descrições dos visuais:** objetos `NAMES`, `ARM`, `TONE` e `GEAR` em `script.js`.
- **Paletas dos visuais:** array `PAL` em `script.js`.

## ⚠️ Limitações

Este projeto é um **protótipo front-end**. Todos os dados ficam no navegador do usuário:

- As contas **não são compartilhadas** entre dispositivos ou navegadores.
- O hash da senha **não substitui** uma autenticação de servidor.
- O e-mail com a Key da beta **não é enviado de verdade**. Isso exigiria um backend.

## 📄 Licença

Defina a licença do seu projeto (por exemplo, MIT) ao publicar.
