-- ============================================================
-- 01_migration.sql — Marianao Solar Energy
-- Migración NO destructiva. NO borra productos ni reseñas.
-- ============================================================

-- 1) Columnas nuevas en productos
ALTER TABLE productos
  ADD COLUMN IF NOT EXISTS imagen_thumb_url text,
  ADD COLUMN IF NOT EXISTS disponible boolean DEFAULT true,
  ADD COLUMN IF NOT EXISTS activo boolean DEFAULT true,
  ADD COLUMN IF NOT EXISTS destacado boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS orden integer DEFAULT 0;

UPDATE productos
SET disponible = true, activo = true
WHERE disponible IS NULL OR activo IS NULL;

-- 2) Asociar reseñas a un producto (null = testimonio general)
ALTER TABLE reviews
  ADD COLUMN IF NOT EXISTS producto_id uuid
  REFERENCES productos(id) ON DELETE CASCADE;

-- 3) Función is_admin()
CREATE OR REPLACE FUNCTION is_admin()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM admin_emails WHERE email = auth.email()
  );
$$;

-- 4) RLS de reseñas: permitir INSERT anónimo SOLO como pendiente
DROP POLICY IF EXISTS "Authenticated users can insert reviews" ON reviews;
DROP POLICY IF EXISTS "Anyone can view approved reviews" ON reviews;
DROP POLICY IF EXISTS "Anyone can insert pending reviews" ON reviews;

CREATE POLICY "Anyone can insert pending reviews"
ON reviews FOR INSERT
TO anon, authenticated
WITH CHECK (
  approved = false
  AND rating BETWEEN 1 AND 5
  AND char_length(comentario) BETWEEN 5 AND 1000
  AND char_length(nombre_usuario) BETWEEN 2 AND 80
);

CREATE POLICY "Anyone can view approved reviews"
ON reviews FOR SELECT
USING (approved = true);

GRANT SELECT ON productos TO anon, authenticated;
GRANT SELECT ON reviews TO anon, authenticated;
GRANT INSERT ON reviews TO anon, authenticated;

-- 5) Bucket de Storage para fotos de productos
INSERT INTO storage.buckets (id, name, public)
VALUES ('productos', 'productos', true)
ON CONFLICT (id) DO UPDATE SET public = true;

-- 6) Políticas de Storage: lectura pública, escritura solo admin
DROP POLICY IF EXISTS "Public read productos storage" ON storage.objects;
CREATE POLICY "Public read productos storage"
ON storage.objects FOR SELECT
USING (bucket_id = 'productos');

DROP POLICY IF EXISTS "Admin upload productos storage" ON storage.objects;
CREATE POLICY "Admin upload productos storage"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'productos' AND is_admin());

DROP POLICY IF EXISTS "Admin update productos storage" ON storage.objects;
CREATE POLICY "Admin update productos storage"
ON storage.objects FOR UPDATE
TO authenticated
USING (bucket_id = 'productos' AND is_admin());

DROP POLICY IF EXISTS "Admin delete productos storage" ON storage.objects;
CREATE POLICY "Admin delete productos storage"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'productos' AND is_admin());