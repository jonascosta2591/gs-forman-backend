import multer from 'multer';
import sharp from 'sharp';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Configure storage
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, path.join(__dirname, '../uploads'));
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, file.fieldname + '-' + uniqueSuffix + '.webp'); // Always save as WebP
  }
});

// File filter
const fileFilter = (req, file, cb) => {
  const allowedTypes = /jpeg|jpg|png|gif|webp/;
  const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
  const mimetype = allowedTypes.test(file.mimetype);

  if (mimetype && extname) {
    return cb(null, true);
  } else {
    cb(new Error('Only image files are allowed'));
  }
};

// Configure multer
export const upload = multer({
  storage: storage,
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB limit for original files
  },
  fileFilter: fileFilter
});

// Image processing middleware
export const processImage = async (req, res, next) => {
  if (!req.file) {
    return next();
  }

  try {
    const inputPath = req.file.path;
    const outputPath = inputPath; // Overwrite the original file
    
    // Get image dimensions
    const metadata = await sharp(inputPath).metadata();
    
    // Define size constraints
    const MIN_WIDTH = 400;
    const MAX_WIDTH = 800;
    const MIN_HEIGHT = 400;
    const MAX_HEIGHT = 800;
    const QUALITY = 85;

    // Check minimum dimensions
    if (metadata.width < MIN_WIDTH || metadata.height < MIN_HEIGHT) {
      // Delete the uploaded file
      fs.unlinkSync(inputPath);
      return res.status(400).json({ 
        error: `Image must be at least ${MIN_WIDTH}x${MIN_HEIGHT} pixels. Current size: ${metadata.width}x${metadata.height}` 
      });
    }

    // Calculate new dimensions maintaining aspect ratio
    let newWidth = metadata.width;
    let newHeight = metadata.height;

    if (newWidth > MAX_WIDTH) {
      newHeight = Math.round((newHeight * MAX_WIDTH) / newWidth);
      newWidth = MAX_WIDTH;
    }

    if (newHeight > MAX_HEIGHT) {
      newWidth = Math.round((newWidth * MAX_HEIGHT) / newHeight);
      newHeight = MAX_HEIGHT;
    }

    // Process and optimize image
    await sharp(inputPath)
      .resize(newWidth, newHeight, {
        fit: 'inside',
        withoutEnlargement: true
      })
      .webp({ quality: QUALITY })
      .toFile(outputPath + '.tmp');

    // Replace original file with processed one
    fs.unlinkSync(inputPath);
    fs.renameSync(outputPath + '.tmp', outputPath);

    // Update file info
    req.file.size = fs.statSync(outputPath).size;
    req.file.mimetype = 'image/webp';

    next();
  } catch (error) {
    console.error('Image processing error:', error);
    
    // Clean up files on error
    if (req.file && req.file.path && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
    
    return res.status(500).json({ 
      error: 'Error processing image. Please try again with a different image.' 
    });
  }
};