-- 151_razorpay_gateway.sql
-- Razorpay payment gateway ledger (V4 payments): gateway orders, webhook inbox,
-- gateway refunds and gateway disputes. Reuses the existing crm wallet ledger
-- (crm.wallets / crm.wallet_txns / crm.credit_lots) and catalog.college_invoices
-- — no duplicate wallet tables.
--
-- Money safety: every state transition runs through a SECURITY DEFINER function
-- that locks the order row (SELECT ... FOR UPDATE). A partial UNIQUE index on
-- crm.wallet_txns(ref_type, ref_id) guarantees one gateway order/refund can
-- write at most ONE ledger entry, even when order.paid, payment.captured and
-- the browser callback verify concurrently.
--
-- Depends on 005 (catalog.colleges), 041/044 (crm wallets), 059
-- (catalog.college_invoices), 115 (credit_lots), 116/117 (sponsor config).

CREATE SCHEMA IF NOT EXISTS payments;

-- ═══ 1. payments.gateway_orders ═══
CREATE TABLE IF NOT EXISTS payments.gateway_orders (
    id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_type          TEXT        NOT NULL CHECK (owner_type IN ('guide', 'college')),
    owner_user_id       UUID        NOT NULL REFERENCES platform.users(id) ON DELETE CASCADE,
    college_id          UUID        REFERENCES catalog.colleges(id) ON DELETE SET NULL,
    purpose             TEXT        NOT NULL CHECK (purpose IN ('guide_wallet_topup', 'college_sponsor_topup')),
    amount_paise        BIGINT      NOT NULL CHECK (amount_paise >= 100 AND amount_paise <= 100000000 AND amount_paise % 100 = 0),
    currency            TEXT        NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
    receipt             TEXT        NOT NULL UNIQUE CHECK (char_length(receipt) BETWEEN 8 AND 40),
    provider            TEXT        NOT NULL DEFAULT 'razorpay',
    provider_order_id   TEXT        UNIQUE,
    provider_payment_id TEXT        UNIQUE,
    status              TEXT        NOT NULL DEFAULT 'creating'
                                    CHECK (status IN ('creating', 'created', 'attempted', 'captured', 'failed',
                                                      'refunded', 'partially_refunded', 'disputed')),
    credited_at         TIMESTAMPTZ,
    credited_credits    INTEGER     CHECK (credited_credits IS NULL OR credited_credits > 0),
    error_code          TEXT        NOT NULL DEFAULT '',
    error_reason        TEXT        NOT NULL DEFAULT '',
    error_source        TEXT        NOT NULL DEFAULT '',
    metadata            JSONB       NOT NULL DEFAULT '{}'::jsonb,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT ck_gateway_orders_owner CHECK (
        (purpose = 'guide_wallet_topup' AND owner_type = 'guide' AND college_id IS NULL) OR
        (purpose = 'college_sponsor_topup' AND owner_type = 'college' AND college_id IS NOT NULL)
    ),
    CONSTRAINT ck_gateway_orders_currency CHECK (
        (credited_at IS NULL) OR (credited_credits IS NOT NULL)
    )
);

