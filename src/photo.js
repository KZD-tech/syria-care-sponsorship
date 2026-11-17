export const MAX_PHOTO_SIZE = 2 * 1024 * 1024;
export const ALLOWED_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export function validatePhoto(file) {
  if (!file) return 'Sila pilih fail gambar.';
  if (!ALLOWED_PHOTO_TYPES.includes(file.type)) return 'Hanya fail JPG, PNG atau WEBP diterima.';
  if (file.size > MAX_PHOTO_SIZE) return 'Saiz gambar tidak boleh melebihi 2MB.';
  return '';
}

export function readPhoto(file) {
  const error = validatePhoto(file);
  if (error) return Promise.reject(new Error(error));
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Gambar tidak dapat dibaca. Sila cuba lagi.'));
    reader.readAsDataURL(file);
  });
}
