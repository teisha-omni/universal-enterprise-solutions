-- UES D1 application schema reconstructed from the supplied catalog.
-- Bootstrap for empty local databases only. No customer data or upgrades.

CREATE TABLE IF NOT EXISTS business_activities (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  organization_id INTEGER,
  contact_id INTEGER,
  partnership_id INTEGER,
  professional_id INTEGER,
  qualification_id INTEGER,
  opportunity_id INTEGER,
  assessment_id INTEGER,
  team_member_id INTEGER,
  requirement_id INTEGER,
  proposal_id INTEGER,
  contract_id INTEGER,
  lead_id INTEGER,
  activity_type TEXT NOT NULL CHECK (activity_type IN ( 'Record Created', 'Record Updated', 'Email', 'Phone Call', 'Video Conference', 'Meeting', 'Outreach', 'Follow-up', 'Research', 'Document Review', 'Qualification Review', 'Due Diligence', 'Status Change', 'Assignment', 'Approval', 'Decision', 'Negotiation', 'Proposal Submission', 'Contract Execution', 'Milestone', 'Task Completed', 'Note', 'Archive', 'Restore', 'Other' )),
  subject TEXT NOT NULL,
  description TEXT,
  previous_value TEXT,
  new_value TEXT,
  communication_direction TEXT CHECK (communication_direction IN ( 'Inbound', 'Outbound', 'Internal' )),
  document_reference TEXT,
  performed_by TEXT NOT NULL,
  activity_date TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK ( organization_id IS NOT NULL OR contact_id IS NOT NULL OR partnership_id IS NOT NULL OR professional_id IS NOT NULL OR qualification_id IS NOT NULL OR opportunity_id IS NOT NULL OR assessment_id IS NOT NULL OR team_member_id IS NOT NULL OR requirement_id IS NOT NULL OR proposal_id IS NOT NULL OR contract_id IS NOT NULL OR lead_id IS NOT NULL ),
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT,
  FOREIGN KEY (contact_id) REFERENCES organization_contacts(id) ON DELETE RESTRICT,
  FOREIGN KEY (partnership_id) REFERENCES strategic_partnerships(id) ON DELETE RESTRICT,
  FOREIGN KEY (professional_id) REFERENCES professional_profiles(id) ON DELETE RESTRICT,
  FOREIGN KEY (qualification_id) REFERENCES professional_qualifications(id) ON DELETE RESTRICT,
  FOREIGN KEY (opportunity_id) REFERENCES opportunities(id) ON DELETE RESTRICT,
  FOREIGN KEY (assessment_id) REFERENCES opportunity_assessments(id) ON DELETE RESTRICT,
  FOREIGN KEY (team_member_id) REFERENCES opportunity_team_members(id) ON DELETE RESTRICT,
  FOREIGN KEY (requirement_id) REFERENCES opportunity_requirements(id) ON DELETE RESTRICT,
  FOREIGN KEY (proposal_id) REFERENCES proposals(id) ON DELETE RESTRICT,
  FOREIGN KEY (contract_id) REFERENCES contracts(id) ON DELETE RESTRICT,
  FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS business_tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  organization_id INTEGER,
  contact_id INTEGER,
  partnership_id INTEGER,
  professional_id INTEGER,
  qualification_id INTEGER,
  opportunity_id INTEGER,
  assessment_id INTEGER,
  team_member_id INTEGER,
  requirement_id INTEGER,
  proposal_id INTEGER,
  contract_id INTEGER,
  lead_id INTEGER,
  parent_task_id INTEGER,
  task_title TEXT NOT NULL,
  task_description TEXT,
  task_type TEXT NOT NULL DEFAULT 'General' CHECK (task_type IN ( 'General', 'Research', 'Outreach', 'Follow-up', 'Due Diligence', 'Qualification Review', 'Document Collection', 'Compliance Review', 'Teaming', 'Proposal Deliverable', 'Internal Review', 'Approval', 'Submission', 'Contract Deliverable', 'Milestone', 'Financial', 'Renewal', 'Closeout' )),
  assigned_to TEXT,
  assigned_by TEXT,
  assigned_at TEXT,
  start_date TEXT,
  due_at TEXT,
  deadline_timezone TEXT,
  priority TEXT NOT NULL DEFAULT 'Normal' CHECK (priority IN ( 'Low', 'Normal', 'High', 'Urgent' )),
  task_status TEXT NOT NULL DEFAULT 'Pending' CHECK (task_status IN ( 'Pending', 'In Progress', 'Under Review', 'Blocked', 'Completed', 'Cancelled' )),
  completion_percentage INTEGER NOT NULL DEFAULT 0 CHECK (completion_percentage BETWEEN 0 AND 100),
  estimated_hours REAL CHECK ( estimated_hours IS NULL OR estimated_hours >= 0 ),
  actual_hours REAL CHECK ( actual_hours IS NULL OR actual_hours >= 0 ),
  dependency_description TEXT,
  blocking_reason TEXT,
  deliverable_reference TEXT,
  completion_notes TEXT,
  completed_by TEXT,
  completed_at TEXT,
  reviewed_by TEXT,
  reviewed_at TEXT,
  reminder_at TEXT,
  notes TEXT,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT,
  archived_at TEXT,
  is_test INTEGER NOT NULL DEFAULT 0 CHECK (is_test IN (0,1)),
  record_version INTEGER NOT NULL DEFAULT 1 CHECK (record_version >= 1),
  CHECK (parent_task_id IS NULL OR parent_task_id <> id),
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT,
  FOREIGN KEY (contact_id) REFERENCES organization_contacts(id) ON DELETE RESTRICT,
  FOREIGN KEY (partnership_id) REFERENCES strategic_partnerships(id) ON DELETE RESTRICT,
  FOREIGN KEY (professional_id) REFERENCES professional_profiles(id) ON DELETE RESTRICT,
  FOREIGN KEY (qualification_id) REFERENCES professional_qualifications(id) ON DELETE RESTRICT,
  FOREIGN KEY (opportunity_id) REFERENCES opportunities(id) ON DELETE RESTRICT,
  FOREIGN KEY (assessment_id) REFERENCES opportunity_assessments(id) ON DELETE RESTRICT,
  FOREIGN KEY (team_member_id) REFERENCES opportunity_team_members(id) ON DELETE RESTRICT,
  FOREIGN KEY (requirement_id) REFERENCES opportunity_requirements(id) ON DELETE RESTRICT,
  FOREIGN KEY (proposal_id) REFERENCES proposals(id) ON DELETE RESTRICT,
  FOREIGN KEY (contract_id) REFERENCES contracts(id) ON DELETE RESTRICT,
  FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE RESTRICT,
  FOREIGN KEY (parent_task_id) REFERENCES business_tasks(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS contracts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  opportunity_id INTEGER,
  proposal_id INTEGER,
  organization_id INTEGER NOT NULL,
  contact_id INTEGER,
  contract_number TEXT,
  internal_contract_reference TEXT UNIQUE,
  contract_title TEXT NOT NULL,
  contract_type TEXT NOT NULL CHECK (contract_type IN ( 'Prime Contract', 'Subcontract', 'Consulting Agreement', 'Professional Services Agreement', 'Master Services Agreement', 'Task Order', 'Purchase Order', 'Fixed Fee Agreement', 'Retainer Agreement', 'Joint Venture Agreement', 'International Services Agreement', 'Referral Agreement', 'Other')),
  contract_description TEXT,
  scope_of_work TEXT,
  deliverables TEXT,
  exclusions TEXT,
  jurisdiction TEXT,
  country_code TEXT,
  governing_law TEXT,
  execution_role TEXT,
  pricing_structure TEXT,
  currency TEXT NOT NULL DEFAULT 'USD',
  total_contract_value REAL CHECK ( total_contract_value IS NULL OR total_contract_value >= 0 ),
  contracted_ues_revenue REAL CHECK ( contracted_ues_revenue IS NULL OR contracted_ues_revenue >= 0 ),
  approved_change_order_value REAL NOT NULL DEFAULT 0,
  estimated_internal_cost REAL CHECK ( estimated_internal_cost IS NULL OR estimated_internal_cost >= 0 ),
  estimated_subcontractor_cost REAL CHECK ( estimated_subcontractor_cost IS NULL OR estimated_subcontractor_cost >= 0 ),
  estimated_other_cost REAL CHECK ( estimated_other_cost IS NULL OR estimated_other_cost >= 0 ),
  actual_cost_to_date REAL NOT NULL DEFAULT 0 CHECK (actual_cost_to_date >= 0),
  invoiced_amount REAL NOT NULL DEFAULT 0 CHECK (invoiced_amount >= 0),
  received_amount REAL NOT NULL DEFAULT 0 CHECK (received_amount >= 0),
  payment_terms TEXT,
  billing_schedule TEXT,
  award_date TEXT,
  execution_date TEXT,
  effective_date TEXT,
  commencement_date TEXT,
  completion_due_date TEXT,
  expiration_date TEXT,
  renewal_notice_date TEXT,
  actual_completion_date TEXT,
  contract_status TEXT NOT NULL DEFAULT 'Pending Execution' CHECK (contract_status IN ( 'Awarded', 'Pending Execution', 'Executed', 'Mobilization', 'Active', 'On Hold', 'Suspended', 'Completed', 'Closeout', 'Closed', 'Expired', 'Terminated', 'Cancelled' )),
  performance_status TEXT NOT NULL DEFAULT 'Not Started' CHECK (performance_status IN ( 'Not Started', 'On Track', 'At Risk', 'Delayed', 'Completed' )),
  completion_percentage INTEGER NOT NULL DEFAULT 0 CHECK (completion_percentage BETWEEN 0 AND 100),
  compliance_obligations TEXT,
  insurance_requirements TEXT,
  reporting_requirements TEXT,
  subcontracting_requirements TEXT,
  confidentiality_requirements TEXT,
  intellectual_property_terms TEXT,
  termination_terms TEXT,
  renewal_terms TEXT,
  risk_summary TEXT,
  contract_document_reference TEXT,
  amendment_document_reference TEXT,
  financial_document_reference TEXT,
  closeout_document_reference TEXT,
  owner TEXT,
  next_action TEXT,
  next_followup TEXT,
  notes TEXT,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT,
  archived_at TEXT,
  is_test INTEGER NOT NULL DEFAULT 0 CHECK (is_test IN (0,1)),
  record_version INTEGER NOT NULL DEFAULT 1 CHECK (record_version >= 1),
  FOREIGN KEY (opportunity_id) REFERENCES opportunities(id) ON DELETE RESTRICT,
  FOREIGN KEY (proposal_id) REFERENCES proposals(id) ON DELETE RESTRICT,
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT,
  FOREIGN KEY (contact_id) REFERENCES organization_contacts(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS lead_activities (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  lead_id INTEGER NOT NULL,
  activity_type TEXT NOT NULL,
  subject TEXT NOT NULL,
  description TEXT,
  previous_value TEXT,
  new_value TEXT,
  performed_by TEXT NOT NULL,
  activity_date TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS lead_tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  lead_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  assigned_to TEXT,
  due_date TEXT,
  priority TEXT NOT NULL DEFAULT 'Normal' CHECK (priority IN ( 'Low','Normal','High','Urgent' )),
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ( 'Pending','In Progress','Completed','Cancelled' )),
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT,
  completed_at TEXT,
  completed_by TEXT,
  FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS leads(id INTEGER PRIMARY KEY,created_at TEXT DEFAULT CURRENT_TIMESTAMP,email TEXT NOT NULL,name TEXT NOT NULL,organization TEXT,phone TEXT,inquiry_type TEXT,location TEXT,budget TEXT,overview TEXT,attribution TEXT,consent_version TEXT,status TEXT DEFAULT 'New',owner TEXT,next_followup TEXT,notes TEXT, contact_role TEXT, source TEXT, priority TEXT DEFAULT 'Normal' CHECK (priority IN ('Low','Normal','High','Urgent')), estimated_value REAL CHECK (estimated_value IS NULL OR estimated_value >= 0), probability INTEGER DEFAULT 0 CHECK (probability BETWEEN 0 AND 100), updated_at TEXT, archived_at TEXT, is_test INTEGER NOT NULL DEFAULT 0 CHECK (is_test IN (0,1)), currency TEXT NOT NULL DEFAULT 'USD', record_version INTEGER NOT NULL DEFAULT 1);

CREATE TABLE IF NOT EXISTS opportunities (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  organization_id INTEGER,
  contact_id INTEGER,
  lead_id INTEGER,
  opportunity_title TEXT NOT NULL,
  opportunity_type TEXT NOT NULL CHECK (opportunity_type IN ( 'RFP', 'RFQ', 'RFI', 'Sources Sought', 'Solicitation', 'Procurement Forecast', 'Contract Award Notice', 'Subcontracting', 'Commercial Consulting', 'Independent Consulting', 'Strategic Partnership', 'International Business', 'Grant', 'Investment', 'Direct Client Engagement', 'Other' )),
  solicitation_number TEXT,
  external_reference TEXT,
  source TEXT,
  source_url TEXT,
  external_record_id TEXT,
  source_system TEXT,
  industry TEXT,
  service_category TEXT,
  naics_codes TEXT,
  psc_codes TEXT,
  set_aside_type TEXT,
  contracting_authority TEXT,
  procurement_method TEXT,
  description TEXT,
  scope_of_work TEXT,
  mandatory_requirements TEXT,
  deliverables TEXT,
  country_code TEXT,
  state_region TEXT,
  city TEXT,
  place_of_performance TEXT,
  work_arrangement TEXT,
  travel_requirements TEXT,
  engagement_structure TEXT,
  anticipated_hours_per_week REAL CHECK ( anticipated_hours_per_week IS NULL OR anticipated_hours_per_week BETWEEN 0 AND 168 ),
  estimated_contract_value REAL CHECK ( estimated_contract_value IS NULL OR estimated_contract_value >= 0 ),
  estimated_ues_value REAL CHECK ( estimated_ues_value IS NULL OR estimated_ues_value >= 0 ),
  estimated_hourly_rate REAL CHECK ( estimated_hourly_rate IS NULL OR estimated_hourly_rate >= 0 ),
  estimated_daily_rate REAL CHECK ( estimated_daily_rate IS NULL OR estimated_daily_rate >= 0 ),
  currency TEXT NOT NULL DEFAULT 'USD',
  pricing_structure TEXT,
  payment_terms TEXT,
  probability INTEGER NOT NULL DEFAULT 0 CHECK (probability BETWEEN 0 AND 100),
  identified_date TEXT,
  published_date TEXT,
  questions_due_at TEXT,
  submission_due_at TEXT,
  deadline_timezone TEXT,
  anticipated_award_date TEXT,
  anticipated_start_date TEXT,
  anticipated_end_date TEXT,
  contract_duration TEXT,
  pursuit_role TEXT NOT NULL DEFAULT 'Undetermined' CHECK (pursuit_role IN ( 'Undetermined', 'Prime Contractor', 'Subcontractor', 'Joint Venture', 'Teaming Partner', 'Independent Consultant', 'Referral Partner', 'Facilitator' )),
  opportunity_status TEXT NOT NULL DEFAULT 'Identified' CHECK (opportunity_status IN ( 'Identified', 'Screening', 'Researching', 'Qualification', 'Teaming', 'Bid Decision Pending', 'Pursuing', 'Proposal Development', 'Submitted', 'Negotiation', 'Awarded', 'Not Awarded', 'No Bid', 'Withdrawn', 'Cancelled', 'On Hold', 'Expired' )),
  priority TEXT NOT NULL DEFAULT 'Normal' CHECK (priority IN ( 'Low', 'Normal', 'High', 'Urgent' )),
  strategic_fit TEXT,
  competitive_landscape TEXT,
  capability_gaps TEXT,
  key_risks TEXT,
  next_action TEXT,
  next_followup TEXT,
  owner TEXT,
  document_reference TEXT,
  notes TEXT,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT,
  archived_at TEXT,
  is_test INTEGER NOT NULL DEFAULT 0 CHECK (is_test IN (0,1)),
  record_version INTEGER NOT NULL DEFAULT 1 CHECK (record_version >= 1),
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT,
  FOREIGN KEY (contact_id) REFERENCES organization_contacts(id) ON DELETE RESTRICT,
  FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS opportunity_assessments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  opportunity_id INTEGER NOT NULL,
  assessment_type TEXT NOT NULL CHECK (assessment_type IN ( 'Preliminary Screening', 'Eligibility Review', 'Qualification Assessment', 'Financial Assessment', 'Risk Assessment', 'Competitive Assessment', 'Teaming Assessment', 'Bid No-Bid Review', 'Final Review' )),
  assessment_title TEXT NOT NULL,
  assessment_status TEXT NOT NULL DEFAULT 'Draft' CHECK (assessment_status IN ( 'Draft', 'In Progress', 'Completed', 'Approved', 'Superseded' )),
  eligibility_result TEXT NOT NULL DEFAULT 'Not Assessed' CHECK (eligibility_result IN ( 'Not Assessed', 'Eligible', 'Conditionally Eligible', 'Ineligible', 'Uncertain' )),
  mandatory_requirements_met TEXT NOT NULL DEFAULT 'Unknown' CHECK (mandatory_requirements_met IN ( 'Yes', 'No', 'Partial', 'Unknown' )),
  strategic_fit_score INTEGER CHECK (strategic_fit_score BETWEEN 0 AND 100),
  technical_fit_score INTEGER CHECK (technical_fit_score BETWEEN 0 AND 100),
  financial_fit_score INTEGER CHECK (financial_fit_score BETWEEN 0 AND 100),
  capacity_fit_score INTEGER CHECK (capacity_fit_score BETWEEN 0 AND 100),
  competitive_position_score INTEGER CHECK (competitive_position_score BETWEEN 0 AND 100),
  overall_score INTEGER CHECK (overall_score BETWEEN 0 AND 100),
  risk_level TEXT NOT NULL DEFAULT 'Unassessed' CHECK (risk_level IN ( 'Unassessed', 'Low', 'Moderate', 'High', 'Critical' )),
  strengths TEXT,
  weaknesses TEXT,
  qualification_gaps TEXT,
  required_specialists TEXT,
  teaming_requirements TEXT,
  compliance_requirements TEXT,
  financial_considerations TEXT,
  resource_requirements TEXT,
  competitive_considerations TEXT,
  mitigation_strategy TEXT,
  recommendation TEXT NOT NULL DEFAULT 'Pending' CHECK (recommendation IN ( 'Pending', 'Pursue as Prime', 'Pursue as Subcontractor', 'Pursue through Teaming', 'Pursue as Consultant', 'Conditional Pursuit', 'Monitor', 'Refer', 'No Bid' )),
  decision TEXT NOT NULL DEFAULT 'Pending' CHECK (decision IN ( 'Pending', 'Approved', 'Conditionally Approved', 'Declined', 'Deferred' )),
  decision_conditions TEXT,
  decision_rationale TEXT,
  assessed_by TEXT NOT NULL,
  assessed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reviewed_by TEXT,
  reviewed_at TEXT,
  decision_by TEXT,
  decision_at TEXT,
  next_review_date TEXT,
  evidence_reference TEXT,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT,
  archived_at TEXT,
  record_version INTEGER NOT NULL DEFAULT 1 CHECK (record_version >= 1),
  FOREIGN KEY (opportunity_id) REFERENCES opportunities(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS opportunity_requirements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  opportunity_id INTEGER NOT NULL,
  team_member_id INTEGER,
  requirement_number TEXT,
  requirement_title TEXT NOT NULL,
  requirement_type TEXT NOT NULL CHECK (requirement_type IN ( 'Eligibility', 'Technical Qualification', 'Professional License', 'Regulatory Experience', 'Past Performance', 'Key Personnel', 'Financial Capacity', 'Insurance', 'Certification', 'Administrative', 'Proposal Deliverable', 'Submission Instruction', 'Contractual', 'Evaluation Criterion', 'Other' )),
  requirement_description TEXT,
  source_document TEXT,
  source_section TEXT,
  source_page TEXT,
  mandatory INTEGER NOT NULL DEFAULT 1 CHECK (mandatory IN (0,1)),
  evaluation_weight REAL CHECK ( evaluation_weight IS NULL OR evaluation_weight BETWEEN 0 AND 100 ),
  compliance_status TEXT NOT NULL DEFAULT 'Not Assessed' CHECK (compliance_status IN ( 'Not Assessed', 'Compliant', 'Partially Compliant', 'Noncompliant', 'Clarification Required', 'Pending Evidence', 'Not Applicable' )),
  fulfillment_method TEXT NOT NULL DEFAULT 'Undetermined' CHECK (fulfillment_method IN ( 'Undetermined', 'UES Internal', 'Strategic Partner', 'Subcontractor', 'Joint Venture', 'External Specialist', 'Not Applicable' )),
  qualification_gap TEXT,
  mitigation_strategy TEXT,
  evidence_reference TEXT,
  clarification_question TEXT,
  clarification_response TEXT,
  assigned_to TEXT,
  due_at TEXT,
  deadline_timezone TEXT,
  completion_status TEXT NOT NULL DEFAULT 'Pending' CHECK (completion_status IN ( 'Pending', 'In Progress', 'Under Review', 'Completed', 'Blocked', 'Waived' )),
  waiver_authority TEXT,
  waiver_reference TEXT,
  reviewed_by TEXT,
  reviewed_at TEXT,
  completed_at TEXT,
  notes TEXT,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT,
  archived_at TEXT,
  record_version INTEGER NOT NULL DEFAULT 1 CHECK (record_version >= 1),
  FOREIGN KEY (opportunity_id) REFERENCES opportunities(id) ON DELETE RESTRICT,
  FOREIGN KEY (team_member_id) REFERENCES opportunity_team_members(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS opportunity_team_members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  opportunity_id INTEGER NOT NULL,
  organization_id INTEGER,
  professional_id INTEGER,
  contact_id INTEGER,
  partnership_id INTEGER,
  member_name TEXT NOT NULL,
  team_role TEXT NOT NULL CHECK (team_role IN ( 'Prime Contractor', 'Subcontractor', 'Joint Venture Partner', 'Technical Specialist', 'Project Manager', 'Subject Matter Expert', 'Proposal Manager', 'Administrative Support', 'Independent Consultant', 'Referral Partner', 'UES Internal', 'Other' )),
  assigned_scope TEXT,
  responsibilities TEXT,
  required_qualifications TEXT,
  relevant_experience TEXT,
  capability_gap_addressed TEXT,
  estimated_hours REAL CHECK (estimated_hours IS NULL OR estimated_hours >= 0),
  hourly_rate REAL CHECK (hourly_rate IS NULL OR hourly_rate >= 0),
  estimated_cost REAL CHECK (estimated_cost IS NULL OR estimated_cost >= 0),
  proposed_fee REAL CHECK (proposed_fee IS NULL OR proposed_fee >= 0),
  currency TEXT NOT NULL DEFAULT 'USD',
  pricing_structure TEXT,
  availability_confirmed INTEGER NOT NULL DEFAULT 0 CHECK (availability_confirmed IN (0,1)),
  qualification_status TEXT NOT NULL DEFAULT 'Unverified' CHECK (qualification_status IN ( 'Unverified', 'Pending', 'Qualified', 'Conditionally Qualified', 'Not Qualified' )),
  commitment_status TEXT NOT NULL DEFAULT 'Identified' CHECK (commitment_status IN ( 'Identified', 'Contacted', 'Interested', 'Negotiating', 'Tentatively Committed', 'Confirmed', 'Declined', 'Withdrawn' )),
  competitive_overlap TEXT,
  conflict_of_interest TEXT,
  exclusivity_terms TEXT,
  nda_status TEXT,
  teaming_agreement_status TEXT,
  agreement_reference TEXT,
  commitment_date TEXT,
  next_action TEXT,
  next_followup TEXT,
  owner TEXT,
  notes TEXT,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT,
  archived_at TEXT,
  record_version INTEGER NOT NULL DEFAULT 1 CHECK (record_version >= 1),
  FOREIGN KEY (opportunity_id) REFERENCES opportunities(id) ON DELETE RESTRICT,
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT,
  FOREIGN KEY (professional_id) REFERENCES professional_profiles(id) ON DELETE RESTRICT,
  FOREIGN KEY (contact_id) REFERENCES organization_contacts(id) ON DELETE RESTRICT,
  FOREIGN KEY (partnership_id) REFERENCES strategic_partnerships(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS organization_contacts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  organization_id INTEGER NOT NULL,
  first_name TEXT NOT NULL,
  last_name TEXT,
  job_title TEXT,
  department TEXT,
  email TEXT,
  phone TEXT,
  mobile_phone TEXT,
  linkedin_url TEXT,
  preferred_language TEXT,
  preferred_contact_method TEXT,
  timezone TEXT,
  decision_maker INTEGER NOT NULL DEFAULT 0 CHECK (decision_maker IN (0,1)),
  primary_contact INTEGER NOT NULL DEFAULT 0 CHECK (primary_contact IN (0,1)),
  contact_status TEXT NOT NULL DEFAULT 'Active' CHECK (contact_status IN ( 'Active', 'Inactive', 'Unverified', 'Do Not Contact' )),
  source TEXT,
  owner TEXT,
  next_followup TEXT,
  notes TEXT,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT,
  archived_at TEXT,
  is_test INTEGER NOT NULL DEFAULT 0 CHECK (is_test IN (0,1)),
  record_version INTEGER NOT NULL DEFAULT 1 CHECK (record_version >= 1),
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS organization_roles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  organization_id INTEGER NOT NULL,
  role TEXT NOT NULL CHECK (role IN ( 'Prospective Client', 'Existing Client', 'Former Client', 'Strategic Partner', 'Prime Contractor', 'Subcontractor', 'Government Agency', 'Referral Partner', 'Professional Services Firm', 'International Partner', 'Investor', 'Vendor', 'Educational Institution', 'Nonprofit Organization', 'Other' )),
  notes TEXT,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT,
  UNIQUE (organization_id, role)
);

CREATE TABLE IF NOT EXISTS organizations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  legal_name TEXT NOT NULL,
  trade_name TEXT,
  organization_type TEXT,
  industry TEXT,
  description TEXT,
  website TEXT,
  general_email TEXT,
  general_phone TEXT,
  address_line_1 TEXT,
  address_line_2 TEXT,
  city TEXT,
  state_region TEXT,
  postal_code TEXT,
  country_code TEXT,
  registration_number TEXT,
  uei TEXT,
  cage_code TEXT,
  naics_codes TEXT,
  certifications TEXT,
  capabilities TEXT,
  source TEXT,
  relationship_status TEXT NOT NULL DEFAULT 'Identified' CHECK (relationship_status IN ( 'Identified', 'Researching', 'Contacted', 'Developing', 'Active', 'Inactive', 'Declined' )),
  priority TEXT NOT NULL DEFAULT 'Normal' CHECK (priority IN ( 'Low', 'Normal', 'High', 'Urgent' )),
  owner TEXT,
  next_followup TEXT,
  notes TEXT,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT,
  archived_at TEXT,
  is_test INTEGER NOT NULL DEFAULT 0 CHECK (is_test IN (0,1)),
  record_version INTEGER NOT NULL DEFAULT 1 CHECK (record_version >= 1)
);

CREATE TABLE IF NOT EXISTS professional_profiles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  organization_id INTEGER,
  contact_id INTEGER,
  first_name TEXT NOT NULL,
  last_name TEXT,
  professional_title TEXT,
  professional_summary TEXT,
  primary_specialization TEXT,
  secondary_specializations TEXT,
  years_experience REAL CHECK (years_experience IS NULL OR years_experience >= 0),
  industry_experience TEXT,
  technical_capabilities TEXT,
  email TEXT,
  phone TEXT,
  linkedin_url TEXT,
  portfolio_url TEXT,
  city TEXT,
  state_region TEXT,
  country_code TEXT,
  timezone TEXT,
  languages TEXT,
  geographic_service_area TEXT,
  remote_available INTEGER NOT NULL DEFAULT 0 CHECK (remote_available IN (0,1)),
  travel_available INTEGER NOT NULL DEFAULT 0 CHECK (travel_available IN (0,1)),
  engagement_type TEXT,
  hourly_rate REAL CHECK (hourly_rate IS NULL OR hourly_rate >= 0),
  daily_rate REAL CHECK (daily_rate IS NULL OR daily_rate >= 0),
  fixed_fee_available INTEGER NOT NULL DEFAULT 0 CHECK (fixed_fee_available IN (0,1)),
  currency TEXT NOT NULL DEFAULT 'USD',
  availability_status TEXT NOT NULL DEFAULT 'Unknown' CHECK (availability_status IN ( 'Available', 'Limited', 'Unavailable', 'Unknown' )),
  available_hours_per_week REAL CHECK ( available_hours_per_week IS NULL OR available_hours_per_week BETWEEN 0 AND 168 ),
  verification_status TEXT NOT NULL DEFAULT 'Unverified' CHECK (verification_status IN ( 'Unverified', 'Pending', 'Verified', 'Issues Identified' )),
  relationship_status TEXT NOT NULL DEFAULT 'Identified' CHECK (relationship_status IN ( 'Identified', 'Contacted', 'Screening', 'Qualified', 'Approved', 'Active', 'Inactive', 'Declined' )),
  resume_reference TEXT,
  insurance_status TEXT,
  nda_status TEXT,
  subcontract_agreement_status TEXT,
  conflict_of_interest TEXT,
  source TEXT,
  owner TEXT,
  next_followup TEXT,
  notes TEXT,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT,
  archived_at TEXT,
  is_test INTEGER NOT NULL DEFAULT 0 CHECK (is_test IN (0,1)),
  record_version INTEGER NOT NULL DEFAULT 1 CHECK (record_version >= 1),
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT,
  FOREIGN KEY (contact_id) REFERENCES organization_contacts(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS professional_qualifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  professional_id INTEGER NOT NULL,
  qualification_type TEXT NOT NULL CHECK (qualification_type IN ( 'Professional License', 'Certification', 'Academic Degree', 'Technical Training', 'Regulatory Experience', 'Government Contract Experience', 'Project Experience', 'Professional Membership', 'Security Clearance', 'Insurance', 'Other' )),
  qualification_name TEXT NOT NULL,
  issuing_authority TEXT,
  jurisdiction TEXT,
  credential_reference TEXT,
  description TEXT,
  relevant_regulations TEXT,
  relevant_project_reference TEXT,
  issue_date TEXT,
  expiration_date TEXT,
  verification_status TEXT NOT NULL DEFAULT 'Unverified' CHECK (verification_status IN ( 'Unverified', 'Pending', 'Verified', 'Expired', 'Rejected' )),
  verified_by TEXT,
  verified_at TEXT,
  evidence_reference TEXT,
  notes TEXT,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT,
  archived_at TEXT,
  record_version INTEGER NOT NULL DEFAULT 1 CHECK (record_version >= 1),
  FOREIGN KEY (professional_id) REFERENCES professional_profiles(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS proposals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  opportunity_id INTEGER NOT NULL,
  proposal_number TEXT UNIQUE,
  proposal_title TEXT NOT NULL,
  proposal_type TEXT NOT NULL CHECK (proposal_type IN ( 'Government Proposal', 'Commercial Proposal', 'Subcontract Proposal', 'Statement of Qualifications', 'Sources Sought Response', 'RFI Response', 'Expression of Interest', 'Capability Statement', 'Letter of Intent', 'Strategic Partnership Proposal', 'Other' )),
  proposal_version TEXT NOT NULL DEFAULT '1.0',
  executive_summary TEXT,
  proposed_scope TEXT,
  technical_approach TEXT,
  management_approach TEXT,
  staffing_approach TEXT,
  deliverables TEXT,
  exclusions TEXT,
  assumptions TEXT,
  proposed_total_value REAL CHECK ( proposed_total_value IS NULL OR proposed_total_value >= 0 ),
  proposed_ues_revenue REAL CHECK ( proposed_ues_revenue IS NULL OR proposed_ues_revenue >= 0 ),
  estimated_subcontractor_cost REAL CHECK ( estimated_subcontractor_cost IS NULL OR estimated_subcontractor_cost >= 0 ),
  estimated_internal_cost REAL CHECK ( estimated_internal_cost IS NULL OR estimated_internal_cost >= 0 ),
  estimated_other_cost REAL CHECK ( estimated_other_cost IS NULL OR estimated_other_cost >= 0 ),
  currency TEXT NOT NULL DEFAULT 'USD',
  pricing_structure TEXT,
  payment_terms TEXT,
  internal_review_due_at TEXT,
  submission_due_at TEXT,
  deadline_timezone TEXT,
  submission_method TEXT,
  submission_reference TEXT,
  submitted_at TEXT,
  submitted_by TEXT,
  proposal_status TEXT NOT NULL DEFAULT 'Draft' CHECK (proposal_status IN ( 'Draft', 'Planning', 'In Development', 'Internal Review', 'Partner Review', 'Revision Required', 'Approved', 'Ready for Submission', 'Submitted', 'Clarification Requested', 'Negotiation', 'Awarded', 'Not Awarded', 'Withdrawn', 'Cancelled' )),
  approval_status TEXT NOT NULL DEFAULT 'Pending' CHECK (approval_status IN ( 'Pending', 'Approved', 'Conditionally Approved', 'Rejected' )),
  approved_by TEXT,
  approved_at TEXT,
  approval_conditions TEXT,
  decision_date TEXT,
  awarded_value REAL CHECK (awarded_value IS NULL OR awarded_value >= 0),
  outcome_summary TEXT,
  debriefing_requested_at TEXT,
  debriefing_received_at TEXT,
  lessons_learned TEXT,
  document_reference TEXT,
  pricing_document_reference TEXT,
  submission_receipt_reference TEXT,
  owner TEXT,
  next_action TEXT,
  next_followup TEXT,
  notes TEXT,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT,
  archived_at TEXT,
  record_version INTEGER NOT NULL DEFAULT 1 CHECK (record_version >= 1),
  FOREIGN KEY (opportunity_id) REFERENCES opportunities(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS strategic_partnerships (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  organization_id INTEGER NOT NULL,
  primary_contact_id INTEGER,
  partnership_name TEXT NOT NULL,
  partnership_type TEXT NOT NULL CHECK (partnership_type IN ( 'Strategic Alliance', 'Prime Contractor Alignment', 'Subcontractor Alignment', 'Teaming Agreement', 'Joint Venture', 'Referral Relationship', 'International Market Entry', 'Technical Collaboration', 'Research Collaboration', 'Business Development', 'Investment Alignment', 'Other' )),
  strategic_objectives TEXT,
  geographic_scope TEXT,
  target_markets TEXT,
  target_industries TEXT,
  ues_contribution TEXT,
  partner_contribution TEXT,
  complementary_capabilities TEXT,
  competitive_overlap TEXT,
  conflict_of_interest TEXT,
  due_diligence_status TEXT NOT NULL DEFAULT 'Not Started' CHECK (due_diligence_status IN ( 'Not Started', 'In Progress', 'Completed', 'Issues Identified' )),
  partnership_status TEXT NOT NULL DEFAULT 'Identified' CHECK (partnership_status IN ( 'Identified', 'Researching', 'Outreach Initiated', 'Discussion', 'Due Diligence', 'Negotiation', 'Agreement Pending', 'Active', 'On Hold', 'Declined', 'Terminated' )),
  agreement_status TEXT NOT NULL DEFAULT 'None' CHECK (agreement_status IN ( 'None', 'Draft', 'Under Review', 'Executed', 'Expired', 'Terminated' )),
  agreement_reference TEXT,
  agreement_start_date TEXT,
  agreement_expiration_date TEXT,
  estimated_value REAL CHECK (estimated_value IS NULL OR estimated_value >= 0),
  currency TEXT NOT NULL DEFAULT 'USD',
  probability INTEGER NOT NULL DEFAULT 0 CHECK (probability BETWEEN 0 AND 100),
  priority TEXT NOT NULL DEFAULT 'Normal' CHECK (priority IN ( 'Low', 'Normal', 'High', 'Urgent' )),
  owner TEXT,
  next_followup TEXT,
  risks TEXT,
  notes TEXT,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT,
  archived_at TEXT,
  is_test INTEGER NOT NULL DEFAULT 0 CHECK (is_test IN (0,1)),
  record_version INTEGER NOT NULL DEFAULT 1 CHECK (record_version >= 1),
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT,
  FOREIGN KEY (primary_contact_id) REFERENCES organization_contacts(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS subscribers(id INTEGER PRIMARY KEY,created_at TEXT DEFAULT CURRENT_TIMESTAMP,email TEXT NOT NULL UNIQUE,interest TEXT,attribution TEXT,consent_version TEXT,status TEXT DEFAULT 'Pending Confirmation',unsubscribed_at TEXT, confirmed_at TEXT, confirmation_token_hash TEXT, confirmation_expires_at TEXT, unsubscribe_token_hash TEXT, last_confirmation_sent_at TEXT, consent_source TEXT);

CREATE INDEX IF NOT EXISTS idx_assessment_decision ON opportunity_assessments(decision);
CREATE INDEX IF NOT EXISTS idx_assessment_opportunity ON opportunity_assessments(opportunity_id);
CREATE INDEX IF NOT EXISTS idx_assessment_review ON opportunity_assessments(next_review_date);
CREATE INDEX IF NOT EXISTS idx_assessment_status ON opportunity_assessments(assessment_status);
CREATE INDEX IF NOT EXISTS idx_assessment_type ON opportunity_assessments(assessment_type);
CREATE INDEX IF NOT EXISTS idx_bactivity_assessment ON business_activities(assessment_id);
CREATE INDEX IF NOT EXISTS idx_bactivity_contact ON business_activities(contact_id);
CREATE INDEX IF NOT EXISTS idx_bactivity_contract ON business_activities(contract_id);
CREATE INDEX IF NOT EXISTS idx_bactivity_date ON business_activities(activity_date);
CREATE INDEX IF NOT EXISTS idx_bactivity_lead ON business_activities(lead_id);
CREATE INDEX IF NOT EXISTS idx_bactivity_opportunity ON business_activities(opportunity_id);
CREATE INDEX IF NOT EXISTS idx_bactivity_organization ON business_activities(organization_id);
CREATE INDEX IF NOT EXISTS idx_bactivity_partnership ON business_activities(partnership_id);
CREATE INDEX IF NOT EXISTS idx_bactivity_professional ON business_activities(professional_id);
CREATE INDEX IF NOT EXISTS idx_bactivity_proposal ON business_activities(proposal_id);
CREATE INDEX IF NOT EXISTS idx_bactivity_qualification ON business_activities(qualification_id);
CREATE INDEX IF NOT EXISTS idx_bactivity_requirement ON business_activities(requirement_id);
CREATE INDEX IF NOT EXISTS idx_bactivity_team ON business_activities(team_member_id);
CREATE INDEX IF NOT EXISTS idx_bactivity_type ON business_activities(activity_type);
CREATE INDEX IF NOT EXISTS idx_btask_archive_test ON business_tasks(archived_at, is_test);
CREATE INDEX IF NOT EXISTS idx_btask_assessment ON business_tasks(assessment_id);
CREATE INDEX IF NOT EXISTS idx_btask_assigned ON business_tasks(assigned_to);
CREATE INDEX IF NOT EXISTS idx_btask_contact ON business_tasks(contact_id);
CREATE INDEX IF NOT EXISTS idx_btask_contract ON business_tasks(contract_id);
CREATE INDEX IF NOT EXISTS idx_btask_due ON business_tasks(due_at);
CREATE INDEX IF NOT EXISTS idx_btask_lead ON business_tasks(lead_id);
CREATE INDEX IF NOT EXISTS idx_btask_opportunity ON business_tasks(opportunity_id);
CREATE INDEX IF NOT EXISTS idx_btask_organization ON business_tasks(organization_id);
CREATE INDEX IF NOT EXISTS idx_btask_parent ON business_tasks(parent_task_id);
CREATE INDEX IF NOT EXISTS idx_btask_partnership ON business_tasks(partnership_id);
CREATE INDEX IF NOT EXISTS idx_btask_priority ON business_tasks(priority);
CREATE INDEX IF NOT EXISTS idx_btask_professional ON business_tasks(professional_id);
CREATE INDEX IF NOT EXISTS idx_btask_proposal ON business_tasks(proposal_id);
CREATE INDEX IF NOT EXISTS idx_btask_qualification ON business_tasks(qualification_id);
CREATE INDEX IF NOT EXISTS idx_btask_reminder ON business_tasks(reminder_at);
CREATE INDEX IF NOT EXISTS idx_btask_requirement ON business_tasks(requirement_id);
CREATE INDEX IF NOT EXISTS idx_btask_status ON business_tasks(task_status);
CREATE INDEX IF NOT EXISTS idx_btask_team ON business_tasks(team_member_id);
CREATE INDEX IF NOT EXISTS idx_contacts_email ON organization_contacts(email COLLATE NOCASE);
CREATE INDEX IF NOT EXISTS idx_contacts_followup ON organization_contacts(next_followup);
CREATE INDEX IF NOT EXISTS idx_contacts_org ON organization_contacts(organization_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_contacts_primary ON organization_contacts(organization_id) WHERE primary_contact = 1 AND archived_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_contract_archive_test ON contracts(archived_at, is_test);
CREATE INDEX IF NOT EXISTS idx_contract_completion ON contracts(completion_due_date);
CREATE INDEX IF NOT EXISTS idx_contract_contact ON contracts(contact_id);
CREATE INDEX IF NOT EXISTS idx_contract_expiration ON contracts(expiration_date);
CREATE INDEX IF NOT EXISTS idx_contract_followup ON contracts(next_followup);
CREATE INDEX IF NOT EXISTS idx_contract_opportunity ON contracts(opportunity_id);
CREATE INDEX IF NOT EXISTS idx_contract_organization ON contracts(organization_id);
CREATE INDEX IF NOT EXISTS idx_contract_proposal ON contracts(proposal_id);
CREATE INDEX IF NOT EXISTS idx_contract_renewal ON contracts(renewal_notice_date);
CREATE INDEX IF NOT EXISTS idx_contract_status ON contracts(contract_status);
CREATE INDEX IF NOT EXISTS idx_lead_activities_date ON lead_activities(activity_date);
CREATE INDEX IF NOT EXISTS idx_lead_activities_lead ON lead_activities(lead_id);
CREATE INDEX IF NOT EXISTS idx_lead_tasks_assigned ON lead_tasks(assigned_to);
CREATE INDEX IF NOT EXISTS idx_lead_tasks_due ON lead_tasks(due_date);
CREATE INDEX IF NOT EXISTS idx_lead_tasks_lead ON lead_tasks(lead_id);
CREATE INDEX IF NOT EXISTS idx_lead_tasks_status ON lead_tasks(status);
CREATE INDEX IF NOT EXISTS idx_leads_archived ON leads(archived_at);
CREATE INDEX IF NOT EXISTS idx_leads_created ON leads(created_at);
CREATE INDEX IF NOT EXISTS idx_leads_email ON leads(email);
CREATE INDEX IF NOT EXISTS idx_leads_followup ON leads(next_followup);
CREATE INDEX IF NOT EXISTS idx_leads_owner ON leads(owner);
CREATE INDEX IF NOT EXISTS idx_leads_priority ON leads(priority);
CREATE INDEX IF NOT EXISTS idx_leads_status ON leads(status);
CREATE INDEX IF NOT EXISTS idx_leads_test ON leads(is_test);
CREATE INDEX IF NOT EXISTS idx_opp_archive_test ON opportunities(archived_at, is_test);
CREATE INDEX IF NOT EXISTS idx_opp_contact ON opportunities(contact_id);
CREATE INDEX IF NOT EXISTS idx_opp_country ON opportunities(country_code);
CREATE INDEX IF NOT EXISTS idx_opp_deadline ON opportunities(submission_due_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_opp_external_source ON opportunities(source_system, external_record_id) WHERE source_system IS NOT NULL AND external_record_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_opp_followup ON opportunities(next_followup);
CREATE INDEX IF NOT EXISTS idx_opp_lead ON opportunities(lead_id);
CREATE INDEX IF NOT EXISTS idx_opp_organization ON opportunities(organization_id);
CREATE INDEX IF NOT EXISTS idx_opp_questions ON opportunities(questions_due_at);
CREATE INDEX IF NOT EXISTS idx_opp_solicitation ON opportunities(solicitation_number);
CREATE INDEX IF NOT EXISTS idx_opp_status ON opportunities(opportunity_status);
CREATE INDEX IF NOT EXISTS idx_opp_type ON opportunities(opportunity_type);
CREATE INDEX IF NOT EXISTS idx_org_archive_test ON organizations(archived_at, is_test);
CREATE INDEX IF NOT EXISTS idx_org_country ON organizations(country_code);
CREATE INDEX IF NOT EXISTS idx_org_followup ON organizations(next_followup);
CREATE INDEX IF NOT EXISTS idx_org_legal_name ON organizations(legal_name COLLATE NOCASE);
CREATE INDEX IF NOT EXISTS idx_org_roles_role ON organization_roles(role);
CREATE INDEX IF NOT EXISTS idx_org_status ON organizations(relationship_status);
CREATE INDEX IF NOT EXISTS idx_partnership_contact ON strategic_partnerships(primary_contact_id);
CREATE INDEX IF NOT EXISTS idx_partnership_expiration ON strategic_partnerships(agreement_expiration_date);
CREATE INDEX IF NOT EXISTS idx_partnership_followup ON strategic_partnerships(next_followup);
CREATE INDEX IF NOT EXISTS idx_partnership_org ON strategic_partnerships(organization_id);
CREATE INDEX IF NOT EXISTS idx_partnership_status ON strategic_partnerships(partnership_status);
CREATE INDEX IF NOT EXISTS idx_professional_archive_test ON professional_profiles(archived_at, is_test);
CREATE INDEX IF NOT EXISTS idx_professional_availability ON professional_profiles(availability_status);
CREATE INDEX IF NOT EXISTS idx_professional_contact ON professional_profiles(contact_id);
CREATE INDEX IF NOT EXISTS idx_professional_country ON professional_profiles(country_code);
CREATE INDEX IF NOT EXISTS idx_professional_name ON professional_profiles(last_name, first_name);
CREATE INDEX IF NOT EXISTS idx_professional_org ON professional_profiles(organization_id);
CREATE INDEX IF NOT EXISTS idx_professional_specialization ON professional_profiles(primary_specialization);
CREATE INDEX IF NOT EXISTS idx_professional_status ON professional_profiles(relationship_status);
CREATE INDEX IF NOT EXISTS idx_proposal_approval ON proposals(approval_status);
CREATE INDEX IF NOT EXISTS idx_proposal_followup ON proposals(next_followup);
CREATE INDEX IF NOT EXISTS idx_proposal_opportunity ON proposals(opportunity_id);
CREATE INDEX IF NOT EXISTS idx_proposal_review ON proposals(internal_review_due_at);
CREATE INDEX IF NOT EXISTS idx_proposal_status ON proposals(proposal_status);
CREATE INDEX IF NOT EXISTS idx_proposal_submission ON proposals(submission_due_at);
CREATE INDEX IF NOT EXISTS idx_qualification_expiration ON professional_qualifications(expiration_date);
CREATE INDEX IF NOT EXISTS idx_qualification_professional ON professional_qualifications(professional_id);
CREATE INDEX IF NOT EXISTS idx_qualification_type ON professional_qualifications(qualification_type);
CREATE INDEX IF NOT EXISTS idx_qualification_verification ON professional_qualifications(verification_status);
CREATE INDEX IF NOT EXISTS idx_req_completion ON opportunity_requirements(completion_status);
CREATE INDEX IF NOT EXISTS idx_req_compliance ON opportunity_requirements(compliance_status);
CREATE INDEX IF NOT EXISTS idx_req_due ON opportunity_requirements(due_at);
CREATE INDEX IF NOT EXISTS idx_req_mandatory ON opportunity_requirements(mandatory);
CREATE INDEX IF NOT EXISTS idx_req_opportunity ON opportunity_requirements(opportunity_id);
CREATE INDEX IF NOT EXISTS idx_req_team_member ON opportunity_requirements(team_member_id);
CREATE INDEX IF NOT EXISTS idx_req_type ON opportunity_requirements(requirement_type);
CREATE UNIQUE INDEX IF NOT EXISTS idx_subscribers_confirmation ON subscribers(confirmation_token_hash);
CREATE INDEX IF NOT EXISTS idx_subscribers_status ON subscribers(status);
CREATE UNIQUE INDEX IF NOT EXISTS idx_subscribers_unsubscribe ON subscribers(unsubscribe_token_hash);
CREATE INDEX IF NOT EXISTS idx_team_commitment ON opportunity_team_members(commitment_status);
CREATE INDEX IF NOT EXISTS idx_team_contact ON opportunity_team_members(contact_id);
CREATE INDEX IF NOT EXISTS idx_team_followup ON opportunity_team_members(next_followup);
CREATE INDEX IF NOT EXISTS idx_team_opportunity ON opportunity_team_members(opportunity_id);
CREATE INDEX IF NOT EXISTS idx_team_organization ON opportunity_team_members(organization_id);
CREATE INDEX IF NOT EXISTS idx_team_partnership ON opportunity_team_members(partnership_id);
CREATE INDEX IF NOT EXISTS idx_team_professional ON opportunity_team_members(professional_id);
