-- Deci 1.0 independent curriculum and training domain. REVIEW DRAFT ONLY.
-- MySQL 8. No database selection, writes to legacy tables, imports, or data migrations.
-- Do not run this draft against the current Deci database during the sample review.

-- Canonical workbook edition and idempotent import fingerprint.
CREATE TABLE deci_course_edition (
  -- Stable primary key for the row.
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  -- Edition key identifier.
  edition_key VARCHAR(100) COLLATE utf8mb4_bin NOT NULL,
  -- Title for this row.
  title VARCHAR(180) NOT NULL,
  -- Publisher for this row.
  publisher VARCHAR(140) NOT NULL,
  -- Subject code for this row.
  subject_code VARCHAR(24) NOT NULL,
  -- School stage for this row.
  school_stage VARCHAR(24) NOT NULL,
  -- Year of school for this book.
  grade_no TINYINT UNSIGNED NOT NULL,
  -- School-term number in the current grade.
  term_no TINYINT UNSIGNED NOT NULL,
  -- Edition no for this row.
  edition_no SMALLINT UNSIGNED NOT NULL,
  -- Edition month for this row.
  edition_month CHAR(7) NOT NULL COMMENT 'YYYY-MM as recorded in publication notes',
  -- ISBN as printed in the book.
  isbn CHAR(13) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_deci_edition_key (edition_key),
  CHECK (term_no IN (1,2))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- File or editorial source of the edition.
CREATE TABLE deci_content_source (
  -- Stable primary key for the row.
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  -- Foreign key to the edition record.
  edition_id BIGINT UNSIGNED NOT NULL,
  -- Source key identifier.
  source_key VARCHAR(120) COLLATE utf8mb4_bin NOT NULL,
  -- Origin kind for this row.
  origin_kind VARCHAR(32) NOT NULL COMMENT 'book_file, asset_package, manual, feed',
  -- Source capture format; independent of curriculum identity.
  file_format VARCHAR(24) NULL COMMENT 'pdf, xlsx, json, etc. Not used for curriculum identity',
  -- Original name for this row.
  original_name VARCHAR(255) NULL,
  -- SHA-256 of the supplied source document.
  file_sha256 BINARY(32) NULL,
  -- File size bytes for this row.
  file_size_bytes BIGINT UNSIGNED NULL,
  -- Printing no for this row.
  printing_no SMALLINT UNSIGNED NULL,
  -- Printing month for this row.
  printing_month CHAR(7) NULL,
  -- Rights status for this row.
  rights_status VARCHAR(24) NOT NULL DEFAULT 'unverified',
  PRIMARY KEY (id),
  UNIQUE KEY uq_deci_source_edition (edition_id,id),
  UNIQUE KEY uq_deci_source_key (edition_id,source_key),
  UNIQUE KEY uq_deci_source_hash (edition_id,file_sha256),
  FOREIGN KEY (edition_id) REFERENCES deci_course_edition(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Optional source-document archival fragments, unrelated to live media.
CREATE TABLE deci_content_source_chunk (
  -- Foreign key to the source record.
  source_id BIGINT UNSIGNED NOT NULL,
  -- Chunk no for this row.
  chunk_no INT UNSIGNED NOT NULL,
  -- Source-document fragment bytes; not used for image or audio objects.
  payload MEDIUMBLOB NOT NULL,
  PRIMARY KEY (source_id,chunk_no),
  FOREIGN KEY (source_id) REFERENCES deci_content_source(id),
  CHECK (chunk_no > 0 AND OCTET_LENGTH(payload) BETWEEN 1 AND 4194304)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Traceable locator for textbook-derived content.
CREATE TABLE deci_content_evidence (
  -- Stable primary key for the row.
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  -- Foreign key to the edition record.
  edition_id BIGINT UNSIGNED NOT NULL,
  -- Foreign key to the source record.
  source_id BIGINT UNSIGNED NOT NULL,
  -- Evidence key identifier.
  evidence_key VARCHAR(100) COLLATE utf8mb4_bin NOT NULL,
  -- One-based physical page in the original file.
  file_page INT UNSIGNED NULL COMMENT '1-based physical page, when applicable',
  -- Human-readable page label printed in the book.
  printed_label VARCHAR(24) NULL,
  -- Page selector, source region, or row location encoded as JSON.
  locator_json JSON NULL COMMENT 'Coordinate system and bbox, or a row/section selector for other sources',
  -- Extracted text for this row.
  extracted_text TEXT NULL,
  -- Capture method for this row.
  capture_method VARCHAR(24) NOT NULL COMMENT 'text_layer, layout, ocr, manual',
  -- Review state for this row.
  review_state VARCHAR(24) NOT NULL DEFAULT 'pending',
  PRIMARY KEY (id),
  UNIQUE KEY uq_deci_evidence_edition (edition_id,id),
  UNIQUE KEY uq_deci_evidence_key (edition_id,evidence_key),
  FOREIGN KEY (edition_id,source_id) REFERENCES deci_content_source(edition_id,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Ordered textbook unit within an edition.
CREATE TABLE deci_course_unit (
  -- Stable primary key for the row.
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  -- Foreign key to the edition record.
  edition_id BIGINT UNSIGNED NOT NULL,
  -- Printed unit number in the book.
  unit_no SMALLINT UNSIGNED NOT NULL,
  -- Unit kind for this row.
  unit_kind VARCHAR(20) NOT NULL COMMENT 'new, revision',
  -- Title for this row.
  title VARCHAR(180) NOT NULL,
  -- Foreign key to the evidence record.
  evidence_id BIGINT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_deci_course_unit_edition (edition_id,id),
  UNIQUE KEY uq_deci_course_unit_no (edition_id,unit_no),
  FOREIGN KEY (edition_id) REFERENCES deci_course_edition(id),
  FOREIGN KEY (edition_id,evidence_id) REFERENCES deci_content_evidence(edition_id,id),
  CHECK (unit_no > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Optional subsection shared by several lessons.
CREATE TABLE deci_course_section (
  -- Stable primary key for the row.
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  -- Foreign key to the edition record.
  edition_id BIGINT UNSIGNED NOT NULL,
  -- Foreign key to the unit record.
  unit_id BIGINT UNSIGNED NOT NULL,
  -- Section order for this row.
  section_order SMALLINT UNSIGNED NOT NULL,
  -- Title for this row.
  title VARCHAR(180) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_deci_section_scope (edition_id,unit_id,id),
  UNIQUE KEY uq_deci_section_cover (edition_id,id),
  UNIQUE KEY uq_deci_section_order (unit_id,section_order),
  FOREIGN KEY (edition_id,unit_id) REFERENCES deci_course_unit(edition_id,id),
  CHECK (section_order > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Single lesson within a unit.
CREATE TABLE deci_course_lesson (
  -- Stable primary key for the row.
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  -- Foreign key to the edition record.
  edition_id BIGINT UNSIGNED NOT NULL,
  -- Foreign key to the unit record.
  unit_id BIGINT UNSIGNED NOT NULL,
  -- Foreign key to the section record.
  section_id BIGINT UNSIGNED NULL COMMENT 'Use only when the unit has named sections containing lessons',
  -- Printed lesson number in its unit.
  lesson_no SMALLINT UNSIGNED NOT NULL COMMENT 'Printed lesson number; it may repeat in another unit',
  -- Unit order for this row.
  unit_order SMALLINT UNSIGNED NOT NULL,
  -- Title for this row.
  title VARCHAR(180) NOT NULL,
  -- Foreign key to the evidence record.
  evidence_id BIGINT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_deci_course_lesson_edition (edition_id,id),
  UNIQUE KEY uq_deci_course_lesson_order (unit_id,unit_order),
  FOREIGN KEY (edition_id,unit_id) REFERENCES deci_course_unit(edition_id,id),
  FOREIGN KEY (edition_id,unit_id,section_id) REFERENCES deci_course_section(edition_id,unit_id,id),
  FOREIGN KEY (edition_id,evidence_id) REFERENCES deci_content_evidence(edition_id,id),
  CHECK (lesson_no > 0 AND unit_order > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Vocabulary, phrase, pattern, or phonics learning objective.
CREATE TABLE deci_learning_target (
  -- Stable primary key for the row.
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  -- Foreign key to the edition record.
  edition_id BIGINT UNSIGNED NOT NULL,
  -- Target key identifier.
  target_key VARCHAR(110) COLLATE utf8mb4_bin NOT NULL,
  -- Target kind for this row.
  target_kind VARCHAR(24) NOT NULL,
  -- Display text for this row.
  display_text VARCHAR(255) NOT NULL COMMENT 'Preserve how the book prints grouped forms',
  -- Emphasis code for this row.
  emphasis_code VARCHAR(32) NULL COMMENT 'Book metadata, not a new curriculum judgment',
  -- Foreign key to the evidence record.
  evidence_id BIGINT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_deci_target_edition (edition_id,id),
  UNIQUE KEY uq_deci_target_key (edition_id,target_key),
  FOREIGN KEY (edition_id) REFERENCES deci_course_edition(id),
  FOREIGN KEY (edition_id,evidence_id) REFERENCES deci_content_evidence(edition_id,id),
  CHECK (target_kind IN ('vocabulary','phrase','pattern','phonics'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Concrete spelling or phrase form for a target.
CREATE TABLE deci_target_form (
  -- Stable primary key for the row.
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  -- Foreign key to the edition record.
  edition_id BIGINT UNSIGNED NOT NULL,
  -- Foreign key to the target record.
  target_id BIGINT UNSIGNED NOT NULL,
  -- Exact spelling of a word form or phrase.
  surface VARCHAR(255) COLLATE utf8mb4_bin NOT NULL,
  -- Form kind for this row.
  form_kind VARCHAR(24) NOT NULL COMMENT 'head, equivalent, spelling_variant, inflection',
  -- Locale code for this row.
  locale_code VARCHAR(20) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_deci_form_scope (edition_id,id),
  UNIQUE KEY uq_deci_target_form (target_id,surface,form_kind),
  FOREIGN KEY (edition_id,target_id) REFERENCES deci_learning_target(edition_id,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- One Chinese sense of a learning target.
CREATE TABLE deci_target_sense (
  -- Stable primary key for the row.
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  -- Foreign key to the edition record.
  edition_id BIGINT UNSIGNED NOT NULL,
  -- Foreign key to the target record.
  target_id BIGINT UNSIGNED NOT NULL,
  -- Sense order for this row.
  sense_order SMALLINT UNSIGNED NOT NULL,
  -- Lexical class for this row.
  lexical_class VARCHAR(24) NULL COMMENT 'Leave NULL when not evidenced or reviewed',
  -- Chinese gloss for this single sense.
  meaning_zh VARCHAR(512) NOT NULL,
  -- Foreign key to the evidence record.
  evidence_id BIGINT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_deci_sense_target_edition (edition_id,target_id,id),
  UNIQUE KEY uq_deci_sense_target_order (target_id,sense_order),
  FOREIGN KEY (edition_id,target_id) REFERENCES deci_learning_target(edition_id,id),
  FOREIGN KEY (edition_id,evidence_id) REFERENCES deci_content_evidence(edition_id,id),
  CHECK (sense_order > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Lesson-to-target association for an explicit sense and teaching role.
CREATE TABLE deci_lesson_target (
  -- Stable primary key for the row.
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  -- Foreign key to the edition record.
  edition_id BIGINT UNSIGNED NOT NULL,
  -- Foreign key to the lesson record.
  lesson_id BIGINT UNSIGNED NOT NULL,
  -- Foreign key to the target record.
  target_id BIGINT UNSIGNED NOT NULL,
  -- Foreign key to the sense record.
  sense_id BIGINT UNSIGNED NOT NULL,
  -- Lesson order for this row.
  lesson_order SMALLINT UNSIGNED NOT NULL,
  -- Teaching role for this row.
  teaching_role VARCHAR(16) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_deci_lesson_target_scope (edition_id,lesson_id,id),
  UNIQUE KEY uq_deci_lesson_target_role (lesson_id,sense_id,teaching_role),
  UNIQUE KEY uq_deci_lesson_target_order (lesson_id,teaching_role,lesson_order),
  FOREIGN KEY (edition_id,lesson_id) REFERENCES deci_course_lesson(edition_id,id),
  FOREIGN KEY (edition_id,target_id,sense_id) REFERENCES deci_target_sense(edition_id,target_id,id),
  CHECK (teaching_role IN ('core','review','example') AND lesson_order > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Ordered textbook-based dialogue, activity or reading.
CREATE TABLE deci_lesson_block (
  -- Stable primary key for the row.
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  -- Foreign key to the edition record.
  edition_id BIGINT UNSIGNED NOT NULL,
  -- Foreign key to the lesson record.
  lesson_id BIGINT UNSIGNED NOT NULL,
  -- Block order for this row.
  block_order SMALLINT UNSIGNED NOT NULL,
  -- Block kind for this row.
  block_kind VARCHAR(24) NOT NULL COMMENT 'dialogue, reading, activity, phonics, project',
  -- Title for this row.
  title VARCHAR(180) NULL,
  -- Content encoded as JSON.
  content_json JSON NOT NULL,
  -- Foreign key to the evidence record.
  evidence_id BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_deci_lesson_block_scope (edition_id,lesson_id,id),
  UNIQUE KEY uq_deci_lesson_block_order (lesson_id,block_order),
  FOREIGN KEY (edition_id,lesson_id) REFERENCES deci_course_lesson(edition_id,id),
  FOREIGN KEY (edition_id,evidence_id) REFERENCES deci_content_evidence(edition_id,id),
  CHECK (block_order > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Remote attachment index for covers, voice recordings and game audio; stores metadata only.
CREATE TABLE deci_content_asset (
  -- Stable primary key for the row.
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  -- Foreign key to the edition record.
  edition_id BIGINT UNSIGNED NOT NULL,
  -- Asset key identifier.
  asset_key VARCHAR(120) COLLATE utf8mb4_bin NOT NULL,
  -- Asset kind for this row.
  asset_kind VARCHAR(16) NOT NULL,
  -- Origin kind for this row.
  origin_kind VARCHAR(24) NOT NULL COMMENT 'book_extract, publisher, recorded, synthetic, original',
  -- Relative key in the private OSS bucket; never a signed URL or filesystem path.
  oss_key VARCHAR(520) NOT NULL,
  -- Length of the verified OSS object in bytes.
  byte_length BIGINT UNSIGNED NOT NULL,
  -- SHA-256 of the exact media object bytes.
  sha256 BINARY(32) NULL,
  -- Media duration in milliseconds.
  duration_ms INT UNSIGNED NULL,
  -- Rights status for this row.
  rights_status VARCHAR(24) NOT NULL DEFAULT 'unverified',
  -- Review state for this row.
  review_state VARCHAR(24) NOT NULL DEFAULT 'pending',
  -- Foreign key to the evidence record.
  evidence_id BIGINT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_deci_asset_edition (edition_id,id),
  UNIQUE KEY uq_deci_asset_kind (edition_id,id,asset_kind),
  UNIQUE KEY uq_deci_asset_key (edition_id,asset_key),
  FOREIGN KEY (edition_id) REFERENCES deci_course_edition(id),
  FOREIGN KEY (edition_id,evidence_id) REFERENCES deci_content_evidence(edition_id,id),
  CHECK (asset_kind IN ('audio','image','video'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Cover media assigned to a course node.
CREATE TABLE deci_course_cover (
  -- Stable primary key for the row.
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  -- Foreign key to the edition record.
  edition_id BIGINT UNSIGNED NOT NULL,
  -- Scope kind for this row.
  scope_kind VARCHAR(12) NOT NULL,
  -- Foreign key to the unit record.
  unit_id BIGINT UNSIGNED NULL,
  -- Foreign key to the section record.
  section_id BIGINT UNSIGNED NULL,
  -- Foreign key to the lesson record.
  lesson_id BIGINT UNSIGNED NULL,
  -- Generated owner identifier used to prevent duplicate cover assignments.
  scope_id BIGINT UNSIGNED GENERATED ALWAYS AS (COALESCE(unit_id,section_id,lesson_id,edition_id)) STORED,
  -- Foreign key to the asset record.
  asset_id BIGINT UNSIGNED NOT NULL,
  -- Asset kind for this row.
  asset_kind VARCHAR(16) NOT NULL DEFAULT 'image',
  -- Alt text for this row.
  alt_text VARCHAR(180) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_deci_cover_scope (edition_id,scope_kind,scope_id),
  FOREIGN KEY (edition_id,unit_id) REFERENCES deci_course_unit(edition_id,id),
  FOREIGN KEY (edition_id,section_id) REFERENCES deci_course_section(edition_id,id),
  FOREIGN KEY (edition_id,lesson_id) REFERENCES deci_course_lesson(edition_id,id),
  FOREIGN KEY (edition_id,asset_id,asset_kind) REFERENCES deci_content_asset(edition_id,id,asset_kind),
  CHECK (asset_kind = 'image'),
  CHECK ((scope_kind = 'edition' AND unit_id IS NULL AND section_id IS NULL AND lesson_id IS NULL)
      OR (scope_kind = 'unit' AND unit_id IS NOT NULL AND section_id IS NULL AND lesson_id IS NULL)
      OR (scope_kind = 'section' AND unit_id IS NULL AND section_id IS NOT NULL AND lesson_id IS NULL)
      OR (scope_kind = 'lesson' AND unit_id IS NULL AND section_id IS NULL AND lesson_id IS NOT NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Reusable complete sentence or dialogue content.
CREATE TABLE deci_expression (
  -- Stable primary key for the row.
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  -- Foreign key to the edition record.
  edition_id BIGINT UNSIGNED NOT NULL,
  -- Foreign key to the lesson record.
  lesson_id BIGINT UNSIGNED NOT NULL,
  -- Foreign key to the lesson target record.
  lesson_target_id BIGINT UNSIGNED NOT NULL,
  -- Foreign key to the evidence record.
  evidence_id BIGINT UNSIGNED NOT NULL,
  -- Expression key identifier.
  expression_key VARCHAR(96) COLLATE utf8mb4_bin NOT NULL,
  -- Expression kind for this row.
  expression_kind VARCHAR(24) NOT NULL COMMENT 'sentence, dialogue_turn, passage, dialogue',
  -- Verbatim or explicitly adapted English expression.
  text_en TEXT NOT NULL,
  -- Chinese interpretation of the expression.
  text_zh TEXT NULL,
  -- Origin kind for this row.
  origin_kind VARCHAR(32) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_deci_expression_scope (edition_id,lesson_id,id),
  UNIQUE KEY uq_deci_expression_asset (edition_id,id),
  UNIQUE KEY uq_deci_expression_key (edition_id,expression_key),
  FOREIGN KEY (edition_id,lesson_id,lesson_target_id) REFERENCES deci_lesson_target(edition_id,lesson_id,id),
  FOREIGN KEY (edition_id,evidence_id) REFERENCES deci_content_evidence(edition_id,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- A locatable pronunciation linked to a form or expression.
CREATE TABLE deci_content_recording (
  -- Stable primary key for the row.
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  -- Foreign key to the edition record.
  edition_id BIGINT UNSIGNED NOT NULL,
  -- Foreign key to the form record.
  form_id BIGINT UNSIGNED NULL,
  -- Foreign key to the expression record.
  expression_id BIGINT UNSIGNED NULL,
  -- Foreign key to the asset record.
  asset_id BIGINT UNSIGNED NOT NULL,
  -- Asset kind for this row.
  asset_kind VARCHAR(16) NOT NULL DEFAULT 'audio',
  -- Spoken text for this row.
  spoken_text TEXT NOT NULL,
  -- Accent code for this row.
  accent_code VARCHAR(20) NOT NULL COMMENT 'Example: en-US or en-GB',
  -- Voice key identifier.
  voice_key VARCHAR(90) NOT NULL,
  -- Pace code for this row.
  pace_code VARCHAR(16) NOT NULL,
  -- Take no for this row.
  take_no SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  -- Timing encoded as JSON.
  timing_json JSON NULL COMMENT 'Optional token offsets, not independent word pronunciations',
  PRIMARY KEY (id),
  UNIQUE KEY uq_deci_recording_asset (edition_id,asset_id),
  FOREIGN KEY (edition_id,form_id) REFERENCES deci_target_form(edition_id,id),
  FOREIGN KEY (edition_id,expression_id) REFERENCES deci_expression(edition_id,id),
  FOREIGN KEY (edition_id,asset_id,asset_kind) REFERENCES deci_content_asset(edition_id,id,asset_kind),
  CHECK (asset_kind = 'audio' AND take_no > 0),
  CHECK (pace_code IN ('natural','slow')),
  CHECK ((form_id IS NULL) <> (expression_id IS NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Student-facing game prompt attached to a lesson objective.
CREATE TABLE deci_game_item (
  -- Stable primary key for the row.
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  -- Foreign key to the edition record.
  edition_id BIGINT UNSIGNED NOT NULL,
  -- Foreign key to the lesson record.
  lesson_id BIGINT UNSIGNED NOT NULL,
  -- Foreign key to the lesson target record.
  lesson_target_id BIGINT UNSIGNED NOT NULL COMMENT 'Only this target earns the item evidence',
  -- Foreign key to the block record.
  block_id BIGINT UNSIGNED NULL,
  -- Item key identifier.
  item_key VARCHAR(120) COLLATE utf8mb4_bin NOT NULL,
  -- Item revision for this row.
  item_revision SMALLINT UNSIGNED NOT NULL,
  -- Variant key identifier.
  variant_key VARCHAR(90) COLLATE utf8mb4_bin NOT NULL,
  -- Internal code for the game contract such as R01.
  game_code CHAR(3) NOT NULL,
  -- Published training category such as recognition or listening.
  training_category VARCHAR(16) NOT NULL,
  -- Learning evidence ability, nullable for completion-only activities.
  ability_code VARCHAR(24) NULL COMMENT 'Completion-only modes need not assign a scored ability',
  -- Presentation band for this row.
  presentation_band VARCHAR(12) NOT NULL COMMENT 'Internal face constraint for existing games, never student-selected',
  -- Origin kind for this row.
  origin_kind VARCHAR(32) NOT NULL COMMENT 'editorial_adaptation, publisher_item, original',
  -- Student-visible exercise material, with no answer key.
  face_json JSON NOT NULL,
  -- Review state for this row.
  review_state VARCHAR(24) NOT NULL DEFAULT 'draft',
  PRIMARY KEY (id),
  UNIQUE KEY uq_deci_game_item_scope (edition_id,id),
  UNIQUE KEY uq_deci_game_item_lesson (edition_id,lesson_id,id),
  UNIQUE KEY uq_deci_game_item_version (edition_id,item_key,item_revision),
  KEY ix_deci_lesson_deck (edition_id,lesson_id,game_code,review_state),
  FOREIGN KEY (edition_id,lesson_id,lesson_target_id) REFERENCES deci_lesson_target(edition_id,lesson_id,id),
  FOREIGN KEY (edition_id,lesson_id,block_id) REFERENCES deci_lesson_block(edition_id,lesson_id,id),
  CHECK (item_revision > 0),
  CHECK (presentation_band IN ('easy','normal','hard')),
  CHECK (training_category IN ('recognize','listen','spell','speak','phrase','sentence'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Server-only grading key for a specific card.
CREATE TABLE deci_game_item_solution (
  -- Foreign key to the item record.
  item_id BIGINT UNSIGNED NOT NULL,
  -- Scoring version for this row.
  scoring_version VARCHAR(32) NOT NULL,
  -- Authoritative answer or grading rule, for server-only access.
  answer_json JSON NOT NULL COMMENT 'Server-only',
  -- Feedback text for this row.
  feedback_text TEXT NULL,
  PRIMARY KEY (item_id),
  FOREIGN KEY (item_id) REFERENCES deci_game_item(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Links a card to its media role and time range.
CREATE TABLE deci_game_item_asset (
  -- Foreign key to the edition record.
  edition_id BIGINT UNSIGNED NOT NULL,
  -- Foreign key to the item record.
  item_id BIGINT UNSIGNED NOT NULL,
  -- Asset role for this row.
  asset_role VARCHAR(32) NOT NULL,
  -- Slot no for this row.
  slot_no SMALLINT UNSIGNED NOT NULL,
  -- Foreign key to the asset record.
  asset_id BIGINT UNSIGNED NOT NULL,
  -- Segment encoded as JSON.
  segment_json JSON NULL COMMENT 'Optional audio interval or image crop',
  PRIMARY KEY (item_id,asset_role,slot_no),
  FOREIGN KEY (edition_id,item_id) REFERENCES deci_game_item(edition_id,id),
  FOREIGN KEY (edition_id,asset_id) REFERENCES deci_content_asset(edition_id,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Source locators used to support a card.
CREATE TABLE deci_game_item_evidence (
  -- Foreign key to the edition record.
  edition_id BIGINT UNSIGNED NOT NULL,
  -- Foreign key to the item record.
  item_id BIGINT UNSIGNED NOT NULL,
  -- Foreign key to the evidence record.
  evidence_id BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (item_id,evidence_id),
  FOREIGN KEY (edition_id,item_id) REFERENCES deci_game_item(edition_id,id),
  FOREIGN KEY (edition_id,evidence_id) REFERENCES deci_content_evidence(edition_id,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Reusable expression and its role in a game card.
CREATE TABLE deci_game_item_expression (
  -- Foreign key to the edition record.
  edition_id BIGINT UNSIGNED NOT NULL,
  -- Foreign key to the lesson record.
  lesson_id BIGINT UNSIGNED NOT NULL,
  -- Foreign key to the item record.
  item_id BIGINT UNSIGNED NOT NULL,
  -- Foreign key to the expression record.
  expression_id BIGINT UNSIGNED NOT NULL,
  -- Expression role for this row.
  expression_role VARCHAR(24) NOT NULL,
  PRIMARY KEY (item_id,expression_id,expression_role),
  FOREIGN KEY (edition_id,lesson_id,item_id) REFERENCES deci_game_item(edition_id,lesson_id,id),
  FOREIGN KEY (edition_id,lesson_id,expression_id) REFERENCES deci_expression(edition_id,lesson_id,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Versioned game-material release boundary.
CREATE TABLE deci_material_release (
  -- Stable primary key for the row.
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  -- Foreign key to the edition record.
  edition_id BIGINT UNSIGNED NOT NULL,
  -- Release no for this row.
  release_no INT UNSIGNED NOT NULL,
  -- Editorial release state, independent of item review state.
  release_state VARCHAR(20) NOT NULL DEFAULT 'draft',
  -- Published at for this row.
  published_at DATETIME(6) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_deci_release_edition (edition_id,id),
  UNIQUE KEY uq_deci_release_no (edition_id,release_no),
  FOREIGN KEY (edition_id) REFERENCES deci_course_edition(id),
  CHECK (release_state IN ('draft','published','retired'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Game cards frozen into one release.
CREATE TABLE deci_material_release_item (
  -- Foreign key to the edition record.
  edition_id BIGINT UNSIGNED NOT NULL,
  -- Foreign key to the release record.
  release_id BIGINT UNSIGNED NOT NULL,
  -- Foreign key to the item record.
  item_id BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (release_id,item_id),
  FOREIGN KEY (edition_id,release_id) REFERENCES deci_material_release(edition_id,id),
  FOREIGN KEY (edition_id,item_id) REFERENCES deci_game_item(edition_id,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Learner attempt at a single lesson practice session.
CREATE TABLE deci_learning_run (
  -- Stable primary key for the row.
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  -- Foreign key to the edition record.
  edition_id BIGINT UNSIGNED NOT NULL,
  -- Foreign key to the release record.
  release_id BIGINT UNSIGNED NOT NULL,
  -- Foreign key to the unit record.
  unit_id BIGINT UNSIGNED NOT NULL,
  -- Learner key identifier.
  learner_key VARCHAR(90) COLLATE utf8mb4_bin NOT NULL COMMENT 'Resolved by existing auth; no foreign key to legacy data',
  -- Internal code for the game contract such as R01.
  game_code CHAR(3) NOT NULL,
  -- Run mode for this row.
  run_mode VARCHAR(24) NOT NULL,
  -- Run state for this row.
  run_state VARCHAR(24) NOT NULL,
  -- Revision no for this row.
  revision_no INT UNSIGNED NOT NULL DEFAULT 0,
  -- Opened at for this row.
  opened_at DATETIME(6) NOT NULL,
  -- Closed at for this row.
  closed_at DATETIME(6) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_deci_run_release (id,release_id),
  KEY ix_deci_run_recent (learner_key,edition_id,run_state,opened_at),
  FOREIGN KEY (edition_id,release_id) REFERENCES deci_material_release(edition_id,id),
  FOREIGN KEY (edition_id,unit_id) REFERENCES deci_course_unit(edition_id,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Question instance and layout in a specific learning run.
CREATE TABLE deci_learning_run_item (
  -- Stable primary key for the row.
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  -- Foreign key to the run record.
  run_id BIGINT UNSIGNED NOT NULL,
  -- Foreign key to the release record.
  release_id BIGINT UNSIGNED NOT NULL,
  -- Foreign key to the item record.
  item_id BIGINT UNSIGNED NOT NULL,
  -- Item order for this row.
  item_order SMALLINT UNSIGNED NOT NULL,
  -- Layout encoded as JSON.
  layout_json JSON NULL,
  -- Assistance used for this row.
  assistance_used BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (id),
  UNIQUE KEY uq_deci_run_item_scope (run_id,id),
  UNIQUE KEY uq_deci_run_item_order (run_id,item_order),
  FOREIGN KEY (run_id,release_id) REFERENCES deci_learning_run(id,release_id),
  FOREIGN KEY (release_id,item_id) REFERENCES deci_material_release_item(release_id,item_id),
  CHECK (item_order > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Immutable attempt, verdict, and evidence record.
CREATE TABLE deci_learning_attempt (
  -- Stable primary key for the row.
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  -- Foreign key to the run record.
  run_id BIGINT UNSIGNED NOT NULL,
  -- Foreign key to the run item record.
  run_item_id BIGINT UNSIGNED NOT NULL,
  -- Idempotency key scoped to a run.
  request_key VARCHAR(128) COLLATE utf8mb4_bin NOT NULL,
  -- Request sha256 for this row.
  request_sha256 BINARY(32) NOT NULL,
  -- Response encoded as JSON.
  response_json JSON NOT NULL,
  -- Verdict for this row.
  verdict VARCHAR(24) NOT NULL,
  -- First independent marker for this row.
  first_independent_marker TINYINT UNSIGNED NULL,
  -- Submitted at for this row.
  submitted_at DATETIME(6) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_deci_run_attempt_request (run_id,request_key),
  UNIQUE KEY uq_deci_item_first_evidence (run_item_id,first_independent_marker),
  FOREIGN KEY (run_id,run_item_id) REFERENCES deci_learning_run_item(run_id,id),
  CHECK (first_independent_marker IS NULL OR first_independent_marker = 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Mastery for one learner, sense, and ability.
CREATE TABLE deci_learning_progress (
  -- Learner key identifier.
  learner_key VARCHAR(90) COLLATE utf8mb4_bin NOT NULL,
  -- Foreign key to the edition record.
  edition_id BIGINT UNSIGNED NOT NULL,
  -- Foreign key to the target record.
  target_id BIGINT UNSIGNED NOT NULL,
  -- Foreign key to the sense record.
  sense_id BIGINT UNSIGNED NOT NULL,
  -- Learning evidence ability, nullable for completion-only activities.
  ability_code VARCHAR(24) NOT NULL,
  -- Published training category such as recognition or listening.
  training_category VARCHAR(16) NOT NULL,
  -- Progress state for this row.
  progress_state VARCHAR(24) NOT NULL,
  -- Foreign key to the last attempt record.
  last_attempt_id BIGINT UNSIGNED NULL,
  -- Due at for this row.
  due_at DATETIME(6) NULL,
  PRIMARY KEY (learner_key,sense_id,training_category,ability_code),
  KEY ix_deci_learning_review (learner_key,edition_id,due_at),
  FOREIGN KEY (edition_id,target_id,sense_id) REFERENCES deci_target_sense(edition_id,target_id,id),
  FOREIGN KEY (last_attempt_id) REFERENCES deci_learning_attempt(id),
  CHECK (training_category IN ('recognize','listen','spell','speak','phrase','sentence'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Learner unit-level stars and unlock state.
CREATE TABLE deci_course_progress (
  -- Learner key identifier.
  learner_key VARCHAR(90) COLLATE utf8mb4_bin NOT NULL,
  -- Foreign key to the edition record.
  edition_id BIGINT UNSIGNED NOT NULL,
  -- Foreign key to the unit record.
  unit_id BIGINT UNSIGNED NOT NULL,
  -- Best stars for this row.
  best_stars TINYINT UNSIGNED NOT NULL DEFAULT 0,
  -- Unlocked at for this row.
  unlocked_at DATETIME(6) NULL,
  -- Passed at for this row.
  passed_at DATETIME(6) NULL,
  PRIMARY KEY (learner_key,edition_id,unit_id),
  FOREIGN KEY (edition_id,unit_id) REFERENCES deci_course_unit(edition_id,id),
  CHECK (best_stars BETWEEN 0 AND 3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
