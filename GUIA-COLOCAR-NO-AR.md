# Como colocar a plataforma da Prof.ª Hellen no ar (grátis)

Este guia é para quem **não é programador**. Siga na ordem. Leva cerca de 1 hora na primeira vez.

Você vai usar dois serviços gratuitos:

- **GitHub Pages**: deixa o site no ar (o endereço que os alunos acessam).
- **Supabase**: guarda logins, redações, notas, aulas, arquivos e envia as notificações.

> **Antes de tudo: veja funcionando.** Abra o arquivo `index.html` publicado (passo 1) **sem** preencher nada: ele abre no *modo demonstração*, com alunos de exemplo. Use `aluno@demo.com` ou `professora@demo.com`, senha `demo`.

---

## Passo 1. Publicar o site no GitHub Pages

1. Descompacte o arquivo `.zip` no seu computador. Vai aparecer a pasta **plataforma**.
2. Entre em <https://github.com> com a sua conta.
3. Clique no **+** (canto de cima, à direita) → **New repository**.
4. Em *Repository name* escreva, por exemplo, `tutoria-redacao`. Marque **Public**. Clique em **Create repository**.
5. Na página que abrir, clique no link **uploading an existing file**.
6. Abra a pasta **plataforma** no seu computador, selecione **tudo que está dentro dela** (as pastas `css`, `js`, `img`, `arquivos`, `supabase` e os arquivos `index.html`, `sw.js` etc.) e arraste para a página do GitHub.
   - Importante: o `index.html` precisa ficar na “raiz”, e não dentro de uma pasta.
7. Espere subir tudo e clique em **Commit changes**.
8. Vá em **Settings** (engrenagem do repositório) → **Pages** (menu da esquerda).
9. Em *Branch*, escolha **main** e **/ (root)** → **Save**.
10. Espere 1 a 2 minutos e recarregue a página. Aparece o endereço do site, algo como
    `https://seu-usuario.github.io/tutoria-redacao/`. **Anote esse endereço.**

Abra o endereço: a plataforma já funciona em modo demonstração.

---

## Passo 2. Criar o projeto no Supabase

1. Entre em <https://supabase.com> → **Start your project** (você já conectou o GitHub, então é só entrar com ele).
2. Clique em **New project**.
   - *Name*: `tutoria-redacao`
   - *Database password*: crie uma senha forte e **guarde** (não vai precisar no dia a dia).
   - *Region*: **South America (São Paulo)**.
   - Plano: **Free**.
3. Clique em **Create new project** e espere uns 2 minutos.

> Você conectou o GitHub ao Supabase: isso serve para entrar na conta. Não é preciso ligar o repositório ao Supabase. Os passos abaixo (copiar e colar) são o caminho mais simples.

### 2.1 Criar o banco de dados

1. No menu da esquerda, clique em **SQL Editor** → **New query**.
2. No seu computador, abra o arquivo `supabase/01-banco-de-dados.sql` com o Bloco de Notas, **copie tudo** e cole no SQL Editor.
3. Clique em **Run**. Deve aparecer “Success”. (Se rodar de novo depois, não tem problema.)

### 2.2 Fechar o cadastro público (só a professora cria alunos)

1. Menu **Authentication** → **Sign In / Providers** (ou *Settings*).
2. Desligue **Allow new users to sign up** → **Save**.

### 2.3 Informar o endereço do site

1. **Authentication** → **URL Configuration**.
2. Em **Site URL**, cole o endereço do passo 1 (ex.: `https://seu-usuario.github.io/tutoria-redacao/`).
3. Em **Redirect URLs**, clique **Add URL** e cole o mesmo endereço. **Save**.

### 2.4 Criar o login da professora

1. **Authentication** → **Users** → **Add user** → **Create new user**.
2. Coloque o e-mail e uma senha da Hellen. Marque **Auto Confirm User**. Clique em **Create user**.
3. Volte ao **SQL Editor** → **New query**, cole o texto abaixo **trocando o e-mail** e clique em **Run**:

```sql
update perfis set papel = 'professora', plano = null, nome = 'Hellen Ferreira'
where email = 'EMAIL-DA-HELLEN@exemplo.com';
```

---

## Passo 3. Ligar o site ao Supabase

1. No Supabase, vá em **Project Settings** (engrenagem) → **API Keys** (e também **Data API** para ver a URL).
2. Copie:
   - a **Project URL** (algo como `https://abcdxyz.supabase.co`);
   - a chave **publishable** (começa com `sb_publishable_…`). Se o seu painel mostrar a chave **anon public**, pode usar ela.
   - **Nunca** use a chave *secret* / *service_role* no site.
3. No GitHub, abra o seu repositório → pasta `js` → arquivo `config.js` → clique no lápis (**Edit**).
4. Troque:
   - `https://SEU-PROJETO.supabase.co` pela sua Project URL;
   - `COLE-AQUI-A-CHAVE-ANON-PUBLIC` pela chave publishable.
5. Clique em **Commit changes**.
6. No **SQL Editor** do Supabase, rode também (com a sua URL):