CREATE INDEX IF NOT EXISTS idx_gateway_orders_owner_created
    ON payments.gateway_orders(owner_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_gateway_orders_college_created
    ON payments.gateway_orders(college_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_gateway_orders_status
    ON payments.gateway_orders(status, created_at DESC);

DROP TRIGGER IF EXISTS tr_gateway_orders_updated_at ON payments.gateway_orders;
CREATE TRIGGER tr_gateway_orders_updated_at BEFORE UPDATE ON payments.gateway_orders
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- ═══ 2. payments.gateway_webhook_events (dedup inbox) ═══
CREATE TABLE IF NOT EXISTS payments.gateway_webhook_events (
    id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id            TEXT        NOT NULL UNIQUE CHECK (char_length(event_id) BETWEEN 3 AND 200),
    event_type          TEXT        NOT NULL CHECK (char_length(event_type) BETWEEN 3 AND 100),
    provider_order_id   TEXT        NOT NULL DEFAULT '',
    provider_payment_id TEXT        NOT NULL DEFAULT '',
    signature_valid     BOOLEAN     NOT NULL DEFAULT true,
    payload             JSONB       NOT NULL DEFAULT '{}'::jsonb,
    process_status      TEXT        NOT NULL DEFAULT 'received'
                                    CHECK (process_status IN ('received', 'processed', 'ignored', 'failed')),
    attempts            INTEGER     NOT NULL DEFAULT 1 CHECK (attempts >= 0),
    last_error          TEXT        NOT NULL DEFAULT '',
    received_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    processed_at        TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_gateway_webhook_events_order
    ON payments.gateway_webhook_events(provider_order_id);
CREATE INDEX IF NOT EXISTS idx_gateway_webhook_events_type
    ON payments.gateway_webhook_events(event_type, received_at DESC);

-- ═══ 3. payments.gateway_refunds ═══
CREATE TABLE IF NOT EXISTS payments.gateway_refunds (
    id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id            UUID        REFERENCES payments.gateway_orders(id) ON DELETE RESTRICT,
    provider_payment_id TEXT        NOT NULL DEFAULT '',
    provider_refund_id  TEXT        UNIQUE,
    amount_paise        BIGINT      NOT NULL CHECK (amount_paise >= 0),
    speed               TEXT        NOT NULL DEFAULT 'normal' CHECK (speed IN ('normal', 'optimum')),
    status              TEXT        NOT NULL DEFAULT 'creating'
                                    CHECK (status IN ('creating', 'pending', 'processed', 'failed')),
    is_auto_refund      BOOLEAN     NOT NULL DEFAULT false,
    requested_by        UUID        REFERENCES platform.users(id) ON DELETE SET NULL,
    ledger_txn_id       UUID        REFERENCES crm.wallet_txns(id) ON DELETE SET NULL,
    error_message       TEXT        NOT NULL DEFAULT '',
    payload             JSONB       NOT NULL DEFAULT '{}'::jsonb,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    processed_at        TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_gateway_refunds_order
    ON payments.gateway_refunds(order_id, created_at DESC);

DROP TRIGGER IF EXISTS tr_gateway_refunds_updated_at ON payments.gateway_refunds;
CREATE TRIGGER tr_gateway_refunds_updated_at BEFORE UPDATE ON payments.gateway_refunds
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- ═══ 4. payments.gateway_disputes ═══
CREATE TABLE IF NOT EXISTS payments.gateway_disputes (
    id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id            UUID        REFERENCES payments.gateway_orders(id) ON DELETE SET NULL,
    provider_dispute_id TEXT        NOT NULL UNIQUE,
    provider_payment_id TEXT        NOT NULL DEFAULT '',
    amount_paise        BIGINT      NOT NULL DEFAULT 0 CHECK (amount_paise >= 0),
    status              TEXT        NOT NULL
                                    CHECK (status IN ('created', 'action_required', 'under_review', 'won', 'lost', 'closed')),
    reason_code         TEXT        NOT NULL DEFAULT '',
    payload             JSONB       NOT NULL DEFAULT '{}'::jsonb,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_gateway_disputes_order
    ON payments.gateway_disputes(order_id);

DROP TRIGGER IF EXISTS tr_gateway_disputes_updated_at ON payments.gateway_disputes;
CREATE TRIGGER tr_gateway_disputes_updated_at BEFORE UPDATE ON payments.gateway_disputes
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- ═══ 5. Exactly-once ledger guard ═══
-- One gateway order or gateway refund can write at most one crm.wallet_txns row.
CREATE UNIQUE INDEX IF NOT EXISTS uq_wallet_txns_gateway_ref
    ON crm.wallet_txns(ref_type, ref_id)
    WHERE ref_type IN ('gateway_order', 'gateway_refund') AND ref_id IS NOT NULL;

-- ═══ 6. RLS ═══
ALTER TABLE payments.gateway_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments.gateway_orders FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS gateway_orders_owner ON payments.gateway_orders;
CREATE POLICY gateway_orders_owner ON payments.gateway_orders FOR SELECT
    USING (owner_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
DROP POLICY IF EXISTS gateway_orders_staff ON payments.gateway_orders;
CREATE POLICY gateway_orders_staff ON payments.gateway_orders FOR SELECT
    USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));

ALTER TABLE payments.gateway_webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments.gateway_webhook_events FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS gateway_webhook_events_staff ON payments.gateway_webhook_events;
CREATE POLICY gateway_webhook_events_staff ON payments.gateway_webhook_events FOR SELECT
    USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));

ALTER TABLE payments.gateway_refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments.gateway_refunds FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS gateway_refunds_staff ON payments.gateway_refunds;
CREATE POLICY gateway_refunds_staff ON payments.gateway_refunds FOR SELECT
    USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));

ALTER TABLE payments.gateway_disputes ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments.gateway_disputes FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS gateway_disputes_staff ON payments.gateway_disputes;
CREATE POLICY gateway_disputes_staff ON payments.gateway_disputes FOR SELECT
    USING (current_setting('app.current_user_role', true) IN ('admin', 'support'));

-- ═══ 7. Order creation / lifecycle functions ═══
CREATE OR REPLACE FUNCTION payments.fn_create_order(
    p_purpose TEXT, p_college_id UUID, p_amount_paise BIGINT, p_receipt TEXT,
    p_metadata JSONB DEFAULT '{}'::jsonb)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = payments, platform, pg_temp
AS $$
DECLARE
    v_actor        UUID := NULLIF(current_setting('app.current_user_id', true), '')::uuid;
    v_role         TEXT := current_setting('app.current_user_role', true);
    v_owner_type   TEXT;
    v_college      UUID;
    v_user_college UUID;
    v_id           UUID;
