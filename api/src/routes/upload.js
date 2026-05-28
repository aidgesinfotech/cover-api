import { Router } from 'express';
import multer from 'multer';
import { requireAdmin } from '../middleware/auth.js';
import * as fileuploadController from '../controllers/fileuploadController.js';

const router = Router();

/** Same multer setup as demo-api/routes/fileuploadRoutes.js */
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

router.post('/upload', requireAdmin, upload.single('file'), fileuploadController.uploadFile);
router.delete('/deleteFile/:fileId', requireAdmin, fileuploadController.deleteFile);
router.post('/getFilesByPath', requireAdmin, fileuploadController.getFilesByPath);

export default router;
