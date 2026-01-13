import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Iniciando seed do banco de dados...');

  // Criar admin padrão
  const adminEmail = 'admin@loja.com';
  const adminPassword = 'admin123';
  
  const existingAdmin = await prisma.admin.findUnique({
    where: { email: adminEmail }
  });

  if (!existingAdmin) {
    const hashedPassword = await bcrypt.hash(adminPassword, 10);
    
    const admin = await prisma.admin.create({
      data: {
        email: adminEmail,
        password: hashedPassword,
        name: 'Administrador'
      }
    });
    
    console.log('✅ Admin criado:', admin.email);
  } else {
    console.log('ℹ️  Admin já existe:', existingAdmin.email);
  }

  // Criar categorias de exemplo
  const categories = [
    { name: 'Roupas Masculinas', description: 'Roupas e acessórios masculinos', type: 'clothing' },
    { name: 'Roupas Femininas', description: 'Roupas e acessórios femininos', type: 'clothing' },
    { name: 'Calçados', description: 'Sapatos, tênis e sandálias', type: 'shoes' },
    { name: 'Acessórios', description: 'Bolsas, cintos e acessórios diversos', type: 'accessories' }
  ];

  for (const categoryData of categories) {
    const existingCategory = await prisma.category.findUnique({
      where: { name: categoryData.name }
    });

    if (!existingCategory) {
      const category = await prisma.category.create({
        data: categoryData
      });
      console.log('✅ Categoria criada:', category.name);
    } else {
      console.log('ℹ️  Categoria já existe:', existingCategory.name);
    }
  }

  console.log('🎉 Seed concluído!');
  console.log('');
  console.log('📋 Credenciais do admin:');
  console.log('Email:', adminEmail);
  console.log('Senha:', adminPassword);
}

main()
  .catch((e) => {
    console.error('❌ Erro no seed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });