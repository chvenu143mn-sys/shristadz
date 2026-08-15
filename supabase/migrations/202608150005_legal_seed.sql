-- Getnayi legal/policy system — seed the 12 core documents as DRAFT v1.0.
-- Content is PLACEHOLDER text pending legal counsel review — never publish verbatim.
-- Publishing requires the admin CMS flow (submit_review -> approve -> publish).

DO $$
DECLARE
  v_doc_id uuid;
BEGIN

  -- 1. Terms of Service
  INSERT INTO legal_documents (slug, title, document_type, audience, description, is_required, requires_acceptance, default_reacceptance_behavior)
  VALUES ('terms-of-service', 'Terms of Service', 'TERMS_OF_SERVICE', 'ALL_USERS',
          'The binding agreement governing your use of Getnayi.', true, true, 'BLOCK')
  ON CONFLICT (slug) DO NOTHING
  RETURNING id INTO v_doc_id;
  IF v_doc_id IS NOT NULL THEN
    INSERT INTO legal_document_versions (document_id, major_version, minor_version, content, change_summary, change_severity, status)
    VALUES (v_doc_id, 1, 0,
      '<!-- PLACEHOLDER — PENDING LEGAL REVIEW. This is not final Terms of Service content. -->
This placeholder will be replaced by Getnayi Terms of Service before any publication.
No legal obligations are created by this draft.',
      'Initial draft', 'MINOR', 'DRAFT');
  END IF;

  -- 2. Privacy Policy
  INSERT INTO legal_documents (slug, title, document_type, audience, description, is_required, requires_acceptance, default_reacceptance_behavior)
  VALUES ('privacy-policy', 'Privacy Policy', 'PRIVACY_POLICY', 'ALL_USERS',
          'How Getnayi collects, uses, and protects your personal data.', true, true, 'BLOCK')
  ON CONFLICT (slug) DO NOTHING
  RETURNING id INTO v_doc_id;
  IF v_doc_id IS NOT NULL THEN
    INSERT INTO legal_document_versions (document_id, major_version, minor_version, content, change_summary, change_severity, status)
    VALUES (v_doc_id, 1, 0,
      '<!-- PLACEHOLDER — PENDING LEGAL REVIEW. This is not a final Privacy Policy. -->',
      'Initial draft', 'MINOR', 'DRAFT');
  END IF;

  -- 3. Community Guidelines
  INSERT INTO legal_documents (slug, title, document_type, audience, description, is_required, requires_acceptance, default_reacceptance_behavior)
  VALUES ('community-guidelines', 'Community Guidelines', 'COMMUNITY_GUIDELINES', 'ALL_USERS',
          'The standards that keep Getnayi safe and welcoming.', true, true, 'PROMPT')
  ON CONFLICT (slug) DO NOTHING
  RETURNING id INTO v_doc_id;
  IF v_doc_id IS NOT NULL THEN
    INSERT INTO legal_document_versions (document_id, major_version, minor_version, content, change_summary, change_severity, status)
    VALUES (v_doc_id, 1, 0,
      '<!-- PLACEHOLDER — PENDING LEGAL REVIEW. -->',
      'Initial draft', 'MINOR', 'DRAFT');
  END IF;

  -- 4. Content & Copyright Policy
  INSERT INTO legal_documents (slug, title, document_type, audience, description, is_required, requires_acceptance, default_reacceptance_behavior)
  VALUES ('content-copyright-policy', 'Content & Copyright Policy', 'CONTENT_COPYRIGHT_POLICY', 'ALL_USERS',
          'Your rights and responsibilities regarding uploaded content.', true, true, 'PROMPT')
  ON CONFLICT (slug) DO NOTHING
  RETURNING id INTO v_doc_id;
  IF v_doc_id IS NOT NULL THEN
    INSERT INTO legal_document_versions (document_id, major_version, minor_version, content, change_summary, change_severity, status)
    VALUES (v_doc_id, 1, 0,
      '<!-- PLACEHOLDER — PENDING LEGAL REVIEW. -->',
      'Initial draft', 'MINOR', 'DRAFT');
  END IF;

  -- 5. Grievance Policy
  INSERT INTO legal_documents (slug, title, document_type, audience, description, is_required, requires_acceptance, default_reacceptance_behavior)
  VALUES ('grievance-policy', 'Grievance Policy', 'GRIEVANCE_POLICY', 'ALL_USERS',
          'How to report concerns and how Getnayi addresses them.', true, true, 'PROMPT')
  ON CONFLICT (slug) DO NOTHING
  RETURNING id INTO v_doc_id;
  IF v_doc_id IS NOT NULL THEN
    INSERT INTO legal_document_versions (document_id, major_version, minor_version, content, change_summary, change_severity, status)
    VALUES (v_doc_id, 1, 0,
      '<!-- PLACEHOLDER — PENDING LEGAL REVIEW. -->',
      'Initial draft', 'MINOR', 'DRAFT');
  END IF;

  -- 6. Cookie & Tracking Policy
  INSERT INTO legal_documents (slug, title, document_type, audience, description, is_required, requires_acceptance, default_reacceptance_behavior)
  VALUES ('cookie-tracking-policy', 'Cookie & Tracking Policy', 'COOKIE_TRACKING_POLICY', 'ALL_USERS',
          'How Getnayi uses cookies and similar technologies.', true, true, 'PROMPT')
  ON CONFLICT (slug) DO NOTHING
  RETURNING id INTO v_doc_id;
  IF v_doc_id IS NOT NULL THEN
    INSERT INTO legal_document_versions (document_id, major_version, minor_version, content, change_summary, change_severity, status)
    VALUES (v_doc_id, 1, 0,
      '<!-- PLACEHOLDER — PENDING LEGAL REVIEW. -->',
      'Initial draft', 'MINOR', 'DRAFT');
  END IF;

  -- 7. Commercial Content Policy
  INSERT INTO legal_documents (slug, title, document_type, audience, description, is_required, requires_acceptance, default_reacceptance_behavior)
  VALUES ('commercial-content-policy', 'Commercial Content Policy', 'COMMERCIAL_CONTENT_POLICY', 'CREATOR',
          'Rules for sponsored, gifted, and affiliate content.', true, true, 'PROMPT')
  ON CONFLICT (slug) DO NOTHING
  RETURNING id INTO v_doc_id;
  IF v_doc_id IS NOT NULL THEN
    INSERT INTO legal_document_versions (document_id, major_version, minor_version, content, change_summary, change_severity, status)
    VALUES (v_doc_id, 1, 0,
      '<!-- PLACEHOLDER — PENDING LEGAL REVIEW. -->',
      'Initial draft', 'MINOR', 'DRAFT');
  END IF;

  -- 8. Subscription & Refund Policy
  INSERT INTO legal_documents (slug, title, document_type, audience, description, is_required, requires_acceptance, default_reacceptance_behavior)
  VALUES ('subscription-refund-policy', 'Subscription & Refund Policy', 'SUBSCRIPTION_REFUND_POLICY', 'ALL_USERS',
          'Terms for paid services and refund eligibility.', false, true, 'PROMPT')
  ON CONFLICT (slug) DO NOTHING
  RETURNING id INTO v_doc_id;
  IF v_doc_id IS NOT NULL THEN
    INSERT INTO legal_document_versions (document_id, major_version, minor_version, content, change_summary, change_severity, status)
    VALUES (v_doc_id, 1, 0,
      '<!-- PLACEHOLDER — PENDING LEGAL REVIEW. Getnayi does not offer paid services in Phase 1. -->',
      'Initial draft', 'MINOR', 'DRAFT');
  END IF;

  -- 9. Creator Terms
  INSERT INTO legal_documents (slug, title, document_type, audience, description, is_required, requires_acceptance, default_reacceptance_behavior)
  VALUES ('creator-terms', 'Creator Terms', 'CREATOR_TERMS', 'CREATOR',
          'Specific terms for content creators on Getnayi.', true, true, 'BLOCK')
  ON CONFLICT (slug) DO NOTHING
  RETURNING id INTO v_doc_id;
  IF v_doc_id IS NOT NULL THEN
    INSERT INTO legal_document_versions (document_id, major_version, minor_version, content, change_summary, change_severity, status)
    VALUES (v_doc_id, 1, 0,
      '<!-- PLACEHOLDER — PENDING LEGAL REVIEW. -->',
      'Initial draft', 'MINOR', 'DRAFT');
  END IF;

  -- 10. Influencer Terms
  INSERT INTO legal_documents (slug, title, document_type, audience, description, is_required, requires_acceptance, default_reacceptance_behavior)
  VALUES ('influencer-terms', 'Influencer Terms', 'INFLUENCER_TERMS', 'INFLUENCER',
          'Terms for influencers partnering with brands on Getnayi.', false, true, 'PROMPT')
  ON CONFLICT (slug) DO NOTHING
  RETURNING id INTO v_doc_id;
  IF v_doc_id IS NOT NULL THEN
    INSERT INTO legal_document_versions (document_id, major_version, minor_version, content, change_summary, change_severity, status)
    VALUES (v_doc_id, 1, 0,
      '<!-- PLACEHOLDER — PENDING LEGAL REVIEW. -->',
      'Initial draft', 'MINOR', 'DRAFT');
  END IF;

  -- 11. Brand & Seller Agreement
  INSERT INTO legal_documents (slug, title, document_type, audience, description, is_required, requires_acceptance, default_reacceptance_behavior)
  VALUES ('brand-seller-agreement', 'Brand & Seller Agreement', 'BRAND_SELLER_AGREEMENT', 'BRAND',
          'Agreement governing brand and seller accounts on Getnayi.', true, true, 'BLOCK')
  ON CONFLICT (slug) DO NOTHING
  RETURNING id INTO v_doc_id;
  IF v_doc_id IS NOT NULL THEN
    INSERT INTO legal_document_versions (document_id, major_version, minor_version, content, change_summary, change_severity, status)
    VALUES (v_doc_id, 1, 0,
      '<!-- PLACEHOLDER — PENDING LEGAL REVIEW. -->',
      'Initial draft', 'MINOR', 'DRAFT');
  END IF;

  -- 12. Product Listing & Commerce Policy
  INSERT INTO legal_documents (slug, title, document_type, audience, description, is_required, requires_acceptance, default_reacceptance_behavior)
  VALUES ('product-listing-commerce-policy', 'Product Listing & Commerce Policy', 'PRODUCT_LISTING_COMMERCE_POLICY', 'BRAND',
          'Rules for listing products and commerce on Getnayi.', false, true, 'PROMPT')
  ON CONFLICT (slug) DO NOTHING
  RETURNING id INTO v_doc_id;
  IF v_doc_id IS NOT NULL THEN
    INSERT INTO legal_document_versions (document_id, major_version, minor_version, content, change_summary, change_severity, status)
    VALUES (v_doc_id, 1, 0,
      '<!-- PLACEHOLDER — PENDING LEGAL REVIEW. -->',
      'Initial draft', 'MINOR', 'DRAFT');
  END IF;

END $$;
