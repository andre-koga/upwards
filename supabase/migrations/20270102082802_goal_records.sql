-- Independently synced goals, focus and welcomed periods. The new entity is
-- additive: protocol-4 clients still sync their other data and ignore it.
-- Clients upgrading from an older build repair their goal projection once
-- per session (the old client may already have advanced the op cursor).
CREATE TABLE public.goal_records (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('goal', 'focus', 'welcome')),
  period text NOT NULL CHECK (period = 'long' OR period ~ '^[0-9]{4}(-((0[1-9])|(1[0-2])))?$'),
  name text,
  details text,
  plant text,
  parent_ids uuid[],
  legacy_parent_id uuid,
  legacy_activity_id uuid,
  done boolean NOT NULL DEFAULT false,
  completed_on date,
  focus_id uuid,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  deleted_at timestamptz,
  CHECK (kind <> 'goal' OR (name IS NOT NULL AND length(btrim(name)) > 0)),
  CHECK (kind <> 'focus' OR period = 'long'),
  CHECK (kind <> 'welcome' OR period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$')
);
CREATE INDEX goal_records_user_id_idx ON public.goal_records (user_id, id);
CREATE UNIQUE INDEX goal_records_metadata_key ON public.goal_records (user_id, kind, period) WHERE kind <> 'goal';
ALTER TABLE public.goal_records ENABLE ROW LEVEL SECURITY;
CREATE POLICY goal_records_own_read ON public.goal_records FOR SELECT TO authenticated USING (auth.uid() = user_id);
REVOKE ALL ON public.goal_records FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.goal_records TO authenticated;

ALTER FUNCTION public.submit_sync_operations_ungated(jsonb)
  RENAME TO submit_sync_operations_before_goal_records;
