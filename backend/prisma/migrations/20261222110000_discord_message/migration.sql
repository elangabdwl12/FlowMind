-- Langkah Discord dulu berisi nama channel; sekarang berisi teks pesan (channel ditentukan oleh koneksi).
UPDATE "Workflow"
SET "draftGraph" = jsonb_set("draftGraph", '{nodes}', (
  SELECT jsonb_agg(
    CASE WHEN n ->> 'type' = 'action.discord' AND NOT (n -> 'config') ? 'message'
      THEN jsonb_set(n, '{config}', '{"message": "{{message}}"}')
      ELSE n
    END ORDER BY i)
  FROM jsonb_array_elements("draftGraph" -> 'nodes') WITH ORDINALITY AS t(n, i)
))
WHERE "draftGraph" @> '{"nodes": [{"type": "action.discord"}]}';
