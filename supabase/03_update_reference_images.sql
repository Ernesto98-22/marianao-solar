-- Marianao Solar Energy — imágenes locales de referencia
-- Ejecutar DESPUÉS de 01_migration.sql.
-- Sustituye las imágenes remotas actuales por copias locales optimizadas.
-- Cuando subas fotos reales desde el panel admin, estas se reemplazarán automáticamente.

UPDATE public.productos SET imagen_url = 'img/productos/panel-solar-monocristalino-550w.webp', imagen_thumb_url = 'img/productos/panel-solar-monocristalino-550w-thumb.webp' WHERE nombre = 'Panel Solar Monocristalino 550W';
UPDATE public.productos SET imagen_url = 'img/productos/panel-solar-bifacial-600w.webp', imagen_thumb_url = 'img/productos/panel-solar-bifacial-600w-thumb.webp' WHERE nombre = 'Panel Solar Bifacial 600W Alta Eficiencia';
UPDATE public.productos SET imagen_url = 'img/placeholders/motos.svg', imagen_thumb_url = 'img/placeholders/motos.svg' WHERE nombre = 'Moto Eléctrica Ciudadana 2000W';
UPDATE public.productos SET imagen_url = 'img/placeholders/motos.svg', imagen_thumb_url = 'img/placeholders/motos.svg' WHERE nombre = 'Moto Eléctrica Deportiva 3000W';
UPDATE public.productos SET imagen_url = 'img/placeholders/motos.svg', imagen_thumb_url = 'img/placeholders/motos.svg' WHERE nombre = 'Scooter Eléctrico Ejecutivo 1500W';
UPDATE public.productos SET imagen_url = 'img/placeholders/motos.svg', imagen_thumb_url = 'img/placeholders/motos.svg' WHERE nombre = 'Moto Eléctrica Todo Terreno 5000W';
UPDATE public.productos SET imagen_url = 'img/placeholders/baterias.svg', imagen_thumb_url = 'img/placeholders/baterias.svg' WHERE nombre = 'Batería de Litio 48V 100Ah';
UPDATE public.productos SET imagen_url = 'img/placeholders/inversores.svg', imagen_thumb_url = 'img/placeholders/inversores.svg' WHERE nombre = 'Inversor Híbrido 5KW 48V';
UPDATE public.productos SET imagen_url = 'img/placeholders/bicicletas.svg', imagen_thumb_url = 'img/placeholders/bicicletas.svg' WHERE nombre = 'Bicicleta Eléctrica Fat Tire Pro';
UPDATE public.productos SET imagen_url = 'img/productos/kit-solar-residencial-3kw.webp', imagen_thumb_url = 'img/productos/kit-solar-residencial-3kw-thumb.webp' WHERE nombre = 'Kit Solar Residencial 3KW';
UPDATE public.productos SET imagen_url = 'img/placeholders/cables.svg', imagen_thumb_url = 'img/placeholders/cables.svg' WHERE nombre = 'Cable Solar 10AWG (Rollo 50m)';
UPDATE public.productos SET imagen_url = 'img/placeholders/baterias.svg', imagen_thumb_url = 'img/placeholders/baterias.svg' WHERE nombre = 'Batería metálica 200 Ah';
