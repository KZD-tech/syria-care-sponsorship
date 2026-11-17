-- Server-side limits for development report photos (the app already resizes to <=1600px JPEG before upload).
update storage.buckets
set file_size_limit = 5 * 1024 * 1024,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
where id = 'report-attachments';
