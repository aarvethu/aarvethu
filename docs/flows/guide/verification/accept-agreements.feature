@flow:GUIDE-VERIFY-AGREEMENT @role:guide @ui-verified
Feature: Accept the guide agreements
  As a guide I want to read and accept the guide agreements so that my verification can proceed.

  Background:
    Given I am signed in as a guide and I open the "Verification" tab of the guide console

  Scenario: Guide accepts the agreement
    Then I see "Guide agreement" with the required agreements
    When I choose "Accept agreement"
    Then I see "Agreement accepted"

  Scenario: Guide reviews their acceptance history
    Then I see the "G13 — Acceptance history" list
    And each acceptance can be downloaded with "Download", or I see "No acceptances recorded yet."

  Scenario: Agreement register cannot load
    Given the agreement list cannot be loaded
    Then I see "Loading agreement register…" and then a short failure message
    And I cannot accept until it loads
