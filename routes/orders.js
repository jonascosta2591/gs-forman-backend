import express from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();
const prisma = new PrismaClient();

// Função para gerar número do pedido
const generateOrderNumber = async () => {
  const today = new Date();
  const year = today.getFullYear().toString().slice(-2);
  const month = (today.getMonth() + 1).toString().padStart(2, '0');
  const day = today.getDate().toString().padStart(2, '0');
  
  const prefix = `${year}${month}${day}`;
  
  // Buscar o último pedido do dia
  const lastOrder = await prisma.order.findFirst({
    where: {
      orderNumber: {
        startsWith: prefix
      }
    },
    orderBy: {
      orderNumber: 'desc'
    }
  });
  
  let sequence = 1;
  if (lastOrder) {
    const lastSequence = parseInt(lastOrder.orderNumber.slice(-3));
    sequence = lastSequence + 1;
  }
  
  return `${prefix}${sequence.toString().padStart(3, '0')}`;
};

// Criar pedido
router.post('/', async (req, res) => {
  try {
    const {
      customerName,
      customerEmail,
      customerPhone,
      address,
      addressNumber,
      complement,
      neighborhood,
      city,
      state,
      zipCode,
      items,
      subtotal,
      shippingCost = 14.00,
      discount = 0.00
    } = req.body;

    // Validações básicas
    if (!customerName || !customerPhone || !address || !addressNumber || 
        !neighborhood || !city || !state || !zipCode || !items || items.length === 0) {
      return res.status(400).json({ error: 'Dados obrigatórios não fornecidos' });
    }

    // Gerar número do pedido
    const orderNumber = await generateOrderNumber();
    
    // Calcular total
    const total = parseFloat(subtotal) + parseFloat(shippingCost) - parseFloat(discount);

    // Criar pedido com itens
    const order = await prisma.order.create({
      data: {
        orderNumber,
        customerName,
        customerEmail,
        customerPhone,
        address,
        addressNumber,
        complement,
        neighborhood,
        city,
        state,
        zipCode,
        subtotal: parseFloat(subtotal),
        shippingCost: parseFloat(shippingCost),
        discount: parseFloat(discount),
        total,
        items: {
          create: items.map(item => ({
            productId: item.productId,
            productName: item.productName,
            variantId: item.variantId,
            variantColor: item.variantColor,
            variantImage: item.variantImage,
            sizeId: item.sizeId,
            sizeName: item.sizeName,
            quantity: item.quantity,
            unitPrice: parseFloat(item.unitPrice),
            totalPrice: parseFloat(item.unitPrice) * item.quantity
          }))
        }
      },
      include: {
        items: true
      }
    });

    res.status(201).json(order);
  } catch (error) {
    console.error('Create order error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Listar pedidos (admin)
router.get('/', authenticateToken, async (req, res) => {
  try {
    const { page = 1, limit = 10, status } = req.query;
    const skip = (page - 1) * limit;

    const where = status ? { status } : {};

    const orders = await prisma.order.findMany({
      where,
      include: {
        items: true,
        _count: {
          select: { items: true }
        }
      },
      skip: parseInt(skip),
      take: parseInt(limit),
      orderBy: { createdAt: 'desc' }
    });

    const total = await prisma.order.count({ where });

    res.json({
      orders,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    console.error('Get orders error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Buscar pedido por ID
router.get('/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;

    const order = await prisma.order.findUnique({
      where: { id },
      include: {
        items: true
      }
    });

    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    res.json(order);
  } catch (error) {
    console.error('Get order error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Buscar pedido por número (público - para WhatsApp)
router.get('/number/:orderNumber', async (req, res) => {
  try {
    const { orderNumber } = req.params;

    const order = await prisma.order.findUnique({
      where: { orderNumber },
      include: {
        items: true
      }
    });

    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    res.json(order);
  } catch (error) {
    console.error('Get order by number error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Atualizar status do pedido (admin)
router.patch('/:id/status', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const validStatuses = ['pending', 'confirmed', 'paid', 'shipped', 'delivered', 'cancelled'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ error: 'Invalid status' });
    }

    const order = await prisma.order.update({
      where: { id },
      data: { status },
      include: {
        items: true
      }
    });

    res.json(order);
  } catch (error) {
    if (error.code === 'P2025') {
      return res.status(404).json({ error: 'Order not found' });
    }
    console.error('Update order status error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Deletar pedido (admin)
router.delete('/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;

    // Verificar se o pedido existe
    const existingOrder = await prisma.order.findUnique({
      where: { id },
      include: {
        items: true
      }
    });

    if (!existingOrder) {
      return res.status(404).json({ error: 'Order not found' });
    }

    // Deletar pedido (os itens serão deletados automaticamente devido ao onDelete: Cascade)
    await prisma.order.delete({
      where: { id }
    });

    res.json({ 
      message: 'Order deleted successfully',
      deletedOrder: {
        id: existingOrder.id,
        orderNumber: existingOrder.orderNumber,
        customerName: existingOrder.customerName
      }
    });
  } catch (error) {
    if (error.code === 'P2025') {
      return res.status(404).json({ error: 'Order not found' });
    }
    console.error('Delete order error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;