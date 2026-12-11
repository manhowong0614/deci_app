-- Deci 1.0 independent curriculum and training domain. REVIEW DRAFT ONLY.
-- MySQL 8. No database selection, writes to legacy tables, imports, or data migrations.
-- Do not run this draft against the current Deci database during the sample review.

CREATE TABLE deci_course_edition (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  edition_key VARCHAR(100) COLLATE utf8mb4_bin NOT NULL,
  title VARCHAR(180) NOT NULL,
  publisher VARCHAR(140) NOT NULL,
  subject_code VARCHAR(24) NOT NULL,
  school_stage VARCHAR(24) NOT NULL,
  grade_no TINYINT UNSIGNED NOT NULL,
  term_no TINYINT UNSIGNED NOT NULL,
  edition_no SMALLINT UNSIGNED NOT NULL,
  edition_month CHAR(7) NOT NULL COMMENT 'YYYY-MM as recorded in publication notes',
  isbn CHAR(13) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_deci_edition_key (edition_key),
  CHECK (term_no IN (1,2))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE deci_content_source (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  edition_id BIGINT UNSIGNED NOT NULL,
  source_key VARCHAR(120) COLLATE utf8mb4_bin NOT NULL,
  origin_kind VARCHAR(32) NOT NULL COMMENT 'book_file, asset_package, manual, feed',
  file_format VARCHAR(24) NULL COMMENT 'pdf, xlsx, json, etc. Not used for curriculum identity',
  original_name VARCHAR(255) NULL,
  file_sha256 BINARY(32) NULL,
  file_size_bytes BIGINT UNSIGNED NULL,
  printing_no SMALLINT UNSIGNED NULL,
  printing_month CHAR(7) NULL,
  rights_status VARCHAR(24) NOT NULL DEFAULT 'unverified',
  PRIMARY KEY (id),
  UNIQUE KEY uq_deci_source_edition (edition_id,id),
  UNIQUE KEY uq_deci_source_key (edition_id,source_key),
  UNIQUE KEY uq_deci_source_hash (edition_id,file_sha256),
  FOREIGN KEY (edition_id) REFERENCES deci_course_edition(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE deci_content_source_chunk (
  source_id BIGINT UNSIGNED NOT NULL,
  chunk_no INT UNSIGNED NOT NULL,
  payload MEDIUMBLOB NOT NULL,
  PRIMARY KEY (source_id,chunk_no),
  FOREIGN KEY (source_id) REFERENCES deci_content_source(id),
  CHECK (chunk_no > 0 AND OCTET_LENGTH(payload) BETWEEN 1 AND 4194304)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE deci_content_evidence (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  edition_id BIGINT UNSIGNED NOT NULL,
  source_id BIGINT UNSIGNED NOT NULL,
  evidence_key VARCHAR(100) COLLATE utf8mb4_bin NOT NULL,
  file_page INT UNSIGNED NULL COMMENT '1-based physical page, when applicable',
  printed_label VARCHAR(24) NULL,
  locator_json JSON NULL COMMENT 'Coordinate system and bbox, or a row/section selector for other sources',
  extracted_text TEXT NULL,
  capture_method VARCHAR(24) NOT NULL COMMENT 'text_layer, layout, ocr, manual',
  review_state VARCHAR(24) NOT NULL DEFAULT 'pending',
  PRIMARY KEY (id),
  UNIQUE KEY uq_deci_evidence_edition (edition_id,id),
  UNIQUE KEY uq_deci_evidence_key (edition_id,evidence_key),
  FOREIGN KEY (edition_id,source_id) REFERENCES deci_content_source(edition_id,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE deci_course_unit (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  edition_id BIGINT UNSIGNED NOT NULL,
  unit_no SMALLINT UNSIGNED NOT NULL,
  unit_kind VARCHAR(20) NOT NULL COMMENT 'new, revision',
  title VARCHAR(180) NOT NULL,
  evidence_id BIGINT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_deci_course_unit_edition (edition_id,id),
  UNIQUE KEY uq_deci_course_unit_no (edition_id,unit_no),
  FOREIGN KEY (edition_id) REFERENCES deci_course_edition(id),
  FOREIGN KEY (edition_id,evidence_id) REFERENCES deci_content_evidence(edition_id,id),
  CHECK (unit_no > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE deci_course_section (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  edition_id BIGINT UNSIGNED NOT NULL,
  unit_id BIGINT UNSIGNED NOT NULL,
  section_order SMALLINT UNSIGNED NOT NULL,
  title VARCHAR(180) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_deci_section_scope (edition_id,unit_id,id),
  UNIQUE KEY uq_deci_section_cover (edition_id,id),
  UNIQUE KEY uq_deci_section_order (unit_id,section_order),
  FOREIGN KEY (edition_id,unit_id) REFERENCES deci_course_unit(edition_id,id),
  CHECK (section_order > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE deci_course_lesson (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  edition_id BIGINT UNSIGNED NOT NULL,
  unit_id BIGINT UNSIGNED NOT NULL,
  section_id BIGINT UNSIGNED NULL COMMENT 'Use only when the unit has named sections containing lessons',
  lesson_no SMALLINT UNSIGNED NOT NULL COMMENT 'Printed lesson number; it may repeat in another unit',
  unit_order SMALLINT UNSIGNED NOT NULL,
  title VARCHAR(180) NOT NULL,
  evidence_id BIGINT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_deci_course_lesson_edition (edition_id,id),
  UNIQUE KEY uq_deci_course_lesson_order (unit_id,unit_order),
  FOREIGN KEY (edition_id,unit_id) REFERENCES deci_course_unit(edition_id,id),
  FOREIGN KEY (edition_id,unit_id,section_id) REFERENCES deci_course_section(edition_id,unit_id,id),
  FOREIGN KEY (edition_id,evidence_id) REFERENCES deci_content_evidence(edition_id,id),
  CHECK (lesson_no > 0 AND unit_order > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE deci_learning_target (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  edition_id BIGINT UNSIGNED NOT NULL,
  target_key VARCHAR(110) COLLATE utf8mb4_bin NOT NULL,
  target_kind VARCHAR(24) NOT NULL,
  display_text VARCHAR(255) NOT NULL COMMENT 'Preserve how the book prints grouped forms',
  emphasis_code VARCHAR(32) NULL COMMENT 'Book metadata, not a new curriculum judgment',
  evidence_id BIGINT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_deci_target_edition (edition_id,id),
  UNIQUE KEY uq_deci_target_key (edition_id,target_key),
  FOREIGN KEY (edition_id) REFERENCES deci_course_edition(id),
  FOREIGN KEY (edition_id,evidence_id) REFERENCES deci_content_evidence(edition_id,id),
  CHECK (target_kind IN ('vocabulary','phrase','pattern','phonics'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE deci_target_form (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  edition_id BIGINT UNSIGNED NOT NULL,
  target_id BIGINT UNSIGNED NOT NULL,
  surface VARCHAR(255) COLLATE utf8mb4_bin NOT NULL,
  form_kind VARCHAR(24) NOT NULL COMMENT 'head, equivalent, spelling_variant, inflection',
  locale_code VARCHAR(20) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_deci_form_scope (edition_id,id),
  UNIQUE KEY uq_deci_target_form (target_id,surface,form_kind),
  FOREIGN KEY (edition_id,target_id) REFERENCES deci_learning_target(edition_id,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE deci_target_sense (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  edition_id BIGINT UNSIGNED NOT NULL,
  target_id BIGINT UNSIGNED NOT NULL,
  sense_order SMALLINT UNSIGNED NOT NULL,
  lexical_class VARCHAR(24) NULL COMMENT 'Leave NULL when not evidenced or reviewed',
  meaning_zh VARCHAR(512) NOT NULL,
  evidence_id BIGINT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_deci_sense_target_edition (edition_id,target_id,id),
  UNIQUE KEY uq_deci_sense_target_order (target_id,sense_order),
  FOREIGN KEY (edition_id,target_id) REFERENCES deci_learning_target(edition_id,id),
  FOREIGN KEY (edition_id,evidence_id) REFERENCES deci_content_evidence(edition_id,id),
  CHECK (sense_order > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE deci_lesson_target (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  edition_id BIGINT UNSIGNED NOT NULL,
  lesson_id BIGINT UNSIGNED NOT NULL,
  target_id BIGINT UNSIGNED NOT NULL,
  sense_id BIGINT UNSIGNED NOT NULL,
  lesson_order SMALLINT UNSIGNED NOT NULL,
  teaching_role VARCHAR(16) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_deci_lesson_target_scope (edition_id,lesson_id,id),
  UNIQUE KEY uq_deci_lesson_target_role (lesson_id,sense_id,teaching_role),
  UNIQUE KEY uq_deci_lesson_target_order (lesson_id,teaching_role,lesson_order),
  FOREIGN KEY (edition_id,lesson_id) REFERENCES deci_course_lesson(edition_id,id),
  FOREIGN KEY (edition_id,target_id,sense_id) REFERENCES deci_target_sense(edition_id,target_id,id),
  CHECK (teaching_role IN ('core','review','example') AND lesson_order > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE deci_lesson_block (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  edition_id BIGINT UNSIGNED NOT NULL,
  lesson_id BIGINT UNSIGNED NOT NULL,
  block_order SMALLINT UNSIGNED NOT NULL,
  block_kind VARCHAR(24) NOT NULL COMMENT 'dialogue, reading, activity, phonics, project',
  title VARCHAR(180) NULL,
  content_json JSON NOT NULL,
  evidence_id BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_deci_lesson_block_scope (edition_id,lesson_id,id),
  UNIQUE KEY uq_deci_lesson_block_order (lesson_id,block_order),
  FOREIGN KEY (edition_id,lesson_id) REFERENCES deci_course_lesson(edition_id,id),
  FOREIGN KEY (edition_id,evidence_id) REFERENCES deci_content_evidence(edition_id,id),
  CHECK (block_order > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE deci_content_asset (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  edition_id BIGINT UNSIGNED NOT NULL,
  asset_key VARCHAR(120) COLLATE utf8mb4_bin NOT NULL,
  asset_kind VARCHAR(16) NOT NULL,
  origin_kind VARCHAR(24) NOT NULL COMMENT 'book_extract, publisher, recorded, synthetic, original',
  storage_ref VARCHAR(520) NULL,
  sha256 BINARY(32) NULL,
  duration_ms INT UNSIGNED NULL,
  rights_status VARCHAR(24) NOT NULL DEFAULT 'unverified',
  review_state VARCHAR(24) NOT NULL DEFAULT 'pending',
  evidence_id BIGINT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_deci_asset_edition (edition_id,id),
  UNIQUE KEY uq_deci_asset_kind (edition_id,id,asset_kind),
  UNIQUE KEY uq_deci_asset_key (edition_id,asset_key),
  FOREIGN KEY (edition_id) REFERENCES deci_course_edition(id),
  FOREIGN KEY (edition_id,evidence_id) REFERENCES deci_content_evidence(edition_id,id),
  CHECK (asset_kind IN ('audio','image','video'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE deci_course_cover (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  edition_id BIGINT UNSIGNED NOT NULL,
  scope_kind VARCHAR(12) NOT NULL,
  unit_id BIGINT UNSIGNED NULL,
  section_id BIGINT UNSIGNED NULL,
  lesson_id BIGINT UNSIGNED NULL,
  scope_id BIGINT UNSIGNED GENERATED ALWAYS AS (COALESCE(unit_id,section_id,lesson_id,edition_id)) STORED,
  asset_id BIGINT UNSIGNED NOT NULL,
  asset_kind VARCHAR(16) NOT NULL DEFAULT 'image',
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

CREATE TABLE deci_expression (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  edition_id BIGINT UNSIGNED NOT NULL,
  lesson_id BIGINT UNSIGNED NOT NULL,
  lesson_target_id BIGINT UNSIGNED NOT NULL,
  evidence_id BIGINT UNSIGNED NOT NULL,
  expression_key VARCHAR(96) COLLATE utf8mb4_bin NOT NULL,
  expression_kind VARCHAR(24) NOT NULL COMMENT 'sentence, dialogue_turn, passage, dialogue',
  text_en TEXT NOT NULL,
  text_zh TEXT NULL,
  origin_kind VARCHAR(32) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_deci_expression_scope (edition_id,lesson_id,id),
  UNIQUE KEY uq_deci_expression_asset (edition_id,id),
  UNIQUE KEY uq_deci_expression_key (edition_id,expression_key),
  FOREIGN KEY (edition_id,lesson_id,lesson_target_id) REFERENCES deci_lesson_target(edition_id,lesson_id,id),
  FOREIGN KEY (edition_id,evidence_id) REFERENCES deci_content_evidence(edition_id,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE deci_content_recording (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  edition_id BIGINT UNSIGNED NOT NULL,
  form_id BIGINT UNSIGNED NULL,
  expression_id BIGINT UNSIGNED NULL,
  asset_id BIGINT UNSIGNED NOT NULL,
  asset_kind VARCHAR(16) NOT NULL DEFAULT 'audio',
  spoken_text TEXT NOT NULL,
  accent_code VARCHAR(20) NOT NULL COMMENT 'Example: en-US or en-GB',
  voice_key VARCHAR(90) NOT NULL,
  pace_code VARCHAR(16) NOT NULL,
  take_no SMALLINT UNSIGNED NOT NULL DEFAULT 1,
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

CREATE TABLE deci_game_item (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  edition_id BIGINT UNSIGNED NOT NULL,
  lesson_id BIGINT UNSIGNED NOT NULL,
  lesson_target_id BIGINT UNSIGNED NOT NULL COMMENT 'Only this target earns the item evidence',
  block_id BIGINT UNSIGNED NULL,
  item_key VARCHAR(120) COLLATE utf8mb4_bin NOT NULL,
  item_revision SMALLINT UNSIGNED NOT NULL,
  variant_key VARCHAR(90) COLLATE utf8mb4_bin NOT NULL,
  game_code CHAR(3) NOT NULL,
  training_category VARCHAR(16) NOT NULL,
  ability_code VARCHAR(24) NULL COMMENT 'Completion-only modes need not assign a scored ability',
  presentation_band VARCHAR(12) NOT NULL COMMENT 'Internal face constraint for existing games, never student-selected',
  origin_kind VARCHAR(32) NOT NULL COMMENT 'editorial_adaptation, publisher_item, original',
  face_json JSON NOT NULL,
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

CREATE TABLE deci_game_item_solution (
  item_id BIGINT UNSIGNED NOT NULL,
  scoring_version VARCHAR(32) NOT NULL,
  answer_json JSON NOT NULL COMMENT 'Server-only',
  feedback_text TEXT NULL,
  PRIMARY KEY (item_id),
  FOREIGN KEY (item_id) REFERENCES deci_game_item(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE deci_game_item_asset (
  edition_id BIGINT UNSIGNED NOT NULL,
  item_id BIGINT UNSIGNED NOT NULL,
  asset_role VARCHAR(32) NOT NULL,
  slot_no SMALLINT UNSIGNED NOT NULL,
  asset_id BIGINT UNSIGNED NOT NULL,
  segment_json JSON NULL COMMENT 'Optional audio interval or image crop',
  PRIMARY KEY (item_id,asset_role,slot_no),
  FOREIGN KEY (edition_id,item_id) REFERENCES deci_game_item(edition_id,id),
  FOREIGN KEY (edition_id,asset_id) REFERENCES deci_content_asset(edition_id,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE deci_game_item_evidence (
  edition_id BIGINT UNSIGNED NOT NULL,
  item_id BIGINT UNSIGNED NOT NULL,
  evidence_id BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (item_id,evidence_id),
  FOREIGN KEY (edition_id,item_id) REFERENCES deci_game_item(edition_id,id),
  FOREIGN KEY (edition_id,evidence_id) REFERENCES deci_content_evidence(edition_id,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE deci_game_item_expression (
  edition_id BIGINT UNSIGNED NOT NULL,
  lesson_id BIGINT UNSIGNED NOT NULL,
  item_id BIGINT UNSIGNED NOT NULL,
  expression_id BIGINT UNSIGNED NOT NULL,
  expression_role VARCHAR(24) NOT NULL,
  PRIMARY KEY (item_id,expression_id,expression_role),
  FOREIGN KEY (edition_id,lesson_id,item_id) REFERENCES deci_game_item(edition_id,lesson_id,id),
  FOREIGN KEY (edition_id,lesson_id,expression_id) REFERENCES deci_expression(edition_id,lesson_id,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE deci_material_release (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  edition_id BIGINT UNSIGNED NOT NULL,
  release_no INT UNSIGNED NOT NULL,
  release_state VARCHAR(20) NOT NULL DEFAULT 'draft',
  published_at DATETIME(6) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_deci_release_edition (edition_id,id),
  UNIQUE KEY uq_deci_release_no (edition_id,release_no),
  FOREIGN KEY (edition_id) REFERENCES deci_course_edition(id),
  CHECK (release_state IN ('draft','published','retired'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE deci_material_release_item (
  edition_id BIGINT UNSIGNED NOT NULL,
  release_id BIGINT UNSIGNED NOT NULL,
  item_id BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (release_id,item_id),
  FOREIGN KEY (edition_id,release_id) REFERENCES deci_material_release(edition_id,id),
  FOREIGN KEY (edition_id,item_id) REFERENCES deci_game_item(edition_id,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE deci_learning_run (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  edition_id BIGINT UNSIGNED NOT NULL,
  release_id BIGINT UNSIGNED NOT NULL,
  unit_id BIGINT UNSIGNED NOT NULL,
  learner_key VARCHAR(90) COLLATE utf8mb4_bin NOT NULL COMMENT 'Resolved by existing auth; no foreign key to legacy data',
  game_code CHAR(3) NOT NULL,
  run_mode VARCHAR(24) NOT NULL,
  run_state VARCHAR(24) NOT NULL,
  revision_no INT UNSIGNED NOT NULL DEFAULT 0,
  opened_at DATETIME(6) NOT NULL,
  closed_at DATETIME(6) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_deci_run_release (id,release_id),
  KEY ix_deci_run_recent (learner_key,edition_id,run_state,opened_at),
  FOREIGN KEY (edition_id,release_id) REFERENCES deci_material_release(edition_id,id),
  FOREIGN KEY (edition_id,unit_id) REFERENCES deci_course_unit(edition_id,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE deci_learning_run_item (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  run_id BIGINT UNSIGNED NOT NULL,
  release_id BIGINT UNSIGNED NOT NULL,
  item_id BIGINT UNSIGNED NOT NULL,
  item_order SMALLINT UNSIGNED NOT NULL,
  layout_json JSON NULL,
  assistance_used BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (id),
  UNIQUE KEY uq_deci_run_item_scope (run_id,id),
  UNIQUE KEY uq_deci_run_item_order (run_id,item_order),
  FOREIGN KEY (run_id,release_id) REFERENCES deci_learning_run(id,release_id),
  FOREIGN KEY (release_id,item_id) REFERENCES deci_material_release_item(release_id,item_id),
  CHECK (item_order > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE deci_learning_attempt (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  run_id BIGINT UNSIGNED NOT NULL,
  run_item_id BIGINT UNSIGNED NOT NULL,
  request_key VARCHAR(128) COLLATE utf8mb4_bin NOT NULL,
  request_sha256 BINARY(32) NOT NULL,
  response_json JSON NOT NULL,
  verdict VARCHAR(24) NOT NULL,
  first_independent_marker TINYINT UNSIGNED NULL,
  submitted_at DATETIME(6) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_deci_run_attempt_request (run_id,request_key),
  UNIQUE KEY uq_deci_item_first_evidence (run_item_id,first_independent_marker),
  FOREIGN KEY (run_id,run_item_id) REFERENCES deci_learning_run_item(run_id,id),
  CHECK (first_independent_marker IS NULL OR first_independent_marker = 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE deci_learning_progress (
  learner_key VARCHAR(90) COLLATE utf8mb4_bin NOT NULL,
  edition_id BIGINT UNSIGNED NOT NULL,
  target_id BIGINT UNSIGNED NOT NULL,
  sense_id BIGINT UNSIGNED NOT NULL,
  ability_code VARCHAR(24) NOT NULL,
  training_category VARCHAR(16) NOT NULL,
  progress_state VARCHAR(24) NOT NULL,
  last_attempt_id BIGINT UNSIGNED NULL,
  due_at DATETIME(6) NULL,
  PRIMARY KEY (learner_key,sense_id,training_category,ability_code),
  KEY ix_deci_learning_review (learner_key,edition_id,due_at),
  FOREIGN KEY (edition_id,target_id,sense_id) REFERENCES deci_target_sense(edition_id,target_id,id),
  FOREIGN KEY (last_attempt_id) REFERENCES deci_learning_attempt(id),
  CHECK (training_category IN ('recognize','listen','spell','speak','phrase','sentence'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE deci_course_progress (
  learner_key VARCHAR(90) COLLATE utf8mb4_bin NOT NULL,
  edition_id BIGINT UNSIGNED NOT NULL,
  unit_id BIGINT UNSIGNED NOT NULL,
  best_stars TINYINT UNSIGNED NOT NULL DEFAULT 0,
  unlocked_at DATETIME(6) NULL,
  passed_at DATETIME(6) NULL,
  PRIMARY KEY (learner_key,edition_id,unit_id),
  FOREIGN KEY (edition_id,unit_id) REFERENCES deci_course_unit(edition_id,id),
  CHECK (best_stars BETWEEN 0 AND 3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
