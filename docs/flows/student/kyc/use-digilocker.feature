@flow:STU-KYC-DIGILOCKER @role:student @ui-verified
Feature: Import a document through DigiLocker
  As a student I want to bring in a document from DigiLocker so that I do not have to scan and upload it.

  Background:
    Given I am signed in as a student and I open "Profile → KYC Documents"

  Scenario: Student opens the DigiLocker flow
    When I choose "Use DigiLocker"
    Then I see "Mock" and "Sandbox — no DigiLocker account is contacted"
    When I choose "Continue to DigiLocker"
    Then I see "Connecting to DigiLocker (sandbox)…"
    And then a document preview is shown with "DigiLocker document type" set to "DigiLocker (sandbox)"

  Scenario: Student uses the fetched document
    When I choose "Use this document"
    Then I see "Sandbox document uploaded for review."
    And the document appears in my list as "Pending verification"

  Scenario: Student goes back
    When I choose "Back" during the flow
    Then the dialog closes and nothing is uploaded

  Scenario: Document cannot be prepared
    Given the document cannot be prepared
    Then I see "Could not prepare the sandbox document."
    And I can try again