REVOKE ALL ON FUNCTION public.submit_sync_operations_before_goal_records(jsonb) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.submit_sync_operations_ungated(ops jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  op jsonb;
  results jsonb := '[]'::jsonb;
  other_ops jsonb := '[]'::jsonb;
  op_id uuid;
  eid uuid;
  incoming goal_records%ROWTYPE;
  existing goal_records%ROWTYPE;
  base_ts timestamptz;
  op_status text;
  prior_status text;
  seq bigint;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  FOR op IN SELECT * FROM jsonb_array_elements(COALESCE(ops, '[]'::jsonb)) LOOP
    IF op->>'entity_type' IS DISTINCT FROM 'goal_record' THEN
      other_ops := other_ops || jsonb_build_array(op);
      CONTINUE;
    END IF;
    op_id := NULL;
    BEGIN
      op_id := (op->>'operation_id')::uuid;
      eid := (op->>'entity_id')::uuid;
      IF op_id IS NULL OR eid IS NULL OR op->>'operation_type' IS DISTINCT FROM 'projection.upsert' THEN
        RAISE EXCEPTION 'invalid goal operation';
      END IF;
      -- Serialize concurrent writes (including the first insert) to the same
      -- entity and retries of the same operation, before testing the revision.
      PERFORM pg_advisory_xact_lock(hashtextextended('goal-account:' || uid::text, 0));
      PERFORM pg_advisory_xact_lock(hashtextextended('goal-record:' || eid::text, 0));
      SELECT server_sequence, status INTO seq, prior_status FROM sync_operations
        WHERE user_id = uid AND operation_id = op_id;
      IF FOUND THEN
        results := results || jsonb_build_array(jsonb_build_object(
          'operation_id', op_id, 'status', CASE WHEN prior_status = 'conflict' THEN 'conflict' ELSE 'duplicate' END, 'server_sequence', seq));
        CONTINUE;
      END IF;

      SELECT * INTO existing FROM goal_records WHERE id = eid;
      IF FOUND AND existing.user_id <> uid THEN RAISE EXCEPTION 'goal belongs to another account'; END IF;
      IF op->'payload'->'row'->>'user_id' IS NOT NULL AND (op->'payload'->'row'->>'user_id')::uuid <> uid THEN
        RAISE EXCEPTION 'goal account mismatch';
      END IF;
      incoming := jsonb_populate_record(NULL::goal_records, op->'payload'->'row');
      incoming.id := eid;
      incoming.user_id := uid;
      incoming.created_at := COALESCE(existing.created_at, incoming.created_at, now());
      incoming.done := COALESCE(incoming.done, false);
      IF incoming.updated_at IS NULL THEN RAISE EXCEPTION 'goal revision is required'; END IF;
      IF existing.id IS NOT NULL AND (incoming.kind IS DISTINCT FROM existing.kind OR incoming.period IS DISTINCT FROM existing.period) THEN
        RAISE EXCEPTION 'goal identity cannot change';
      END IF;
      base_ts := NULLIF(op->>'base_revision', '')::timestamptz;
      op_status := 'accepted';
      IF existing.id IS NOT NULL AND (base_ts IS DISTINCT FROM existing.updated_at OR incoming.updated_at <= existing.updated_at) THEN
        op_status := 'conflict';
      END IF;
      IF existing.id IS NULL AND base_ts IS NOT NULL THEN
        RAISE EXCEPTION 'goal base revision does not exist';
      END IF;
      IF op_status = 'accepted' THEN
        INSERT INTO goal_records SELECT (incoming).*
        ON CONFLICT (id) DO UPDATE SET
          name = EXCLUDED.name, details = EXCLUDED.details, plant = EXCLUDED.plant,
          parent_ids = EXCLUDED.parent_ids, legacy_parent_id = EXCLUDED.legacy_parent_id,
          legacy_activity_id = EXCLUDED.legacy_activity_id, done = EXCLUDED.done,
          completed_on = EXCLUDED.completed_on, focus_id = EXCLUDED.focus_id,
          updated_at = EXCLUDED.updated_at, deleted_at = EXCLUDED.deleted_at
        WHERE goal_records.user_id = uid;
      END IF;
      INSERT INTO sync_operations (user_id, operation_id, device_id, entity_type, entity_id, operation_type, payload, base_revision, status)
      VALUES (uid, op_id, COALESCE(op->>'device_id', 'unknown'), 'goal_record', eid,
        'projection.upsert', jsonb_build_object('row', to_jsonb(incoming) - 'user_id'), op->>'base_revision', op_status)
      RETURNING server_sequence INTO seq;
      results := results || jsonb_build_array(jsonb_build_object('operation_id', op_id, 'status', op_status, 'server_sequence', seq));
    EXCEPTION WHEN OTHERS THEN
      results := results || jsonb_build_array(jsonb_build_object('operation_id', COALESCE(op_id, '00000000-0000-0000-0000-000000000000'::uuid),
        'status', 'error', 'server_sequence', 0, 'detail', SQLERRM));
    END;
  END LOOP;
  IF jsonb_array_length(other_ops) > 0 THEN
    results := results || submit_sync_operations_before_goal_records(other_ops);
  END IF;
  RETURN results;
END;
$$;
ALTER FUNCTION public.submit_sync_operations_ungated(jsonb) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.submit_sync_operations_ungated(jsonb) FROM PUBLIC, anon, authenticated;

-- Add the new rows to the existing account-scoped snapshot, including tombstones.
-- Keep the same snapshot statement (and thus MVCC snapshot) for sequence and data.
CREATE OR REPLACE FUNCTION pull_sync_snapshot_ungated()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
SET statement_timeout = '50s'
AS $$
DECLARE
  uid UUID := auth.uid();
  seq BIGINT;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;

  SELECT COALESCE(MAX(server_sequence), 0) INTO seq
  FROM sync_operations
  WHERE user_id = uid;

  RETURN jsonb_build_object(
    'server_sequence', seq,
    'activity_groups', COALESCE(
      (SELECT jsonb_agg(to_jsonb(t)) FROM activity_groups t WHERE t.user_id = uid),
      '[]'::jsonb
    ),
    'activities', COALESCE(
      (SELECT jsonb_agg(to_jsonb(t)) FROM activities t WHERE t.user_id = uid),
      '[]'::jsonb
    ),
    'daily_entries', COALESCE(
      (SELECT jsonb_agg(to_jsonb(t)) FROM daily_entries t WHERE t.user_id = uid),
      '[]'::jsonb
    ),
    'activity_periods', COALESCE(
      (
        SELECT jsonb_agg(to_jsonb(t))
        FROM activity_periods t
        WHERE t.user_id = uid
          AND (
            t.end_time IS NULL
            OR t.start_time IS DISTINCT FROM t.end_time
          )
      ),
      '[]'::jsonb
    ),
    'journal_entries', COALESCE(
      (SELECT jsonb_agg(to_jsonb(t)) FROM journal_entries t WHERE t.user_id = uid),
      '[]'::jsonb
    ),
    'one_time_tasks', COALESCE(
      (SELECT jsonb_agg(to_jsonb(t)) FROM one_time_tasks t WHERE t.user_id = uid),
      '[]'::jsonb
    ),
    'memories', COALESCE(
      (SELECT jsonb_agg(to_jsonb(m) ORDER BY m.created_at)
       FROM memories m WHERE m.user_id = uid),
      '[]'::jsonb
    ),
    'journal_entry_revisions', COALESCE(
      (SELECT jsonb_agg(to_jsonb(r) ORDER BY r.created_at)
       FROM journal_entry_revisions r WHERE r.user_id = uid),
      '[]'::jsonb
    ),
    'personality_sittings', COALESCE(
      (SELECT jsonb_agg(to_jsonb(s) ORDER BY s.started_at)
       FROM personality_sittings s WHERE s.user_id = uid),
      '[]'::jsonb
    ),
    'journal_readings', COALESCE(
      (SELECT jsonb_agg(to_jsonb(r) ORDER BY r.created_at)
       FROM journal_readings r WHERE r.user_id = uid),
      '[]'::jsonb
    ),
    'goal_records', COALESCE(
      (SELECT jsonb_agg(to_jsonb(g) ORDER BY g.created_at) FROM goal_records g WHERE g.user_id = uid),
      '[]'::jsonb
    ),
    'question_answers', COALESCE(
      (SELECT jsonb_agg(to_jsonb(a) ORDER BY a.answered_on)
       FROM question_answers a WHERE a.user_id = uid),
      '[]'::jsonb
    )
  );
END;
$$;

ALTER FUNCTION pull_sync_snapshot_ungated() OWNER TO postgres;
REVOKE ALL ON FUNCTION pull_sync_snapshot_ungated()
  FROM PUBLIC, anon, authenticated;

