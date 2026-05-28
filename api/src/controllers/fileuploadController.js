import { query } from '../config/db.js';
import { uploadToFtp, deleteFromFtp } from '../services/fileUpload.js';

function filePayload(name, type, url) {
  return { name, type, url };
}

/** POST /api/file/upload — same as demo-api */
export async function uploadFile(req, res) {
  try {
    if (!req.file || !req.body.dirName) {
      return res.status(400).json({ message: 'No file or directory name provided' });
    }

    const { fileName, fileUrl, directoryName, mimeType } = await uploadToFtp(
      req.file,
      req.body.dirName
    );

    const fileDetails = filePayload(fileName, mimeType, fileUrl);

    const result = await query(
      'INSERT INTO files (url, directory, file_name, mime_type) VALUES (?, ?, ?, ?)',
      [fileUrl, directoryName, fileName, mimeType]
    );

    const fileId = result.insertId;

    res.status(200).json({
      success: true,
      message: 'File uploaded successfully',
      file: fileDetails,
      fileId,
      data: { url: fileUrl, fileName, directory: directoryName },
    });
  } catch (err) {
    console.error('uploadFile:', err);
    res.status(500).json({
      success: false,
      message: 'FTP Upload Failed',
      error: err.message,
    });
  }
}

/** DELETE /api/file/deleteFile/:fileId */
export async function deleteFile(req, res) {
  const { fileId } = req.params;

  if (!fileId) {
    return res.status(400).json({ message: 'File ID is required' });
  }

  try {
    const rows = await query('SELECT * FROM files WHERE id = ? LIMIT 1', [fileId]);
    if (!rows[0]) {
      return res.status(404).json({ message: 'Image not found' });
    }

    try {
      await deleteFromFtp(rows[0].url);
    } catch (ftpErr) {
      console.warn('FTP delete skipped:', ftpErr.message);
    }

    await query('DELETE FROM files WHERE id = ?', [fileId]);
    res.status(200).json({ success: true, message: 'File deleted successfully' });
  } catch (err) {
    console.error('deleteFile:', err);
    res.status(500).json({ message: 'Internal server error', error: err.message });
  }
}

/** POST /api/file/getFilesByPath */
export async function getFilesByPath(req, res) {
  const dirPath = req.body.path;

  if (!dirPath) {
    return res.status(400).json({ message: 'Path is required.' });
  }

  try {
    const rows = await query(
      'SELECT id, url, directory, file_name, mime_type, created_at FROM files WHERE directory = ? ORDER BY created_at DESC LIMIT 50',
      [dirPath]
    );

    res.status(200).json({
      success: true,
      status: rows.length ? 'success' : 'success',
      data: rows,
      totalCount: rows.length,
    });
  } catch (err) {
    console.error('getFilesByPath:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}