BEGIN
    IF v_actor IS NULL THEN
        RAISE EXCEPTION 'authentication required' USING ERRCODE = '42501';
    END IF;
    IF p_purpose = 'guide_wallet_topup' THEN
        IF v_role <> 'guide' THEN
            RAISE EXCEPTION 'guide role required' USING ERRCODE = '42501';
        END IF;
        IF p_college_id IS NOT NULL THEN
            RAISE EXCEPTION 'college must be empty' USING ERRCODE = '22023';
        END IF;
        v_owner_type := 'guide';
        v_college := NULL;
    ELSIF p_purpose = 'college_sponsor_topup' THEN
        IF v_role <> 'college' THEN
            RAISE EXCEPTION 'college role required' USING ERRCODE = '42501';
        END IF;
        SELECT college_id INTO v_user_college
          FROM platform.users WHERE id = v_actor AND role = 'college';
        IF v_user_college IS NULL OR p_college_id IS DISTINCT FROM v_user_college THEN
            RAISE EXCEPTION 'college scope required' USING ERRCODE = '42501';
        END IF;
        v_owner_type := 'college';
        v_college := v_user_college;
    ELSE
        RAISE EXCEPTION 'invalid purpose' USING ERRCODE = '22023';
    END IF;
    IF p_amount_paise IS NULL OR p_amount_paise < 100 OR p_amount_paise > 100000000
       OR p_amount_paise % 100 <> 0 THEN
        RAISE EXCEPTION 'invalid amount' USING ERRCODE = '22023';
    END IF;
    IF p_receipt IS NULL OR char_length(p_receipt) < 8 OR char_length(p_receipt) > 40 THEN
        RAISE EXCEPTION 'invalid receipt' USING ERRCODE = '22023';
    END IF;

    INSERT INTO payments.gateway_orders
        (owner_type, owner_user_id, college_id, purpose, amount_paise, currency,
         receipt, status, metadata)
    VALUES (v_owner_type, v_actor, v_college, p_purpose, p_amount_paise, 'INR',
            p_receipt, 'creating', COALESCE(p_metadata, '{}'::jsonb))
    RETURNING id INTO v_id;
    RETURN v_id;
END $$;

