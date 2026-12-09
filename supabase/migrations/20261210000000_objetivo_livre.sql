-- Objetivo "por conta própria" (idioma, reforço, curiosidade): sem edital,
-- sem data e sem nota. Só acrescenta um valor ao enum; nada do que existe muda.
alter type public.tipo_objetivo add value if not exists 'livre';
