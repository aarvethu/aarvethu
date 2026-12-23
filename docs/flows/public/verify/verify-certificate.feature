@flow:PUB-CERT-VERIFY @role:public @ui-verified
Feature: Verify an AARVETHU certificate code
  As a visitor I want to check a certificate code so that I can tell whether a certificate was really issued by AARVETHU.

  Background:
    Given I am signed out and I open the "Certificate check" page

  Scenario: Visitor checks a valid certificate
    When I see "Verify an AARVETHU certificate." and "Enter the code printed on the certificate."
    And I enter a code in "Certificate code"
    And I choose "Check"
    Then I see the result "Verified" with "Issued and valid"
    And I see the "Certificate", "Kind", "Holder", "Issuer", "Programme", "Issued on" and "Valid till" fields
    And I see "Holder name is shortened for privacy. Contact the issuer for the full record."

  Scenario: Visitor enters a revoked code
    When I enter a revoked code and choose "Check"
    Then I see "Revoked" with "This certificate is no longer valid"
    And I see "Revocations follow duplicate, fraud or mapping corrections. Ask the issuer to reissue."

  Scenario: Visitor enters an unknown code
    When I enter a code that does not exist and choose "Check"
    Then I see "No certificate found"
    And I see "Check the code for typos. If it still fails, contact the issuer that printed it."
    And I see "Contact support"

  Scenario: Visitor enters a code in the wrong format
    When I type a code that does not match the printed format
    Then I see "Use the format ARV-CERT-YYYY-NNNNNN."
    And I can pick a sample code such as "ARV-CERT-2026-000118" to try it

  Scenario: Visitor checks while signed out
    Given I am not signed in
    When I choose "Check"
    Then the check still runs and no account is needed
    And I see "The check confirms issue details only. Holder contact details are never shown."
