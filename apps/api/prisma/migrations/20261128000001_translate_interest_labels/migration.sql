INSERT INTO "Interest" ("id", "name", "slug")
VALUES ('interest-design', 'Diseño', 'design'), ('interest-travel', 'Viajes', 'travel')
ON CONFLICT ("slug") DO UPDATE SET "name" = EXCLUDED."name";

UPDATE "Interest" AS interest
SET "name" = CASE interest."slug"
    WHEN 'music' THEN 'Música'
    WHEN 'video-games' THEN 'Videojuegos'
    WHEN 'technology' THEN 'Tecnología'
    WHEN 'programming' THEN 'Programación'
    WHEN 'movies' THEN 'Cine'
    WHEN 'series' THEN 'Series'
    WHEN 'anime' THEN 'Anime'
    WHEN 'photography' THEN 'Fotografía'
    WHEN 'art' THEN 'Arte'
    WHEN 'literature' THEN 'Literatura'
    WHEN 'sports' THEN 'Deportes'
    WHEN 'science' THEN 'Ciencia'
    WHEN 'hobbies' THEN 'Pasatiempos'
END
WHERE interest."slug" IN (
    'music', 'video-games', 'technology', 'programming', 'movies', 'series',
    'anime', 'photography', 'art', 'literature', 'sports', 'science', 'hobbies'
)
AND NOT EXISTS (
    SELECT 1
    FROM "Interest" AS existing
    WHERE existing."name" = CASE interest."slug"
        WHEN 'music' THEN 'Música'
        WHEN 'video-games' THEN 'Videojuegos'
        WHEN 'technology' THEN 'Tecnología'
        WHEN 'programming' THEN 'Programación'
        WHEN 'movies' THEN 'Cine'
        WHEN 'series' THEN 'Series'
        WHEN 'anime' THEN 'Anime'
        WHEN 'photography' THEN 'Fotografía'
        WHEN 'art' THEN 'Arte'
        WHEN 'literature' THEN 'Literatura'
        WHEN 'sports' THEN 'Deportes'
        WHEN 'science' THEN 'Ciencia'
        WHEN 'hobbies' THEN 'Pasatiempos'
    END
    AND existing."id" <> interest."id"
);
