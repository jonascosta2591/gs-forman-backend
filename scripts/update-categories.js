import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('🔄 Atualizando categorias existentes...');

  // Mapear nomes de categorias para tipos
  const categoryTypes = {
    'Roupas Masculinas': 'clothing',
    'Roupas Femininas': 'clothing',
    'Calçados': 'shoes',
    'Acessórios': 'accessories'
  };

  // Buscar todas as categorias
  const categories = await prisma.category.findMany();

  for (const category of categories) {
    const type = categoryTypes[category.name] || 'clothing';
    
    await prisma.category.update({
      where: { id: category.id },
      data: { type }
    });
    
    console.log(`✅ Categoria "${category.name}" atualizada para tipo "${type}"`);
  }

  console.log('🎉 Atualização concluída!');
}

main()
  .catch((e) => {
    console.error('❌ Erro na atualização:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });