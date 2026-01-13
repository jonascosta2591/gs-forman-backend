import express from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();
const prisma = new PrismaClient();

// Configurações padrão
const defaultSettings = [
  {
    key: 'whatsapp_number',
    value: '5581989856568',
    description: 'Número do WhatsApp para receber pedidos (formato: 5581999999999)'
  },
  {
    key: 'store_name',
    value: 'Minha Loja',
    description: 'Nome da loja'
  },
  {
    key: 'shipping_cost',
    value: '14.00',
    description: 'Valor padrão do frete'
  },
  {
    key: 'pix_discount',
    value: '10',
    description: 'Percentual de desconto no PIX'
  }
];

// Inicializar configurações padrão
const initializeSettings = async () => {
  for (const setting of defaultSettings) {
    const existing = await prisma.settings.findUnique({
      where: { key: setting.key }
    });
    
    if (!existing) {
      await prisma.settings.create({
        data: setting
      });
    }
  }
};

// Buscar todas as configurações (admin)
router.get('/', authenticateToken, async (req, res) => {
  try {
    await initializeSettings();
    
    const settings = await prisma.settings.findMany({
      orderBy: { key: 'asc' }
    });

    res.json(settings);
  } catch (error) {
    console.error('Get settings error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Buscar configuração específica (público)
router.get('/:key', async (req, res) => {
  try {
    const { key } = req.params;
    
    const setting = await prisma.settings.findUnique({
      where: { key }
    });

    if (!setting) {
      // Se não existe, criar com valor padrão
      const defaultSetting = defaultSettings.find(s => s.key === key);
      if (defaultSetting) {
        const newSetting = await prisma.settings.create({
          data: defaultSetting
        });
        return res.json(newSetting);
      }
      return res.status(404).json({ error: 'Setting not found' });
    }

    res.json(setting);
  } catch (error) {
    console.error('Get setting error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Atualizar configuração (admin)
router.put('/:key', authenticateToken, async (req, res) => {
  try {
    const { key } = req.params;
    const { value } = req.body;

    if (!value) {
      return res.status(400).json({ error: 'Value is required' });
    }

    const setting = await prisma.settings.upsert({
      where: { key },
      update: { value },
      create: {
        key,
        value,
        description: defaultSettings.find(s => s.key === key)?.description || ''
      }
    });

    res.json(setting);
  } catch (error) {
    console.error('Update setting error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Atualizar múltiplas configurações (admin)
router.put('/', authenticateToken, async (req, res) => {
  try {
    const { settings } = req.body;

    if (!settings || !Array.isArray(settings)) {
      return res.status(400).json({ error: 'Settings array is required' });
    }

    const updatedSettings = [];

    for (const { key, value } of settings) {
      const setting = await prisma.settings.upsert({
        where: { key },
        update: { value },
        create: {
          key,
          value,
          description: defaultSettings.find(s => s.key === key)?.description || ''
        }
      });
      updatedSettings.push(setting);
    }

    res.json(updatedSettings);
  } catch (error) {
    console.error('Update settings error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;