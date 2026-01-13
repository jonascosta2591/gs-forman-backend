import express from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();
const prisma = new PrismaClient();

// Criar avaliação (público)
router.post('/', async (req, res) => {
  try {
    const { orderId, productId, customerName, customerEmail, rating, comment } = req.body;

    // Validações
    if (!orderId || !productId || !customerName || !rating) {
      return res.status(400).json({ error: 'Dados obrigatórios não fornecidos' });
    }

    if (rating < 1 || rating > 5) {
      return res.status(400).json({ error: 'Avaliação deve ser entre 1 e 5 estrelas' });
    }

    // Verificar se o pedido existe e está entregue
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        items: {
          where: { productId }
        }
      }
    });

    if (!order) {
      return res.status(404).json({ error: 'Pedido não encontrado' });
    }

    if (order.status !== 'delivered') {
      return res.status(400).json({ error: 'Só é possível avaliar pedidos entregues' });
    }

    if (order.items.length === 0) {
      return res.status(400).json({ error: 'Produto não encontrado neste pedido' });
    }

    // Verificar se já existe avaliação para este pedido/produto
    const existingReview = await prisma.review.findUnique({
      where: {
        orderId_productId: {
          orderId,
          productId
        }
      }
    });

    if (existingReview) {
      return res.status(400).json({ error: 'Já existe uma avaliação para este produto neste pedido' });
    }

    // Criar avaliação
    const review = await prisma.review.create({
      data: {
        orderId,
        productId,
        customerName,
        customerEmail,
        rating: parseInt(rating),
        comment,
        status: 'pending'
      },
      include: {
        product: true,
        order: true
      }
    });

    res.status(201).json(review);
  } catch (error) {
    console.error('Create review error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Listar avaliações aprovadas de um produto (público)
router.get('/product/:productId', async (req, res) => {
  try {
    const { productId } = req.params;

    const reviews = await prisma.review.findMany({
      where: {
        productId,
        status: 'approved'
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        customerName: true,
        rating: true,
        comment: true,
        createdAt: true
      }
    });

    // Calcular estatísticas
    const totalReviews = reviews.length;
    const averageRating = totalReviews > 0 
      ? reviews.reduce((sum, review) => sum + review.rating, 0) / totalReviews 
      : 0;

    const ratingDistribution = {
      5: reviews.filter(r => r.rating === 5).length,
      4: reviews.filter(r => r.rating === 4).length,
      3: reviews.filter(r => r.rating === 3).length,
      2: reviews.filter(r => r.rating === 2).length,
      1: reviews.filter(r => r.rating === 1).length
    };

    res.json({
      reviews,
      stats: {
        totalReviews,
        averageRating: Math.round(averageRating * 10) / 10,
        ratingDistribution
      }
    });
  } catch (error) {
    console.error('Get product reviews error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Listar todas as avaliações para moderação (admin)
router.get('/admin', authenticateToken, async (req, res) => {
  try {
    const { status = 'pending', page = 1, limit = 10 } = req.query;
    const skip = (page - 1) * limit;

    const where = status === 'all' ? {} : { status };

    const reviews = await prisma.review.findMany({
      where,
      include: {
        product: {
          select: {
            id: true,
            name: true
          }
        },
        order: {
          select: {
            id: true,
            orderNumber: true
          }
        }
      },
      skip: parseInt(skip),
      take: parseInt(limit),
      orderBy: { createdAt: 'desc' }
    });

    const total = await prisma.review.count({ where });

    res.json({
      reviews,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    console.error('Get admin reviews error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Atualizar status da avaliação (admin)
router.patch('/:id/status', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const validStatuses = ['pending', 'approved', 'rejected'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ error: 'Status inválido' });
    }

    const review = await prisma.review.update({
      where: { id },
      data: { status },
      include: {
        product: {
          select: {
            id: true,
            name: true
          }
        },
        order: {
          select: {
            id: true,
            orderNumber: true
          }
        }
      }
    });

    res.json(review);
  } catch (error) {
    if (error.code === 'P2025') {
      return res.status(404).json({ error: 'Avaliação não encontrada' });
    }
    console.error('Update review status error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Deletar avaliação (admin)
router.delete('/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;

    const review = await prisma.review.findUnique({
      where: { id },
      include: {
        product: { select: { name: true } },
        order: { select: { orderNumber: true } }
      }
    });

    if (!review) {
      return res.status(404).json({ error: 'Avaliação não encontrada' });
    }

    await prisma.review.delete({
      where: { id }
    });

    res.json({ 
      message: 'Avaliação excluída com sucesso',
      deletedReview: {
        id: review.id,
        customerName: review.customerName,
        productName: review.product.name,
        orderNumber: review.order.orderNumber
      }
    });
  } catch (error) {
    if (error.code === 'P2025') {
      return res.status(404).json({ error: 'Avaliação não encontrada' });
    }
    console.error('Delete review error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Verificar se cliente pode avaliar um pedido
router.get('/can-review/:orderId', async (req, res) => {
  try {
    const { orderId } = req.params;

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        items: true,
        reviews: {
          select: {
            productId: true
          }
        }
      }
    });

    if (!order) {
      return res.status(404).json({ error: 'Pedido não encontrado' });
    }

    if (order.status !== 'delivered') {
      return res.status(400).json({ 
        error: 'Pedido ainda não foi entregue',
        canReview: false
      });
    }

    // Produtos que podem ser avaliados (não foram avaliados ainda)
    const reviewedProductIds = order.reviews.map(r => r.productId);
    const productsToReview = order.items
      .filter(item => !reviewedProductIds.includes(item.productId))
      .map(item => ({
        productId: item.productId,
        productName: item.productName,
        variantColor: item.variantColor,
        variantImage: item.variantImage
      }));

    res.json({
      canReview: productsToReview.length > 0,
      order: {
        id: order.id,
        orderNumber: order.orderNumber,
        customerName: order.customerName,
        customerEmail: order.customerEmail
      },
      productsToReview
    });
  } catch (error) {
    console.error('Can review error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;