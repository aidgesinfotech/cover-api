import { Client } from 'basic-ftp';
import streamifier from 'streamifier';
import { ftpConfig } from '../config/ftp.js';

function safeDirName(dirName) {
  const cleaned = String(dirName || '')
    .replace(/\\/g, '/')
    .replace(/\.\./g, '')
    .replace(/^\/+/, '')
    .replace(/\/+/g, '/');
  if (!cleaned) throw new Error('Directory name (dirName) is required');
  return cleaned;
}

/**
 * Upload buffer to Hostinger FTP — mirrors demo-api/controllers/fileuploadController.js
 */
export async function uploadToFtp(file, dirName) {
  if (!file?.buffer?.length) {
    throw new Error('No file or directory name provided');
  }

  const directoryName = safeDirName(dirName);
  const timestamp = Date.now();
  const parts = (file.originalname || 'file.bin').split('.');
  const fileExtension = parts.length > 1 ? parts.pop() : 'bin';
  const fileName = `${timestamp}.${fileExtension}`;
  const remoteDir = `${ftpConfig.uploadDir}${directoryName}/`;
  const remotePath = `${remoteDir}${fileName}`;

  const client = new Client();
  client.ftp.verbose = false;

  try {
    await client.access({
      host: ftpConfig.host,
      user: ftpConfig.user,
      password: ftpConfig.password,
      secure: ftpConfig.secure,
    });

    await client.ensureDir(remoteDir);

    const fileStream = streamifier.createReadStream(file.buffer);
    await client.uploadFrom(fileStream, remotePath);

    const fileUrl = `https://${ftpConfig.baseURL}/${directoryName}/${fileName}`;

    return {
      fileName,
      fileUrl,
      directoryName,
      mimeType: file.mimetype,
    };
  } catch (err) {
    console.error('FTP Upload Error:', err);
    throw new Error(err.message || 'FTP Upload Failed');
  } finally {
    client.close();
  }
}

export async function deleteFromFtp(fileUrl) {
  const prefix = `https://${ftpConfig.baseURL}/`;
  if (!fileUrl.startsWith(prefix)) {
    throw new Error('Invalid file URL for this FTP host');
  }

  const remotePath = fileUrl.replace(prefix, '');
  const client = new Client();
  client.ftp.verbose = false;

  try {
    await client.access({
      host: ftpConfig.host,
      user: ftpConfig.user,
      password: ftpConfig.password,
      secure: ftpConfig.secure,
    });
    await client.remove(remotePath);
  } finally {
    client.close();
  }
}
