@flow:PUB-REQ-CORRECT @role:public @missing-ui
Feature: Correct a partner application
  As an applicant I want to correct a partner application with a clear outcome.

  Background:
    Given I am on the public site and I open my correction invitation

  Scenario: Resubmit
    When I verify my identity and resubmit the requested changes
    Then the same reference returns to pending review with a new revision and refreshed declarations

  Scenario: Invalid link
    When my link has expired or belongs to another applicant
    Then no details are shown and I can request a replacement
