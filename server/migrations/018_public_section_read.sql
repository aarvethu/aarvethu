 -- 018_public_section_read.sql — Public read for college profile sections.
 -- Gap found during M6 client work: GET /colleges/{id} (public) silently dropped
 -- infra/hostel/placement/food/menu/legal/representative rows because those
 -- tables only had college/admin policies — anonymous visitors saw a degraded
 -- profile. The reference renders all sections on the public college profile.
 -- Pattern follows adm_public_read (011): a section is public iff its parent
 -- college is verified. bank_details intentionally NOT exposed (admin-only
 -- bank reveal, trust rule §12).
 -- Idempotent: DROP IF EXISTS before each CREATE.
 
 ALTER TABLE catalog.college_infra ENABLE ROW LEVEL SECURITY;
 DROP POLICY IF EXISTS infra_public_read ON catalog.college_infra;
 CREATE POLICY infra_public_read ON catalog.college_infra
   FOR SELECT USING (EXISTS (SELECT 1 FROM catalog.colleges c
     WHERE c.id = college_infra.college_id AND c.partner_status = 'verified'));
 
 ALTER TABLE catalog.college_hostel ENABLE ROW LEVEL SECURITY;
 DROP POLICY IF EXISTS hostel_public_read ON catalog.college_hostel;
 CREATE POLICY hostel_public_read ON catalog.college_hostel
   FOR SELECT USING (EXISTS (SELECT 1 FROM catalog.colleges c
     WHERE c.id = college_hostel.college_id AND c.partner_status = 'verified'));
 
 ALTER TABLE catalog.college_placement ENABLE ROW LEVEL SECURITY;
 DROP POLICY IF EXISTS place_public_read ON catalog.college_placement;
 CREATE POLICY place_public_read ON catalog.college_placement
   FOR SELECT USING (EXISTS (SELECT 1 FROM catalog.colleges c
     WHERE c.id = college_placement.college_id AND c.partner_status = 'verified'));
 
 ALTER TABLE catalog.college_food ENABLE ROW LEVEL SECURITY;
 DROP POLICY IF EXISTS food_public_read ON catalog.college_food;
 CREATE POLICY food_public_read ON catalog.college_food
   FOR SELECT USING (EXISTS (SELECT 1 FROM catalog.colleges c
     WHERE c.id = college_food.college_id AND c.partner_status = 'verified'));
 
 ALTER TABLE catalog.college_food_menu ENABLE ROW LEVEL SECURITY;
 DROP POLICY IF EXISTS menu_public_read ON catalog.college_food_menu;
 CREATE POLICY menu_public_read ON catalog.college_food_menu
   FOR SELECT USING (EXISTS (SELECT 1 FROM catalog.colleges c
     WHERE c.id = college_food_menu.college_id AND c.partner_status = 'verified'));
 
 ALTER TABLE catalog.college_legal ENABLE ROW LEVEL SECURITY;
 DROP POLICY IF EXISTS legal_public_read ON catalog.college_legal;
 CREATE POLICY legal_public_read ON catalog.college_legal
   FOR SELECT USING (EXISTS (SELECT 1 FROM catalog.colleges c
     WHERE c.id = college_legal.college_id AND c.partner_status = 'verified'));
 
 ALTER TABLE catalog.college_representative ENABLE ROW LEVEL SECURITY;
 DROP POLICY IF EXISTS rep_public_read ON catalog.college_representative;
 CREATE POLICY rep_public_read ON catalog.college_representative
   FOR SELECT USING (EXISTS (SELECT 1 FROM catalog.colleges c
     WHERE c.id = college_representative.college_id AND c.partner_status = 'verified'));

(End of file - total 51 lines)