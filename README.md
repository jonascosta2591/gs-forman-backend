# Backend - E-commerce Admin System

## Configuração do Banco de Dados

1. **Instale o PostgreSQL** se ainda não tiver
2. **Crie um banco de dados**:
   ```sql
   CREATE DATABASE ecommerce_db;
   ```

3. **Configure o arquivo .env**:
   ```env
   DATABASE_URL="postgresql://seu_usuario:sua_senha@localhost:5432/ecommerce_db?schema=public"
   JWT_SECRET="sua-chave-secreta-jwt"
   PORT=3001
   NODE_ENV=development
   ```

## Comandos

```bash
# Instalar dependências
npm install

# Gerar cliente Prisma
npm run db:generate

# Aplicar schema ao banco
npm run db:push

# Executar migrações (alternativa ao db:push)
npm run db:migrate

# Abrir Prisma Studio (interface visual do banco)
npm run db:studio

# Iniciar servidor de desenvolvimento
npm run dev

# Iniciar servidor de produção
npm start
```

## Endpoints da API

### Autenticação
- `POST /api/auth/login` - Login do admin
- `POST /api/auth/create-admin` - Criar admin (para setup inicial)
- `GET /api/auth/verify` - Verificar token

### Categorias
- `GET /api/categories` - Listar categorias
- `GET /api/categories/:id` - Buscar categoria por ID
- `POST /api/categories` - Criar categoria (admin)
- `PUT /api/categories/:id` - Atualizar categoria (admin)
- `DELETE /api/categories/:id` - Deletar categoria (admin)

### Produtos
- `GET /api/products` - Listar produtos
- `GET /api/products/:id` - Buscar produto por ID
- `POST /api/products` - Criar produto (admin)
- `PUT /api/products/:id` - Atualizar produto (admin)
- `DELETE /api/products/:id` - Deletar produto (admin)
- `POST /api/products/:id/variants` - Adicionar variante com imagem (admin)
- `PUT /api/products/:id/variants/:variantId` - Atualizar variante (admin)
- `DELETE /api/products/:id/variants/:variantId` - Deletar variante (admin)

## Estrutura do Banco

- **admins**: Usuários administradores
- **categories**: Categorias de produtos
- **products**: Produtos base
- **product_variants**: Variações de cor com imagens dos produtos