```sql
update config set valor = 'https://abcdxyz.supabase.co' where chave = 'url_projeto';
```

Pronto: espere 1 minuto, abra o site e entre com o login da Hellen.

---

## Passo 4. Funções automáticas (criar alunos e enviar notificações)

### 4.1 Função “gerenciar-alunos” (para o botão “+ Novo aluno”)

1. No Supabase: **Edge Functions** → **Deploy a new function** → **Via Editor**.
2. Nome da função: `gerenciar-alunos` (exatamente assim).
3. Apague o código de exemplo e cole todo o conteúdo do arquivo `supabase/funcoes/gerenciar-alunos/index.ts`.
4. Clique em **Deploy function**.
5. Abra a função → **Details** (ou *Settings*) → **desligue “Verify JWT”** (a própria função já confere se quem chamou é a professora) → **Save**.

### 4.2 Chaves das notificações

1. Abra no navegador o endereço do seu site + `gerar-chaves.html`
   (ex.: `https://seu-usuario.github.io/tutoria-redacao/gerar-chaves.html`).
2. Clique em **Gerar chaves**. Aparecem a **chave pública** e a **chave privada**.
3. No GitHub, edite de novo `js/config.js` e troque `COLE-AQUI-A-CHAVE-PUBLICA` pela **chave pública**. Commit.
4. No Supabase: **Edge Functions** → **Secrets** → adicione três segredos:
   - `VAPID_PUBLIC_KEY` = chave pública
   - `VAPID_PRIVATE_KEY` = chave privada (**só aqui**, nunca no GitHub)
   - `VAPID_EMAIL` = um e-mail de contato da professora

### 4.3 Função “enviar-push”

1. **Edge Functions** → **Deploy a new function** → **Via Editor**, nome `enviar-push`.
2. Cole o conteúdo de `supabase/funcoes/enviar-push/index.ts` → **Deploy function**.
3. Desligue **Verify JWT** nesta função também → **Save**.

Pronto! Agora as notificações chegam no celular quando: um tema é publicado, a redação é corrigida (com a nota e a variação), a aula vai começar (1 hora antes), a aula é marcada como dada e o aluno confirma presença.

---

## Uso no dia a dia

- **Cadastrar aluno**: Painel → **+ Novo aluno**. Escolha o plano, o dia e o horário. A plataforma cria o login e monta a agenda sozinha (semanal toda semana; pacote só na 4ª semana do mês). Copie a mensagem pronta e mande para o aluno no WhatsApp.
- **Publicar o tema da semana**: menu **Temas da semana** → **+ Publicar tema**.
- **Corrigir**: **Redações para corrigir** → **Corrigir** → anexe a correção → nota → **Devolver ao aluno**. A nota entra sozinha na planilha de evolução do aluno.
- **Aulas**: em **Aulas de hoje**, clique **Marcar aula dada**; o aluno recebe o pedido para confirmar presença. Para remarcar, abra a **Agenda semanal**, toque na aula e mude a data (ela vira “Remarcada” e o aluno é avisado).
- **Relatório do mês**: **Relatório mensal** → **Exportar PDF** ou **Exportar planilha** (abre no Excel/Google Planilhas).
- **Materiais e cartilha**: menu **Materiais e cartilha** → **+ Adicionar material** (marque “cartilha” para o arquivo principal).

### Celular (alunos e professora)

- **Android (Chrome)**: abra o site → menu ⋮ → **Instalar app** ou **Adicionar à tela inicial**. Depois toque em **Ativar notificações**.
- **iPhone**: abra no **Safari** → botão **Compartilhar** → **Adicionar à Tela de Início**. Abra pelo ícone do foguete e toque em **Ativar notificações** (no iPhone só funciona pelo ícone).

### Trocar a foto da Hellen

Substitua, no GitHub, os arquivos `img/professora.jpg` (foto da tela de login) e `img/professora-rosto.jpg` (foto redonda da sala do aluno), com os mesmos nomes.

---

## Limites do plano grátis (bom saber)

- O Supabase grátis **pausa o projeto depois de 7 dias sem nenhum acesso**. Com aulas toda semana isso não acontece; se pausar, entre no painel do Supabase e clique em **Restore**.
- Espaço grátis para arquivos: **1 GB**. As fotos das redações são reduzidas automaticamente para caber bastante coisa. Se um dia encher, apague correções antigas.
- Nada aqui gera cobrança: não informe cartão de crédito em nenhum dos serviços.

## Se algo der errado

- **“Não foi possível conectar”**: confira a Project URL e a chave em `js/config.js`.
- **Login da professora entra como aluno**: rode de novo o comando do passo 2.4 com o e-mail certo.
- **“+ Novo aluno” dá erro**: confira se a função `gerenciar-alunos` existe, com esse nome, e se o “Verify JWT” está desligado.
- **Notificação não chega**: confira os 3 segredos do passo 4.2, a função `enviar-push` e o comando `update config…` do passo 3.
- **O site não mudou depois de editar**: espere 1–2 minutos e recarregue (no celular, feche e abra o app).
