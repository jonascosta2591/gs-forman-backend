import express from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticateToken } from '../middleware/auth.js';
import { upload, processImage } from '../utils/upload.js';

const router = express.Router();
const prisma = new PrismaClient();

// Get all products
router.get('/', async (req, res) => {
  try {
    const { categoryId, page = 1, limit = 10 } = req.query;
    const skip = (page - 1) * limit;

    const where = categoryId ? { categoryId } : {};

    const products = await prisma.product.findMany({
      where,
      include: {
        category: true,
        variants: {
          include: {
            sizes: true
          }
        }
      },
      skip: parseInt(skip),
      take: parseInt(limit),
      orderBy: { createdAt: 'desc' }
    });

    const total = await prisma.product.count({ where });

    res.json({
      products,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    console.error('Get products error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get product by ID
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const product = await prisma.product.findUnique({
      where: { id },
      include: {
        category: true,
        variants: {
          include: {
            sizes: true
          }
        }
      }
    });

    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }

    res.json(product);
  } catch (error) {
    console.error('Get product error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Create product (admin only)
router.post('/', authenticateToken, async (req, res) => {
  try {
    const { name, description, basePrice, stock, categoryId } = req.body;

    if (!name || !basePrice || !categoryId) {
      return res.status(400).json({ 
        error: 'Name, base price, and category are required' 
      });
    }

    // Verify category exists
    const category = await prisma.category.findUnique({
      where: { id: categoryId }
    });

    if (!category) {
      return res.status(400).json({ error: 'Category not found' });
    }

    const product = await prisma.product.create({
      data: {
        name,
        description,
        basePrice: parseFloat(basePrice),
        stock: parseInt(stock) || 0,
        categoryId
      },
      include: {
        category: true,
        variants: {
          include: {
            sizes: true
          }
        }
      }
    });

    res.status(201).json(product);
  } catch (error) {
    console.error('Create product error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update product (admin only)
router.put('/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description, basePrice, stock, categoryId } = req.body;

    // Verify category exists if provided
    if (categoryId) {
      const category = await prisma.category.findUnique({
        where: { id: categoryId }
      });

      if (!category) {
        return res.status(400).json({ error: 'Category not found' });
      }
    }

    const updateData = {};
    if (name !== undefined) updateData.name = name;
    if (description !== undefined) updateData.description = description;
    if (basePrice !== undefined) updateData.basePrice = parseFloat(basePrice);
    if (stock !== undefined) updateData.stock = parseInt(stock);
    if (categoryId !== undefined) updateData.categoryId = categoryId;

    const product = await prisma.product.update({
      where: { id },
      data: updateData,
      include: {
        category: true,
        variants: {
          include: {
            sizes: true
          }
        }
      }
    });

    res.json(product);
  } catch (error) {
    if (error.code === 'P2025') {
      return res.status(404).json({ error: 'Product not found' });
    }
    console.error('Update product error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Delete product (admin only)
router.delete('/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;

    await prisma.product.delete({
      where: { id }
    });

    res.json({ message: 'Product deleted successfully' });
  } catch (error) {
    if (error.code === 'P2025') {
      return res.status(404).json({ error: 'Product not found' });
    }
    console.error('Delete product error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Add product variant with image
router.post('/:id/variants', authenticateToken, upload.single('image'), processImage, async (req, res) => {
  try {
    const { id } = req.params;
    const { color, stock } = req.body;

    if (!color) {
      return res.status(400).json({ error: 'Color is required' });
    }

    if (!req.file) {
      return res.status(400).json({ error: 'Image is required' });
    }

    // Verify product exists
    const product = await prisma.product.findUnique({
      where: { id }
    });

    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }

    const imageUrl = `/uploads/${req.file.filename}`;

    const variant = await prisma.productVariant.create({
      data: {
        productId: id,
        color,
        imageUrl,
        stock: parseInt(stock) || 0
      }
    });

    res.status(201).json(variant);
  } catch (error) {
    if (error.code === 'P2002') {
      return res.status(400).json({ 
        error: 'A variant with this color already exists for this product' 
      });
    }
    console.error('Create variant error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update product variant
router.put('/:id/variants/:variantId', authenticateToken, upload.single('image'), processImage, async (req, res) => {
  try {
    const { id, variantId } = req.params;
    const { color, stock } = req.body;

    const updateData = {};
    if (color !== undefined) updateData.color = color;
    if (stock !== undefined) updateData.stock = parseInt(stock);
    if (req.file) updateData.imageUrl = `/uploads/${req.file.filename}`;

    const variant = await prisma.productVariant.update({
      where: { 
        id: variantId,
        productId: id 
      },
      data: updateData
    });

    res.json(variant);
  } catch (error) {
    if (error.code === 'P2025') {
      return res.status(404).json({ error: 'Variant not found' });
    }
    if (error.code === 'P2002') {
      return res.status(400).json({ 
        error: 'A variant with this color already exists for this product' 
      });
    }
    console.error('Update variant error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Delete product variant
router.delete('/:id/variants/:variantId', authenticateToken, async (req, res) => {
  try {
    const { id, variantId } = req.params;

    await prisma.productVariant.delete({
      where: { 
        id: variantId,
        productId: id 
      }
    });

    res.json({ message: 'Variant deleted successfully' });
  } catch (error) {
    if (error.code === 'P2025') {
      return res.status(404).json({ error: 'Variant not found' });
    }
    console.error('Delete variant error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
// Add variant size
router.post('/:id/variants/:variantId/sizes', authenticateToken, async (req, res) => {
  try {
    const { id, variantId } = req.params;
    const { size, stock } = req.body;

    if (!size) {
      return res.status(400).json({ error: 'Size is required' });
    }

    // Verify variant exists and belongs to product
    const variant = await prisma.productVariant.findUnique({
      where: { 
        id: variantId,
        productId: id 
      }
    });

    if (!variant) {
      return res.status(404).json({ error: 'Variant not found' });
    }

    const variantSize = await prisma.variantSize.create({
      data: {
        variantId,
        size,
        stock: parseInt(stock) || 0
      }
    });

    res.status(201).json(variantSize);
  } catch (error) {
    if (error.code === 'P2002') {
      return res.status(400).json({ 
        error: 'This size already exists for this variant' 
      });
    }
    console.error('Create variant size error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update variant size
router.put('/:id/variants/:variantId/sizes/:sizeId', authenticateToken, async (req, res) => {
  try {
    const { id, variantId, sizeId } = req.params;
    const { size, stock } = req.body;

    const updateData = {};
    if (size !== undefined) updateData.size = size;
    if (stock !== undefined) updateData.stock = parseInt(stock);

    const variantSize = await prisma.variantSize.update({
      where: { 
        id: sizeId,
        variantId: variantId
      },
      data: updateData
    });

    res.json(variantSize);
  } catch (error) {
    if (error.code === 'P2025') {
      return res.status(404).json({ error: 'Size not found' });
    }
    if (error.code === 'P2002') {
      return res.status(400).json({ 
        error: 'This size already exists for this variant' 
      });
    }
    console.error('Update variant size error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Delete variant size
router.delete('/:id/variants/:variantId/sizes/:sizeId', authenticateToken, async (req, res) => {
  try {
    const { id, variantId, sizeId } = req.params;

    await prisma.variantSize.delete({
      where: { 
        id: sizeId,
        variantId: variantId
      }
    });

    res.json({ message: 'Size deleted successfully' });
  } catch (error) {
    if (error.code === 'P2025') {
      return res.status(404).json({ error: 'Size not found' });
    }
    console.error('Delete variant size error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});