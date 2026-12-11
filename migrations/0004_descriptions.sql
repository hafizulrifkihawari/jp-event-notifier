-- The full event description from the detail page, and its English translation.
ALTER TABLE events ADD COLUMN description_ja TEXT;
ALTER TABLE events ADD COLUMN description_en TEXT;

-- Fetch and translate the current events again, so that they get a description.
UPDATE events SET detail_fetched_at = NULL, enriched_at = NULL, enrich_attempts = 0
WHERE end_date IS NULL OR end_date >= date('now', '+9 hours');
