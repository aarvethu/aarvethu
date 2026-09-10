 -- 017_seat_decrement_fn.sql
 -- Atomic seat decrement for admission confirmation (M2).
 --
 -- Reference (L851): co.seatsRemaining = Math.max(0, seatsRemaining - 1) —
 -- runs on admission-fee success inside the STUDENT's payment transaction.
 -- catalog.courses is college-owned data; RLS has no policy allowing a student
 -- UPDATE. A SECURITY DEFINER function owned by the superuser is the correct
 -- Postgres mechanism: the caller stays the student role, but the decrement
 -- itself is a narrowly-scoped, single-statement privileged operation that can
 -- only ever subtract 1 (floored at 0). It cannot read or modify any other
 -- column, row, or table.
 
 CREATE OR REPLACE FUNCTION platform.fn_decrement_seat(p_course_id UUID)
 RETURNS INTEGER
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = catalog, pg_temp
 AS $$
 DECLARE v_remaining INTEGER;
 BEGIN
     UPDATE catalog.courses
     SET seats_remaining = GREATEST(0, seats_remaining - 1)
     WHERE id = p_course_id
     RETURNING seats_remaining INTO v_remaining;
 
     IF v_remaining IS NULL THEN
         RAISE EXCEPTION 'course % not found', p_course_id;
     END IF;
     RETURN v_remaining;
 END $$;
 
 ALTER FUNCTION platform.fn_decrement_seat(UUID) OWNER TO aarvethu;
 GRANT EXECUTE ON FUNCTION platform.fn_decrement_seat(UUID) TO aarvethu_app;

(End of file - total 33 lines)