ALTER FUNCTION payments.fn_create_order(TEXT, UUID, BIGINT, TEXT, JSONB) OWNER TO neondb_owner;
REVOKE ALL ON FUNCTION payments.fn_create_order(TEXT, UUID, BIGINT, TEXT, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION payments.fn_create_order(TEXT, UUID, BIGINT, TEXT, JSONB) TO aarvethu_app;

CREATE OR REPLACE FUNCTION payments.fn_order_mark_created(
    p_order_id UUID, p_provider_order_id TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = payments, pg_temp
AS $$
DECLARE
    v_actor UUID := NULLIF(current_setting('app.current_user_id', true), '')::uuid;
    v_role  TEXT := current_setting('app.current_user_role', true);
BEGIN
    UPDATE payments.gateway_orders
       SET provider_order_id = p_provider_order_id,
           status = 'created',
           updated_at = now()
     WHERE id = p_order_id
       AND status = 'creating'
       AND (owner_user_id = v_actor OR v_role IN ('admin', 'support'));
    IF NOT FOUND THEN
        RAISE EXCEPTION 'order not found or not pending creation' USING ERRCODE = 'P0002';
    END IF;
END $$;

ALTER FUNCTION payments.fn_order_mark_created(UUID, TEXT) OWNER TO neondb_owner;
REVOKE ALL ON FUNCTION payments.fn_order_mark_created(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION payments.fn_order_mark_created(UUID, TEXT) TO aarvethu_app;

CREATE OR REPLACE FUNCTION payments.fn_order_mark_create_failed(
    p_order_id UUID, p_code TEXT, p_reason TEXT, p_source TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = payments, pg_temp
AS $$
DECLARE
    v_actor UUID := NULLIF(current_setting('app.current_user_id', true), '')::uuid;
    v_role  TEXT := current_setting('app.current_user_role', true);
BEGIN
    UPDATE payments.gateway_orders
       SET status = 'failed',
           error_code = COALESCE(p_code, ''),
           error_reason = COALESCE(p_reason, ''),
           error_source = COALESCE(p_source, ''),
           updated_at = now()
     WHERE id = p_order_id
       AND status = 'creating'
       AND (owner_user_id = v_actor OR v_role IN ('admin', 'support'));
END $$;

ALTER FUNCTION payments.fn_order_mark_create_failed(UUID, TEXT, TEXT, TEXT) OWNER TO neondb_owner;
REVOKE ALL ON FUNCTION payments.fn_order_mark_create_failed(UUID, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION payments.fn_order_mark_create_failed(UUID, TEXT, TEXT, TEXT) TO aarvethu_app;

-- Callback verify: owner proves the payment belongs to their order. Marks the
-- order attempted; crediting itself happens through payments.fn_credit_order so
-- the browser callback and the webhook share one idempotent credit path.
CREATE OR REPLACE FUNCTION payments.fn_order_mark_attempted(
    p_order_id UUID, p_provider_payment_id TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = payments, pg_temp
AS $$
DECLARE
    v_actor UUID := NULLIF(current_setting('app.current_user_id', true), '')::uuid;
    v_order payments.gateway_orders%ROWTYPE;
BEGIN
    SELECT * INTO v_order FROM payments.gateway_orders WHERE id = p_order_id FOR UPDATE;
    IF NOT FOUND OR v_order.owner_user_id IS DISTINCT FROM v_actor THEN
        RETURN 'not_found';
    END IF;
    IF v_order.status IN ('captured', 'partially_refunded', 'refunded', 'disputed') THEN
        RETURN 'already_captured';
    END IF;
    IF p_provider_payment_id IS NULL OR p_provider_payment_id = '' THEN
        RAISE EXCEPTION 'payment id required' USING ERRCODE = '22023';
    END IF;
    UPDATE payments.gateway_orders
       SET provider_payment_id = COALESCE(provider_payment_id, p_provider_payment_id),
           status = 'attempted',
           updated_at = now()
     WHERE id = p_order_id;
    RETURN 'attempted';
END $$;

ALTER FUNCTION payments.fn_order_mark_attempted(UUID, TEXT) OWNER TO neondb_owner;
REVOKE ALL ON FUNCTION payments.fn_order_mark_attempted(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION payments.fn_order_mark_attempted(UUID, TEXT) TO aarvethu_app;

-- ═══ 8. The single idempotent credit path (webhook + callback verify) ═══
-- Asserts paid amount/currency against the DB order, locks the row, credits the
-- owner's wallet exactly once (unique index + credited_at guard), records the
-- college invoice + sponsored flag for college top-ups. Returns one of:
-- 'credited' | 'already_credited' | 'amount_mismatch' | 'order_not_found' |
-- 'already_refunded'.
CREATE OR REPLACE FUNCTION payments.fn_credit_order(
    p_order_id UUID, p_provider_payment_id TEXT, p_paid_paise BIGINT,
    p_currency TEXT, p_source TEXT DEFAULT 'webhook')
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = payments, platform, crm, catalog, system, pg_temp
AS $$
DECLARE
    v_order     payments.gateway_orders%ROWTYPE;
    v_credits   INTEGER;
    v_kind      TEXT;
    v_balance   INTEGER;
    v_txn       UUID;
    v_invoice   UUID;
    v_rate      NUMERIC(10,2) := 1;
    v_pay_id    TEXT;
BEGIN
    SELECT * INTO v_order FROM payments.gateway_orders WHERE id = p_order_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN 'order_not_found';
    END IF;

    IF v_order.amount_paise IS DISTINCT FROM p_paid_paise
       OR v_order.currency IS DISTINCT FROM COALESCE(p_currency, '') THEN
        UPDATE payments.gateway_orders
           SET error_code = 'AMOUNT_MISMATCH',
               error_reason = 'amount_or_currency_mismatch',
               error_source = COALESCE(p_source, 'webhook'),
               updated_at = now()
         WHERE id = p_order_id;
        RETURN 'amount_mismatch';
    END IF;

    IF v_order.credited_at IS NOT NULL
       OR v_order.status IN ('captured', 'partially_refunded', 'refunded', 'disputed') THEN
        IF v_order.provider_payment_id IS NULL
           AND p_provider_payment_id IS NOT NULL AND p_provider_payment_id <> '' THEN
            UPDATE payments.gateway_orders
               SET provider_payment_id = p_provider_payment_id, updated_at = now()
             WHERE id = p_order_id;
        END IF;
        RETURN 'already_credited';
    END IF;

    IF v_order.status = 'refunded' THEN
        RETURN 'already_refunded';
    END IF;

    IF EXISTS (SELECT 1 FROM crm.wallet_txns
                WHERE ref_type = 'gateway_order' AND ref_id = p_order_id) THEN
        UPDATE payments.gateway_orders
           SET status = 'captured',
               credited_at = COALESCE(credited_at, now()),
               credited_credits = COALESCE(credited_credits, (amount_paise / 100)::int),
               updated_at = now()
         WHERE id = p_order_id;
        RETURN 'already_credited';
    END IF;

    v_credits := (v_order.amount_paise / 100)::int;
    IF v_credits <= 0 THEN
        RETURN 'amount_mismatch';
    END IF;
    v_kind := CASE WHEN v_order.owner_type = 'guide' THEN 'topup' ELSE 'sponsor_topup' END;
    v_pay_id := COALESCE(NULLIF(p_provider_payment_id, ''), v_order.provider_payment_id);

    UPDATE payments.gateway_orders
       SET provider_payment_id = COALESCE(NULLIF(p_provider_payment_id, ''), provider_payment_id),
           status = 'captured',
           credited_at = now(),
           credited_credits = v_credits,
           error_code = '',
           error_reason = '',
           error_source = '',
           updated_at = now()
     WHERE id = p_order_id;

    INSERT INTO crm.wallets(user_id, balance) VALUES (v_order.owner_user_id, 0)
    ON CONFLICT (user_id) DO NOTHING;
    SELECT balance INTO v_balance FROM crm.wallets WHERE user_id = v_order.owner_user_id FOR UPDATE;
    v_balance := v_balance + v_credits;
    UPDATE crm.wallets SET balance = v_balance, updated_at = now()
     WHERE user_id = v_order.owner_user_id;

    INSERT INTO crm.wallet_txns(user_id, kind, amount, balance_after, ref_type, ref_id, note)
    VALUES (v_order.owner_user_id, v_kind::public.crm_wallet_kind, v_credits, v_balance, 'gateway_order', p_order_id,
            CASE WHEN v_kind = 'topup' THEN 'Razorpay wallet top-up ' ELSE 'Razorpay sponsorship credits top-up ' END || v_order.receipt)
    RETURNING id INTO v_txn;

    INSERT INTO crm.credit_lots(user_id, credits, remaining, source, expires_at, txn_id)
    VALUES (v_order.owner_user_id, v_credits, v_credits, v_kind,
            now() + make_interval(days => GREATEST(1, COALESCE(
                NULLIF(system.fn_get_app_config('pricing_master')->>'credit_validity_days', '')::int, 365))),
            v_txn);

    IF v_order.owner_type = 'college' AND v_order.college_id IS NOT NULL THEN
        BEGIN
            v_rate := COALESCE(
                NULLIF(system.fn_get_app_config('sponsor_config')->>'inr_per_credit', '')::numeric, 1);
        EXCEPTION WHEN OTHERS THEN
            v_rate := 1;
        END;
        IF v_rate <= 0 THEN
            v_rate := 1;
        END IF;
        INSERT INTO catalog.college_invoices
            (invoice_number, college_id, credits, inr_per_credit, subtotal, tax_amount,
             total_amount, status, gateway, txn_id)
        VALUES ('ARV-INV-' || to_char(now(), 'YYYY') || '-' ||
                    lpad(nextval('catalog.college_invoice_seq')::text, 6, '0'),
                v_order.college_id, v_credits, v_rate, v_rate * v_credits, 0, v_rate * v_credits,
                'paid', 'razorpay', COALESCE(v_pay_id, v_order.receipt))
        RETURNING id INTO v_invoice;
        UPDATE catalog.colleges SET sponsored = true WHERE id = v_order.college_id;
    END IF;

    RETURN 'credited';
END $$;

ALTER FUNCTION payments.fn_credit_order(UUID, TEXT, BIGINT, TEXT, TEXT) OWNER TO neondb_owner;
REVOKE ALL ON FUNCTION payments.fn_credit_order(UUID, TEXT, BIGINT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION payments.fn_credit_order(UUID, TEXT, BIGINT, TEXT, TEXT) TO aarvethu_app;

CREATE OR REPLACE FUNCTION payments.fn_mark_payment_failed(
    p_order_id UUID, p_provider_payment_id TEXT, p_code TEXT, p_reason TEXT, p_source TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = payments, pg_temp
AS $$
DECLARE
    v_order payments.gateway_orders%ROWTYPE;
BEGIN
    SELECT * INTO v_order FROM payments.gateway_orders WHERE id = p_order_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN 'order_not_found';
    END IF;
    -- A delayed failure must never overwrite an already-captured order.
    IF v_order.credited_at IS NOT NULL
       OR v_order.status IN ('captured', 'partially_refunded', 'refunded', 'disputed') THEN
        RETURN 'ignored_already_captured';
    END IF;
    UPDATE payments.gateway_orders
       SET provider_payment_id = COALESCE(provider_payment_id, NULLIF(p_provider_payment_id, '')),
           status = 'failed',
           error_code = COALESCE(p_code, ''),
           error_reason = COALESCE(p_reason, ''),
           error_source = COALESCE(p_source, 'webhook'),
           updated_at = now()
     WHERE id = p_order_id;
    RETURN 'failed';
END $$;

ALTER FUNCTION payments.fn_mark_payment_failed(UUID, TEXT, TEXT, TEXT, TEXT) OWNER TO neondb_owner;
REVOKE ALL ON FUNCTION payments.fn_mark_payment_failed(UUID, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION payments.fn_mark_payment_failed(UUID, TEXT, TEXT, TEXT, TEXT) TO aarvethu_app;

-- ═══ 9. Admin refund begin / complete ═══
CREATE OR REPLACE FUNCTION payments.fn_begin_refund(
    p_order_id UUID, p_amount_paise BIGINT, p_speed TEXT DEFAULT 'normal')
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = payments, pg_temp
AS $$
DECLARE
    v_role      TEXT := current_setting('app.current_user_role', true);
    v_actor     UUID := NULLIF(current_setting('app.current_user_id', true), '')::uuid;
    v_order     payments.gateway_orders%ROWTYPE;
    v_pending   BIGINT := 0;
    v_remaining BIGINT;
    v_id        UUID;
BEGIN
    IF v_role <> 'admin' THEN
        RAISE EXCEPTION 'admin role required' USING ERRCODE = '42501';
    END IF;
    SELECT * INTO v_order FROM payments.gateway_orders WHERE id = p_order_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'order not found' USING ERRCODE = 'P0002';
    END IF;
    IF v_order.credited_at IS NULL
       OR v_order.status NOT IN ('captured', 'partially_refunded', 'disputed') THEN
        RAISE EXCEPTION 'order is not captured' USING ERRCODE = '22023';
    END IF;
    IF p_amount_paise IS NULL OR p_amount_paise <= 0 THEN
        RAISE EXCEPTION 'refund amount must be positive' USING ERRCODE = '22023';
    END IF;
    IF p_speed NOT IN ('normal', 'optimum') THEN
        RAISE EXCEPTION 'invalid refund speed' USING ERRCODE = '22023';
    END IF;
    SELECT COALESCE(SUM(amount_paise), 0) INTO v_pending
      FROM payments.gateway_refunds
     WHERE order_id = p_order_id AND status IN ('creating', 'pending', 'processed');
    v_remaining := v_order.amount_paise - v_pending;
    IF p_amount_paise > v_remaining THEN
        RAISE EXCEPTION 'refund exceeds remaining captured amount' USING ERRCODE = '22023';
    END IF;

    INSERT INTO payments.gateway_refunds
        (order_id, provider_payment_id, amount_paise, speed, status, requested_by)
    VALUES (p_order_id, COALESCE(v_order.provider_payment_id, ''), p_amount_paise, p_speed,
            'creating', v_actor)
    RETURNING id INTO v_id;
    RETURN v_id;
END $$;

ALTER FUNCTION payments.fn_begin_refund(UUID, BIGINT, TEXT) OWNER TO neondb_owner;
REVOKE ALL ON FUNCTION payments.fn_begin_refund(UUID, BIGINT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION payments.fn_begin_refund(UUID, BIGINT, TEXT) TO aarvethu_app;

CREATE OR REPLACE FUNCTION payments.fn_refund_result(
    p_refund_id UUID, p_provider_refund_id TEXT, p_status TEXT, p_error TEXT DEFAULT '')
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = payments, pg_temp
AS $$
BEGIN
    UPDATE payments.gateway_refunds
       SET provider_refund_id = COALESCE(NULLIF(p_provider_refund_id, ''), provider_refund_id),
           status = CASE WHEN p_status = 'failed' THEN 'failed' ELSE 'pending' END,
           error_message = CASE WHEN p_status = 'failed' THEN COALESCE(p_error, 'gateway refund failed') ELSE '' END,
           updated_at = now()
     WHERE id = p_refund_id AND processed_at IS NULL;
END $$;

ALTER FUNCTION payments.fn_refund_result(UUID, TEXT, TEXT, TEXT) OWNER TO neondb_owner;
REVOKE ALL ON FUNCTION payments.fn_refund_result(UUID, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION payments.fn_refund_result(UUID, TEXT, TEXT, TEXT) TO aarvethu_app;

-- ═══ 10. Webhook refund application ═══
CREATE OR REPLACE FUNCTION payments.fn_apply_refund(
    p_provider_refund_id TEXT, p_order_id UUID, p_provider_payment_id TEXT,
    p_amount_paise BIGINT, p_speed TEXT, p_status TEXT, p_is_auto_refund BOOLEAN,
    p_payload JSONB DEFAULT '{}'::jsonb)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = payments, crm, pg_temp
AS $$
DECLARE
    v_refund   payments.gateway_refunds%ROWTYPE;
    v_order    payments.gateway_orders%ROWTYPE;
    v_order_id UUID;
    v_credits  INTEGER;
    v_balance  INTEGER;
    v_deduct   INTEGER := 0;
    v_txn      UUID;
    v_refunded BIGINT := 0;
BEGIN
    IF p_provider_refund_id IS NULL OR p_provider_refund_id = '' THEN
        RETURN 'invalid_refund';
    END IF;
    IF p_status NOT IN ('created', 'processed', 'failed') THEN
        RETURN 'invalid_status';
    END IF;

    SELECT * INTO v_refund FROM payments.gateway_refunds
     WHERE provider_refund_id = p_provider_refund_id FOR UPDATE;
    IF NOT FOUND THEN
        v_order_id := p_order_id;
        IF v_order_id IS NULL THEN
            SELECT id INTO v_order_id FROM payments.gateway_orders
             WHERE provider_payment_id = p_provider_payment_id LIMIT 1;
        END IF;
        INSERT INTO payments.gateway_refunds
            (order_id, provider_payment_id, provider_refund_id, amount_paise, speed,
             status, is_auto_refund, payload)
        VALUES (v_order_id, COALESCE(p_provider_payment_id, ''), p_provider_refund_id,
                GREATEST(COALESCE(p_amount_paise, 0), 0),
                CASE WHEN p_speed IN ('normal', 'optimum') THEN p_speed ELSE 'normal' END,
                'pending', COALESCE(p_is_auto_refund, false), COALESCE(p_payload, '{}'::jsonb))
        ON CONFLICT (provider_refund_id) DO NOTHING;
        SELECT * INTO v_refund FROM payments.gateway_refunds
         WHERE provider_refund_id = p_provider_refund_id FOR UPDATE;
        IF NOT FOUND THEN
            RETURN 'invalid_refund';
        END IF;
    END IF;

    IF v_refund.order_id IS NULL AND p_order_id IS NOT NULL THEN
        UPDATE payments.gateway_refunds SET order_id = p_order_id WHERE id = v_refund.id;
        v_refund.order_id := p_order_id;
    END IF;

    IF p_status = 'failed' THEN
        IF v_refund.processed_at IS NOT NULL THEN
            RETURN 'already_processed';
        END IF;
        UPDATE payments.gateway_refunds
           SET status = 'failed', error_message = 'gateway refund failed',
               payload = COALESCE(p_payload, payload), updated_at = now()
         WHERE id = v_refund.id;
        RETURN 'refund_failed';
    END IF;

    IF p_status = 'created' THEN
        IF v_refund.processed_at IS NULL THEN
            UPDATE payments.gateway_refunds
               SET status = 'pending',
                   is_auto_refund = COALESCE(p_is_auto_refund, is_auto_refund),
                   payload = COALESCE(p_payload, payload),
                   updated_at = now()
             WHERE id = v_refund.id;
        END IF;
        RETURN 'refund_created';
    END IF;

    -- p_status = 'processed'
    IF v_refund.processed_at IS NOT NULL THEN
        RETURN 'already_processed';
    END IF;
    IF v_refund.order_id IS NULL THEN
        RETURN 'order_not_found';
    END IF;
    SELECT * INTO v_order FROM payments.gateway_orders WHERE id = v_refund.order_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN 'order_not_found';
    END IF;

    v_credits := (COALESCE(NULLIF(v_refund.amount_paise, 0), COALESCE(p_amount_paise, 0)) + 99) / 100;
    IF v_order.credited_at IS NOT NULL AND v_credits > 0 THEN
        INSERT INTO crm.wallets(user_id, balance) VALUES (v_order.owner_user_id, 0)
        ON CONFLICT (user_id) DO NOTHING;
        SELECT balance INTO v_balance FROM crm.wallets WHERE user_id = v_order.owner_user_id FOR UPDATE;
        v_deduct := LEAST(v_balance, v_credits);
        IF v_deduct > 0 THEN
            v_balance := v_balance - v_deduct;
            UPDATE crm.wallets SET balance = v_balance, updated_at = now()
             WHERE user_id = v_order.owner_user_id;
            INSERT INTO crm.wallet_txns(user_id, kind, amount, balance_after, ref_type, ref_id, note)
            VALUES (v_order.owner_user_id, 'refund', -v_deduct, v_balance, 'gateway_refund', v_refund.id,
                    CASE WHEN v_deduct < v_credits
                         THEN 'Razorpay refund reversal (available balance applied)'
                         ELSE 'Razorpay refund reversal' END)
            RETURNING id INTO v_txn;
        END IF;
    END IF;

    UPDATE payments.gateway_refunds
       SET status = 'processed',
           processed_at = now(),
           ledger_txn_id = v_txn,
           is_auto_refund = COALESCE(p_is_auto_refund, is_auto_refund),
           payload = COALESCE(p_payload, payload),
           updated_at = now()
     WHERE id = v_refund.id;

    IF v_order.credited_at IS NOT NULL THEN
        SELECT COALESCE(SUM(amount_paise), 0) INTO v_refunded
          FROM payments.gateway_refunds
         WHERE order_id = v_order.id AND status = 'processed';
        UPDATE payments.gateway_orders
           SET status = CASE WHEN v_refunded >= v_order.amount_paise THEN 'refunded' ELSE 'partially_refunded' END,
               updated_at = now()
         WHERE id = v_order.id AND status NOT IN ('refunded');
    END IF;
    RETURN 'processed';
END $$;

ALTER FUNCTION payments.fn_apply_refund(TEXT, UUID, TEXT, BIGINT, TEXT, TEXT, BOOLEAN, JSONB) OWNER TO neondb_owner;
REVOKE ALL ON FUNCTION payments.fn_apply_refund(TEXT, UUID, TEXT, BIGINT, TEXT, TEXT, BOOLEAN, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION payments.fn_apply_refund(TEXT, UUID, TEXT, BIGINT, TEXT, TEXT, BOOLEAN, JSONB) TO aarvethu_app;

-- ═══ 11. Dispute upsert ═══
CREATE OR REPLACE FUNCTION payments.fn_upsert_dispute(
    p_provider_dispute_id TEXT, p_provider_payment_id TEXT, p_amount_paise BIGINT,
    p_status TEXT, p_reason_code TEXT, p_payload JSONB DEFAULT '{}'::jsonb)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = payments, pg_temp
AS $$
DECLARE
    v_order_id UUID;
BEGIN
    IF p_provider_dispute_id IS NULL OR p_provider_dispute_id = '' THEN
        RETURN 'invalid_dispute';
    END IF;
    IF p_status NOT IN ('created', 'action_required', 'under_review', 'won', 'lost', 'closed') THEN
        RETURN 'invalid_status';
    END IF;
    SELECT id INTO v_order_id FROM payments.gateway_orders
     WHERE provider_payment_id = p_provider_payment_id LIMIT 1;

    INSERT INTO payments.gateway_disputes
        (order_id, provider_dispute_id, provider_payment_id, amount_paise, status, reason_code, payload)
    VALUES (v_order_id, p_provider_dispute_id, COALESCE(p_provider_payment_id, ''),
            COALESCE(p_amount_paise, 0), p_status, COALESCE(p_reason_code, ''),
            COALESCE(p_payload, '{}'::jsonb))
    ON CONFLICT (provider_dispute_id) DO UPDATE
       SET status = EXCLUDED.status,
           amount_paise = EXCLUDED.amount_paise,
           reason_code = EXCLUDED.reason_code,
           payload = EXCLUDED.payload,
           order_id = COALESCE(payments.gateway_disputes.order_id, EXCLUDED.order_id),
           updated_at = now();

    IF v_order_id IS NOT NULL THEN
        IF p_status IN ('created', 'action_required', 'under_review') THEN
            UPDATE payments.gateway_orders
               SET status = 'disputed', updated_at = now()
             WHERE id = v_order_id AND status IN ('captured', 'partially_refunded');
        ELSIF p_status IN ('won', 'closed') THEN
            UPDATE payments.gateway_orders
               SET status = CASE WHEN EXISTS (
                        SELECT 1 FROM payments.gateway_refunds
                         WHERE order_id = v_order_id AND status = 'processed'
                       ) THEN 'partially_refunded' ELSE 'captured' END,
                   updated_at = now()
             WHERE id = v_order_id AND status = 'disputed';
        END IF;
    END IF;
    RETURN p_status;
END $$;

ALTER FUNCTION payments.fn_upsert_dispute(TEXT, TEXT, BIGINT, TEXT, TEXT, JSONB) OWNER TO neondb_owner;
REVOKE ALL ON FUNCTION payments.fn_upsert_dispute(TEXT, TEXT, BIGINT, TEXT, TEXT, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION payments.fn_upsert_dispute(TEXT, TEXT, BIGINT, TEXT, TEXT, JSONB) TO aarvethu_app;

-- ═══ 12. Webhook inbox ═══
-- Returns the new event row id, or NULL when event_id was already received.
CREATE OR REPLACE FUNCTION payments.fn_ingest_webhook_event(
    p_event_id TEXT, p_event_type TEXT, p_order_id TEXT, p_payment_id TEXT,
    p_payload JSONB, p_signature_valid BOOLEAN DEFAULT true)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = payments, pg_temp
AS $$
DECLARE
    v_id UUID;
BEGIN
    INSERT INTO payments.gateway_webhook_events
        (event_id, event_type, provider_order_id, provider_payment_id, payload,
         signature_valid, process_status)
    VALUES (p_event_id, p_event_type, COALESCE(p_order_id, ''), COALESCE(p_payment_id, ''),
            COALESCE(p_payload, '{}'::jsonb), COALESCE(p_signature_valid, true), 'received')
    ON CONFLICT (event_id) DO NOTHING
    RETURNING id INTO v_id;
    RETURN v_id;
END $$;

ALTER FUNCTION payments.fn_ingest_webhook_event(TEXT, TEXT, TEXT, TEXT, JSONB, BOOLEAN) OWNER TO neondb_owner;
REVOKE ALL ON FUNCTION payments.fn_ingest_webhook_event(TEXT, TEXT, TEXT, TEXT, JSONB, BOOLEAN) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION payments.fn_ingest_webhook_event(TEXT, TEXT, TEXT, TEXT, JSONB, BOOLEAN) TO aarvethu_app;

CREATE OR REPLACE FUNCTION payments.fn_finish_webhook_event(
    p_event_row_id UUID, p_status TEXT, p_error TEXT DEFAULT '')
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = payments, pg_temp
AS $$
BEGIN
    UPDATE payments.gateway_webhook_events
       SET process_status = p_status,
           last_error = COALESCE(p_error, ''),
           processed_at = now(),
           attempts = attempts + 1
     WHERE id = p_event_row_id;
END $$;

ALTER FUNCTION payments.fn_finish_webhook_event(UUID, TEXT, TEXT) OWNER TO neondb_owner;
REVOKE ALL ON FUNCTION payments.fn_finish_webhook_event(UUID, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION payments.fn_finish_webhook_event(UUID, TEXT, TEXT) TO aarvethu_app;

-- ═══ 12b. Webhook-side helpers (no actor context: webhook requests run
-- unauthenticated, so RLS-limited SELECTs would return nothing; these SECURITY
-- DEFINER functions resolve and transition orders by provider identity) ═══
CREATE OR REPLACE FUNCTION payments.fn_resolve_order_id(
    p_provider_order_id TEXT, p_order_ref UUID, p_provider_payment_id TEXT)
RETURNS UUID
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = payments, pg_temp
AS $$
DECLARE
    v_id UUID;
BEGIN
    IF p_order_ref IS NOT NULL THEN
        SELECT id INTO v_id FROM payments.gateway_orders WHERE id = p_order_ref;
        RETURN v_id;
    END IF;
    IF COALESCE(p_provider_order_id, '') <> '' THEN
        SELECT id INTO v_id FROM payments.gateway_orders
         WHERE provider_order_id = p_provider_order_id;
        IF v_id IS NOT NULL THEN
            RETURN v_id;
        END IF;
    END IF;
    IF COALESCE(p_provider_payment_id, '') <> '' THEN
        SELECT id INTO v_id FROM payments.gateway_orders
         WHERE provider_payment_id = p_provider_payment_id;
    END IF;
    RETURN v_id;
END $$;

ALTER FUNCTION payments.fn_resolve_order_id(TEXT, UUID, TEXT) OWNER TO neondb_owner;
REVOKE ALL ON FUNCTION payments.fn_resolve_order_id(TEXT, UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION payments.fn_resolve_order_id(TEXT, UUID, TEXT) TO aarvethu_app;

CREATE OR REPLACE FUNCTION payments.fn_mark_payment_authorized(
    p_order_id UUID, p_provider_payment_id TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = payments, pg_temp
AS $$
DECLARE
    v_order payments.gateway_orders%ROWTYPE;
BEGIN
    SELECT * INTO v_order FROM payments.gateway_orders WHERE id = p_order_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN 'order_not_found';
    END IF;
    IF v_order.credited_at IS NOT NULL
       OR v_order.status IN ('captured', 'partially_refunded', 'refunded', 'disputed') THEN
        RETURN 'already_captured';
    END IF;
    UPDATE payments.gateway_orders
       SET status = 'attempted',
           provider_payment_id = COALESCE(provider_payment_id, NULLIF(p_provider_payment_id, '')),
           updated_at = now()
     WHERE id = p_order_id;
    RETURN 'authorized';
END $$;

ALTER FUNCTION payments.fn_mark_payment_authorized(UUID, TEXT) OWNER TO neondb_owner;
REVOKE ALL ON FUNCTION payments.fn_mark_payment_authorized(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION payments.fn_mark_payment_authorized(UUID, TEXT) TO aarvethu_app;

-- ═══ 13. Grants ═══
GRANT USAGE ON SCHEMA payments TO aarvethu_app;
GRANT SELECT ON
    payments.gateway_orders,
    payments.gateway_webhook_events,
    payments.gateway_refunds,
    payments.gateway_disputes
    TO aarvethu_app;
